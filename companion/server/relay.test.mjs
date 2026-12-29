// The relay as a computer and a phone see it, over real HTTP; then what a stranger, or too many calls,
// would do to it. The two sides are stand-ins that speak the real protocol (pwa/protocol.js).
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import '../pwa/protocol.js';
import { readFiles } from './files.mjs';
import { createRelay } from './relay.mjs';

const P = globalThis.EGMCompanionProtocol;
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const newToken = () => randomBytes(32).toString('base64url');
const newId = () => randomBytes(16).toString('base64url');
const hashOf = (token) => createHash('sha256').update(token).digest('base64url');
const until = async (check, what) => {
  for (const end = Date.now() + 3000; Date.now() < end; await new Promise((next) => setTimeout(next, 5))) { const got = await check(); if (got) return got; }
  assert.fail(`never came: ${what}`);
};

/** A relay on a free port, stopped with the test. */
async function start(t, options) {
  const relay = createRelay(options);
  await new Promise((ready) => relay.listen(0, '127.0.0.1', ready));
  t.after(() => { relay.closeAllConnections(); relay.close(); });
  return { relay, url: `http://127.0.0.1:${relay.address().port}` };
}

/** One call: { status, error }. */
async function call(url, method, name, headers, body) {
  const res = await fetch(`${url}/api/1/${name}`, { method, headers, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await res.text();
  return { status: res.status, error: text ? JSON.parse(text).error : undefined };
}

/** Listens to a stream: { status, events, next(event), closed, close() }. */
async function listen(t, url, name, headers) {
  const stop = new AbortController();
  t.after(() => stop.abort());
  const res = await fetch(`${url}/api/1/${name}`, { headers, signal: stop.signal });
  const stream = { status: res.status, events: [], closed: false, close: () => stop.abort() };
  if (res.status !== 200) { stream.error = (await res.json()).error; return stream; }
  (async () => {
    let text = '';
    const decoder = new TextDecoder();
    try {
      for await (const part of res.body) {
        text += decoder.decode(part, { stream: true });
        for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
          const [, event, data] = /^event: (.+)\ndata: (.+)$/.exec(text.slice(0, at));
          stream.events.push({ event, data: JSON.parse(data) });
          text = text.slice(at + 2);
        }
      }
    } catch { /* cut */ }
    stream.closed = true;
  })();
  /** Takes the first `event` still there, and returns its data. */
  stream.next = (event) => until(() => {
    const at = stream.events.findIndex((one) => one.event === event);
    return at >= 0 && { data: stream.events.splice(at, 1)[0].data };
  }, event).then(({ data }) => data);
  return stream;
}

/** The headers of a link's two sides, as the computer makes them. */
function newLink({ linkId = newId(), windowId = newId() } = {}) {
  const [computerToken, phoneToken] = [newToken(), newToken()];
  return {
    linkId, windowId, phoneToken,
    computer: { 'Companion-Link': linkId, Authorization: `Bearer ${computerToken}`, 'Companion-Phone': hashOf(phoneToken), 'Companion-Window': windowId },
    phone: { 'Companion-Link': linkId, Authorization: `Bearer ${phoneToken}` },
    guest: { 'Companion-Link': linkId },
  };
}
const msg = (c = 'AAAA', n = 0) => ({ t: 'msg', v: 1, s: 'x', n, c });
const pair = (linkId, step, c = 'AAAA') => ({ t: 'pair', v: 1, linkId, step, c });
const refused = { status: 401, error: 'refused' };
const absent = { status: 409, error: 'absent' };
const sent = { status: 204, error: undefined };

test('protocol.js is the extension\'s, to the letter', () => {
  const read = (path) => readFileSync(here(path), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(read('../pwa/protocol.js'), read('../../office/companion/protocol.js'));
});

test('a phone is linked, then follows: the relay that notes everything reads nothing', async (t) => {
  const { url } = await start(t);
  const wire = [];
  const post = async (name, headers, envelope) => { wire.push(JSON.stringify([headers, envelope])); assert.deepEqual(await call(url, 'POST', name, headers, envelope), sent); };

  // The computer shows its QR code.
  const keys = await P.createKeys({ extractable: true });
  const secret = P.randomSecret();
  const desk = await P.computerPairing({ keys, secret });
  const link = newLink({ linkId: desk.linkId });
  const deskStream = await listen(t, url, 'computer', { ...link.computer, 'Companion-Pair': '1' });
  assert.deepEqual(await deskStream.next('phone'), { present: false });

  // The phone scans it.
  const phoneKeys = await P.createKeys();
  const phone = await P.phonePairing({ ...P.readLinkAddress(P.linkAddress(url, keys.publicKey, secret)), name: 'Pixel', keys: phoneKeys });
  const box = await listen(t, url, 'pair', link.guest);
  await box.next('ready');
  await post('pair', link.guest, await phone.begin());
  await post('computer', link.computer, await desk.answer(await deskStream.next('msg')));
  const { envelope, code } = await phone.answer(await box.next('msg'));
  await post('pair', link.guest, envelope);
  const shown = await desk.reveal(await deskStream.next('msg'));
  assert.equal(shown.code, code);
  // It sleeps while the person confirms: what was said meanwhile is still there.
  box.close();
  await post('computer', link.computer, await desk.accept({ project: 'mon-projet', token: link.phoneToken }));
  const again = await listen(t, url, 'pair', link.guest);
  assert.equal((await again.next('msg')).step, 2);
  const { token, project } = await phone.finish(await again.next('msg'));
  assert.equal(project, 'mon-projet');

  // A session.
  const phoneHeaders = { ...link.guest, Authorization: `Bearer ${token}` };
  const phoneStream = await listen(t, url, 'phone', phoneHeaders);
  const { windowId } = await phoneStream.next('computer');
  assert.equal(windowId, link.windowId);
  assert.deepEqual(await deskStream.next('phone'), { present: true });
  await until(() => again.closed, 'the box is closed once the phone is linked');
  assert.deepEqual(await call(url, 'POST', 'pair', link.guest, pair(link.linkId, 1)), refused);
  const opening = await P.phoneSession({ keys: phoneKeys, computerKey: keys.publicKey, windowId });
  await post('phone', phoneHeaders, await opening.begin());
  const answer = await P.computerSession({ keys, phoneKey: shown.phoneKey, windowId: link.windowId }, await deskStream.next('msg'));
  await post('computer', link.computer, answer.envelope);
  const channel = await opening.finish(await phoneStream.next('msg'));
  for (const one of await channel.seal({ type: 'hello' })) await post('phone', phoneHeaders, one);
  assert.deepEqual(await answer.channel.open(await deskStream.next('msg')), { type: 'hello' });

  // The largest content allowed goes through, in order.
  const state = { text: randomBytes(700_000).toString('hex') };
  for (const one of await answer.channel.seal(state)) await post('computer', link.computer, one);
  let got;
  while (!got) got = await channel.open(await phoneStream.next('msg'));
  assert.deepEqual(got, state);

  const seen = wire.join('\n');
  for (const hidden of ['mon-projet', 'Pixel', 'hello', code, P.encode(secret), P.encode(keys.publicKey), P.encode(phoneKeys.publicKey), state.text.slice(0, 64)]) assert.ok(!seen.includes(hidden), hidden);
});

test('strangers get the same answer, whatever is wrong', async (t) => {
  const { url, relay } = await start(t);
  const link = newLink();
  await listen(t, url, 'computer', link.computer);
  const other = newLink();
  const attempts = [
    ['GET', 'phone', { ...link.phone, Authorization: `Bearer ${newToken()}` }],
    ['GET', 'phone', other.phone], // unknown link
    ['GET', 'phone', link.guest],
    ['GET', 'phone', { ...link.phone, Authorization: link.computer.Authorization }], // the other side's token
    ['POST', 'phone', { ...link.phone, Authorization: link.computer.Authorization }, msg()],
    ['POST', 'computer', link.phone, msg()],
    ['DELETE', 'computer', link.phone],
    ['GET', 'computer', { ...link.computer, Authorization: `Bearer ${newToken()}` }], // another computer
    ['GET', 'pair', link.guest], // no link is being created
    ['POST', 'pair', link.guest, pair(link.linkId, 1)],
    ['GET', 'pair', {}],
  ];
  for (const [method, name, headers, body] of attempts) assert.deepEqual(await call(url, method, name, headers, body), refused, `${method} ${name}`);
  assert.deepEqual(relay.counts(), { links: 1, streams: 1 });
});

test('what is not an envelope of this link does not go through', async (t) => {
  const { url } = await start(t);
  const link = newLink();
  const desk = await listen(t, url, 'computer', { ...link.computer, 'Companion-Pair': '1' });
  const cases = [
    ['pair', link.guest, pair(newId(), 1), 'format'],
    ['pair', link.guest, pair(link.linkId, 2), 'format'], // the computer's step
    ['pair', link.guest, msg(), 'format'],
    ['computer', link.computer, pair(link.linkId, 1), 'format'],
    ['computer', link.computer, 'not json', 'format'],
    ['computer', link.computer, 'null', 'format'],
    ['computer', link.computer, { ...msg(), v: 2 }, 'version'],
    ['computer', link.computer, { ...msg(), c: 5 }, 'format'],
    ['computer', link.computer, { t: 'hs', v: 1, linkId: newId(), c: '' }, 'format'],
  ];
  for (const [name, headers, body, error] of cases) assert.deepEqual(await call(url, 'POST', name, headers, body), { status: 400, error }, JSON.stringify(body));
  assert.deepEqual(await call(url, 'POST', 'pair', link.guest, pair(link.linkId, 1, 'A'.repeat(5000))), { status: 413, error: 'size' });
  assert.deepEqual(await call(url, 'POST', 'computer', link.computer, msg('A'.repeat(100_000))), { status: 413, error: 'size' });
  // A line break in a field cannot forge an event.
  assert.deepEqual(await call(url, 'POST', 'pair', link.guest, pair(link.linkId, 1, 'A\n\nevent: phone\ndata: {}')), sent);
  assert.equal((await desk.next('msg')).c, 'A\n\nevent: phone\ndata: {}');
  assert.equal(desk.events.filter((one) => one.event === 'phone').length, 1);
  const bad = await call(url, 'GET', 'computer', { ...newLink().computer, 'Companion-Window': 'x' });
  assert.deepEqual(bad, { status: 400, error: 'format' });
});

test('nothing is kept for someone absent, and each side knows about the other', async (t) => {
  const { url } = await start(t);
  const link = newLink();
  const desk = await listen(t, url, 'computer', link.computer);
  assert.deepEqual(await call(url, 'POST', 'computer', link.computer, msg()), absent);
  const phone = await listen(t, url, 'phone', link.phone);
  assert.deepEqual(await phone.next('computer'), { windowId: link.windowId });
  assert.deepEqual(await desk.next('phone'), { present: false });
  assert.deepEqual(await desk.next('phone'), { present: true });
  desk.close();
  assert.deepEqual(await phone.next('computer'), { windowId: null });
  assert.deepEqual(await call(url, 'POST', 'phone', link.phone, msg()), absent);
  const back = await listen(t, url, 'computer', link.computer);
  assert.deepEqual(await back.next('phone'), { present: true });
  assert.deepEqual(await phone.next('computer'), { windowId: link.windowId });
  assert.equal(phone.events.concat(back.events).filter((one) => one.event === 'msg').length, 0);
});

test('the newest stream wins, and the end of the old one changes nothing', async (t) => {
  const { url, relay } = await start(t);
  const link = newLink();
  const first = await listen(t, url, 'computer', link.computer);
  const phone = await listen(t, url, 'phone', link.phone);
  await phone.next('computer');
  const window2 = newId();
  const second = await listen(t, url, 'computer', { ...link.computer, 'Companion-Window': window2 });
  await first.next('replaced');
  await until(() => first.closed && relay.counts().streams === 2, 'the old stream ends');
  assert.deepEqual(await phone.next('computer'), { windowId: window2 });
  assert.deepEqual(phone.events, []);
  assert.deepEqual(await call(url, 'POST', 'phone', link.phone, msg('BBBB')), sent);
  assert.equal((await second.next('msg')).c, 'BBBB');
  assert.equal(first.events.filter((one) => one.event === 'msg').length, 0);
});

test('a link ended is forgotten at once, for both sides; ending it again succeeds', async (t) => {
  const { url, relay } = await start(t);
  const link = newLink();
  const desk = await listen(t, url, 'computer', link.computer);
  const phone = await listen(t, url, 'phone', link.phone);
  assert.deepEqual(await call(url, 'DELETE', 'computer', link.computer), sent);
  await until(() => desk.closed && phone.closed, 'both streams end');
  assert.deepEqual(await call(url, 'GET', 'phone', link.phone), refused);
  assert.deepEqual(await call(url, 'DELETE', 'computer', link.computer), sent);
  await until(() => relay.counts().streams === 0, 'nothing is left');
  assert.equal(relay.counts().links, 0);
});

test('after a restart, or a long absence, the link comes back with its computer', async (t) => {
  const { url, relay } = await start(t, { idleMs: 60 });
  const link = newLink();
  assert.deepEqual(await call(url, 'GET', 'phone', link.phone), refused);
  const desk = await listen(t, url, 'computer', link.computer);
  const phone = await listen(t, url, 'phone', link.phone);
  assert.equal(phone.status, 200);
  desk.close();
  await new Promise((next) => setTimeout(next, 200));
  assert.equal(relay.counts().links, 1, 'the phone still waits');
  phone.close();
  await until(() => relay.counts().links === 0, 'forgotten');
  assert.equal((await listen(t, url, 'computer', link.computer)).status, 200);
  // A link that comes back is not one being created.
  assert.deepEqual(await call(url, 'GET', 'pair', link.guest), refused);
  // The computer gives its phone another token: the old one is worth nothing.
  const old = await listen(t, url, 'phone', link.phone);
  const next = newToken();
  await listen(t, url, 'computer', { ...link.computer, 'Companion-Phone': hashOf(next) });
  await until(() => old.closed, 'the phone of the old token is sent away');
  assert.deepEqual(await call(url, 'GET', 'phone', link.phone), refused);
  assert.equal((await listen(t, url, 'phone', { ...link.phone, Authorization: `Bearer ${next}` })).status, 200);
});

test('the box where a link is created closes by itself, and is small', async (t) => {
  const { url } = await start(t, { pairMs: 700 });
  const link = newLink();
  const desk = await listen(t, url, 'computer', { ...link.computer, 'Companion-Pair': '1' });
  const boxes = await Promise.all(Array.from({ length: 4 }, () => listen(t, url, 'pair', link.guest)));
  assert.deepEqual(await call(url, 'GET', 'pair', link.guest), { status: 429, error: 'busy' });
  const answers = await Promise.all(Array.from({ length: 21 }, () => call(url, 'POST', 'pair', link.guest, pair(link.linkId, 1))));
  assert.equal(answers.filter((one) => one.status === 204).length, 20);
  await until(() => boxes.every((one) => one.closed), 'five minutes later');
  assert.deepEqual(await call(url, 'POST', 'pair', link.guest, pair(link.linkId, 1)), refused);
  assert.deepEqual(await call(url, 'POST', 'computer', link.computer, pair(link.linkId, 4)), absent);
  assert.equal(desk.closed, false);
  // Reconnecting does not open it again.
  await listen(t, url, 'computer', { ...link.computer, 'Companion-Pair': '1' });
  assert.deepEqual(await call(url, 'GET', 'pair', link.guest), refused);
});

test('limits: links, streams, requests and bytes; one who calls too much does not disturb a link', async (t) => {
  const from = (address, headers = {}) => ({ ...headers, 'X-Forwarded-For': `1.2.3.4, ${address}` });
  const { url } = await start(t, { trustProxy: true, linksPerCaller: 2, maxLinks: 3, callerPerMinute: 30, streamsPerCaller: 3, linkPerMinute: 12, linkBytesPerMinute: 60_000 });
  const mine = newLink();
  const statusOf = async (address, link) => (await listen(t, url, 'computer', from(address, link.computer))).status;
  assert.equal(await statusOf('10.0.0.1', mine), 200);
  assert.equal(await statusOf('10.0.0.1', newLink()), 200);
  assert.equal(await statusOf('10.0.0.1', newLink()), 503, 'too many of one caller');
  assert.equal(await statusOf('10.0.0.2', newLink()), 200);
  assert.equal(await statusOf('10.0.0.3', newLink()), 503, 'too many in all');
  assert.equal((await listen(t, url, 'phone', from('10.0.0.1', mine.phone))).status, 200);
  assert.equal((await listen(t, url, 'phone', from('10.0.0.1', mine.phone))).status, 429, 'streams of one caller');

  const wrong = await Promise.all(Array.from({ length: 40 }, () => call(url, 'GET', 'phone', from('10.0.0.1', newLink().phone))));
  assert.deepEqual([...new Set(wrong.map((one) => one.status))].sort(), [401, 429]);
  assert.equal((await fetch(`${url}/`, { headers: from('10.0.0.1') })).status, 429);
  assert.equal((await fetch(`${url}/`, { headers: from('10.0.0.9') })).status, 404, 'another caller is not concerned');
  assert.deepEqual(await call(url, 'POST', 'computer', from('10.0.0.1', mine.computer), msg()), sent, 'nor is a link of the same caller');

  assert.deepEqual(await call(url, 'POST', 'computer', from('10.0.0.1', mine.computer), msg('A'.repeat(50_000))), sent);
  assert.equal((await call(url, 'POST', 'computer', from('10.0.0.1', mine.computer), msg('A'.repeat(50_000)))).status, 429, 'bytes');
  const many = await Promise.all(Array.from({ length: 12 }, () => call(url, 'DELETE', 'computer', from('10.0.0.1', { ...mine.computer, Authorization: mine.phone.Authorization }))));
  assert.ok(many.every((one) => one.status === 429 || one.status === 401), 'a wrong token does not use up the link');
  const all = [];
  for (let i = 0; i < 12; i += 1) all.push((await call(url, 'POST', 'phone', from('10.0.0.1', mine.phone), msg())).status);
  assert.equal(all[0], 429, 'bytes are counted for the link, both ways');
  assert.equal((await call(url, 'POST', 'phone', from('10.0.0.1', mine.phone), 'x')).status, 429);
});

test('links one caller creates in a minute are counted, a network of IPv6 addresses as one', async (t) => {
  const { url } = await start(t, { trustProxy: true, createdPerMinute: 2 });
  const create = async (address) => (await listen(t, url, 'computer', { ...newLink().computer, 'X-Forwarded-For': address })).status;
  assert.deepEqual([await create('2001:db8:0:1::1'), await create('2001:db8::1:aaaa:0:0:2'), await create('2001:db8:0:1:9::3')], [200, 200, 429]);
  assert.equal(await create('2001:db8:0:2::1'), 200);
  assert.deepEqual([await create('::ffff:9.9.9.9'), await create('9.9.9.9'), await create('9.9.9.9')], [200, 200, 429]);
});

test('without a proxy, X-Forwarded-For is worth nothing', async (t) => {
  const { url } = await start(t, { callerPerMinute: 3 });
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await fetch(`${url}/`, { headers: { 'X-Forwarded-For': `10.0.0.${i}` } })).status);
  assert.deepEqual(statuses, [404, 404, 404, 429]);
});

/** A phone whose stream is open, and that never reads it. */
async function stuckPhone(t, url, link) {
  const req = request({ port: new URL(url).port, host: '127.0.0.1', path: '/api/1/phone', headers: link.phone });
  req.on('error', () => {});
  t.after(() => req.destroy());
  req.end();
  const res = await new Promise((next) => req.on('response', next));
  res.on('error', () => {});
  res.pause();
}
/** Sends to the phone until it is cut, and gives how many messages went. */
async function fill(url, link) {
  for (let i = 0; i < 200; i += 1) {
    const { status } = await call(url, 'POST', 'computer', link.computer, msg('A'.repeat(80_000)));
    if (status === 409) return i;
    assert.equal(status, 204);
  }
  return assert.fail('never cut');
}

test('a phone that no longer reads is cut, instead of filling the memory; so are several together', async (t) => {
  const one = await start(t, { bufferBytes: 300_000 });
  const link = newLink();
  await listen(t, one.url, 'computer', link.computer);
  await stuckPhone(t, one.url, link);
  await fill(one.url, link);
  await until(() => one.relay.counts().streams === 1, 'its stream is gone');

  const all = await start(t, { bufferBytes: 1e9, totalBufferBytes: 300_000 });
  await listen(t, all.url, 'computer', link.computer);
  await stuckPhone(t, all.url, link);
  await fill(all.url, link);
});

test('a link has its own limit of requests', async (t) => {
  const { url } = await start(t, { linkPerMinute: 3 });
  const link = newLink();
  await listen(t, url, 'computer', link.computer);
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await call(url, 'POST', 'computer', link.computer, msg())).status);
  assert.deepEqual(statuses, [409, 409, 409, 429]);
});

test('an envelope too large is refused with an answer, before it is all sent', async (t) => {
  const { url } = await start(t);
  const link = newLink();
  await listen(t, url, 'computer', link.computer);
  const req = request({ port: new URL(url).port, host: '127.0.0.1', path: '/api/1/computer', method: 'POST', headers: { ...link.computer, 'Content-Length': 5_000_000 } });
  t.after(() => req.destroy());
  req.write('A'.repeat(100_000));
  const status = await new Promise((next, fail) => { req.on('response', (res) => { res.resume(); next(res.statusCode); }); req.on('error', fail); });
  assert.equal(status, 413);
});

test('streams have a beat', async (t) => {
  const { url } = await start(t, { beatMs: 20 });
  const desk = await listen(t, url, 'computer', newLink().computer);
  await desk.next('beat');
  await desk.next('beat');
});

test('the page: only its files, with strict headers', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'egm-relay-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, 'sub'));
  for (const [name, text] of [['index.html', '<p>é</p>'], ['sub/a.js', '1'], ['.env', 'SECRET'], ['notes.md', 'x']]) writeFileSync(join(folder, name), text);
  const files = readFiles(folder);
  assert.deepEqual([...files.keys()].sort(), ['/index.html', '/sub/a.js']);
  const { url } = await start(t, { files });
  const home = await fetch(`${url}/`);
  assert.equal(await home.text(), '<p>é</p>');
  assert.match(home.headers.get('content-security-policy'), /default-src 'none'.*frame-ancestors 'none'/);
  assert.equal(home.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(`${url}/`, { headers: { 'If-None-Match': home.headers.get('etag') } })).status, 304);
  assert.equal((await fetch(`${url}/sub/a.js`)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await fetch(`${url}/`, { method: 'POST' })).status, 405);
  // As written, without the tidying a browser does.
  const raw = (path) => new Promise((next) => request({ port: new URL(url).port, host: '127.0.0.1', path }, (res) => { res.resume(); next(res.statusCode); }).end());
  for (const path of ['/.env', '/../server/relay.mjs', '/%2e%2e/server/relay.mjs', '//index.html', '/notes.md', '/api/1/constructor', '/api/1/toString']) assert.equal(await raw(path), 404, path);
});

test('health, and an API of another version, are told clearly; no other site may call', async (t) => {
  const { url } = await start(t);
  assert.deepEqual(await (await fetch(`${url}/health`)).json(), { companion: 'egm', protocol: 1 });
  const other = await fetch(`${url}/api/2/computer`);
  assert.deepEqual([other.status, await other.json()], [404, { error: 'version' }]);
  const cross = await fetch(`${url}/api/1/phone`, { method: 'OPTIONS', headers: { Origin: 'https://example.org' } });
  assert.equal(cross.status, 404);
  assert.equal(cross.headers.get('access-control-allow-origin'), null);
});

test('the image holds every file the server needs', () => {
  const docker = readFileSync(here('../Dockerfile'), 'utf8');
  for (const file of ['main.mjs', 'relay.mjs', 'files.mjs']) assert.ok(docker.includes(`server/${file}`) && existsSync(here(file)), file);
});
