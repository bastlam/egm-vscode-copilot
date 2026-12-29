// The companion on the computer's side (office/companion/), against the real relay of companion/server
// and a stand-in for the phone that speaks the real protocol. Several windows share the secrets, as
// VS Code's do. No VS Code here; its side is in companion-window.test.ts.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRelay as startRelay } from '../../companion/server/relay.mjs';

const require = createRequire(import.meta.url);
const P = require('../companion/protocol.js');
const { createCompanion } = require('../companion/companion.cjs');
const { createLinkStore, SECRET } = require('../companion/link.cjs');
const { createRelay, relayAddress } = require('../companion/relay.cjs');
const { qrMatrix, qrSvg } = require('../companion/qr.cjs');

type Any = any; // the companion's files are plain JavaScript
const pause = (ms = 60) => new Promise((next) => setTimeout(next, ms));
async function until<T>(check: () => T | Promise<T>, what: string): Promise<NonNullable<T>> {
  for (const end = Date.now() + 5000; Date.now() < end; await pause(5)) { const got = await check(); if (got) return got as NonNullable<T>; }
  return assert.fail(`never came: ${what}`);
}

/** VS Code's secret storage: one for all the windows, which are told of each change. */
function fakeSecrets() {
  const kept = new Map<string, string>();
  const told: (() => void)[] = [];
  const change = (work: () => void) => { work(); for (const tell of told) queueMicrotask(tell); };
  return {
    kept, told,
    get: async (key: string) => kept.get(key),
    store: async (key: string, value: string) => change(() => kept.set(key, value)),
    delete: async (key: string) => change(() => kept.delete(key)),
  };
}
type Secrets = ReturnType<typeof fakeSecrets>;

function tempFolder(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'egm-companion-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

async function relayOn(t: TestContext, options = {}, port = 0) {
  const relay: Any = startRelay({ createdPerMinute: 100, ...options });
  await new Promise<void>((ready) => relay.listen(port, '127.0.0.1', ready));
  const stop = () => new Promise<void>((done) => { relay.close(() => done()); relay.closeAllConnections(); });
  t.after(stop);
  return { relay, stop, port: relay.address().port, url: `http://127.0.0.1:${relay.address().port}` };
}

const TIMING = { beat: 30, silence: 400, session: 60_000, handshake: 3000, endLater: 40 };
const RELAY_TIMING = { silence: 2000, request: 2000, retry: [20, 20, 40] };

/** A window of VS Code on a project. `told: false`: it hears nothing of the secrets' changes. */
function openWindow(t: TestContext, { secrets, folder, url, name = 'mon-projet', told = true, timing = {}, now }: { secrets: Secrets; folder: string; url: string; name?: string; told?: boolean; timing?: object; now?: () => number }) {
  const settings = { enabled: true, serverUrl: url };
  const pages: Any[] = [];
  const window: Any = { settings, pages, tells: [] as string[], status: undefined };
  const store = createLinkStore({ secrets, folder, now });
  window.store = store;
  window.companion = createCompanion({
    store, settings: () => settings, project: () => (name ? { uri: `file:///${name}`, name } : undefined),
    timing: { ...TIMING, ...timing }, relayTiming: RELAY_TIMING,
    ui: {
      status: (now: Any) => { window.status = now; },
      tell: (key: string) => { window.tells.push(key); },
      pairing(onClose: () => void) {
        const page: Any = { close: onClose, focused: 0 };
        pages.push(page);
        return {
          show: (link: string) => { page.link = link; },
          confirm: (asked: Any) => { page.asked = asked; return new Promise((next) => { page.answer = next; }); },
          done: (project: string) => { page.done = project; },
          fail: (key: string) => { page.failed = key; page.answer?.(false); },
          focus: () => { page.focused += 1; },
        };
      },
    },
  });
  const refresh = () => window.companion.refresh();
  if (told) secrets.told.push(refresh);
  t.after(() => { secrets.told.splice(secrets.told.indexOf(refresh), told ? 1 : 0); window.companion.dispose(); });
  window.state = () => window.status?.state;
  return window;
}

/** The phone: what the PWA will do, by hand. */
function phoneOn(t: TestContext, url: string) {
  const stop = new AbortController();
  t.after(() => stop.abort());
  const phone: Any = { events: [], keys: undefined };
  const call = async (path: string, headers: Record<string, string>, body?: object) => (await fetch(`${url}/api/1/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })).status;
  async function listen(path: string, headers: Record<string, string>) {
    const mine = new AbortController();
    const res = await fetch(`${url}/api/1/${path}`, { headers, signal: AbortSignal.any([stop.signal, mine.signal]) });
    const stream: Any = { status: res.status, events: [], close: () => mine.abort(), closed: false };
    if (!res.ok) return stream;
    (async () => {
      let text = '';
      const decoder = new TextDecoder();
      try {
        for await (const part of res.body as Any) {
          text += decoder.decode(part, { stream: true });
          for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
            const [, event, data] = /^event: (.+)\ndata: (.+)$/.exec(text.slice(0, at))!;
            stream.events.push({ event, data: JSON.parse(data) });
            text = text.slice(at + 2);
          }
        }
      } catch { /* cut */ }
      stream.closed = true;
    })();
    stream.next = async (event: string) => {
      await until(() => stream.events.some((one: Any) => one.event === event), `${event} on ${path}`);
      return stream.events.splice(stream.events.findIndex((one: Any) => one.event === event), 1)[0].data;
    };
    return stream;
  }
  return Object.assign(phone, {
    /** Scans the QR code: gives the digits, once message 3 is sent. */
    async scan(link: string, name = 'Pixel') {
      const { publicKey, secret } = P.readLinkAddress(link);
      phone.nextKeys = await P.createKeys();
      phone.pair = await P.phonePairing({ publicKey, secret, name, keys: phone.nextKeys });
      phone.nextComputer = publicKey;
      const guest = { 'Companion-Link': phone.pair.linkId };
      phone.box = await listen('pair', guest);
      assert.equal(await call('pair', guest, await phone.pair.begin()), 204);
      const { envelope, code } = await phone.pair.answer(await phone.box.next('msg'));
      phone.third = envelope;
      assert.equal(await call('pair', guest, envelope), 204);
      return code;
    },
    /** Message 4: linked. */
    async linked() {
      const link = await phone.pair.finish(await phone.box.next('msg'));
      Object.assign(phone, { link, linkId: phone.pair.linkId, keys: phone.nextKeys, computerKey: phone.nextComputer });
      phone.box.close();
      return link;
    },
    headers: () => ({ 'Companion-Link': phone.linkId, Authorization: `Bearer ${phone.link.token}` }),
    async connect() {
      phone.stream = await listen('phone', phone.headers());
      return phone.stream.status;
    },
    /** Opens a session and says hello: gives the state. */
    async session() {
      const { windowId } = await phone.stream.next('computer');
      return phone.open(windowId);
    },
    async open(windowId: string, before = async () => {}, first: { type: string } = { type: 'hello' }) {
      const opening = await P.phoneSession({ keys: phone.keys, computerKey: phone.computerKey, windowId });
      phone.first = await opening.begin();
      assert.equal(await call('phone', phone.headers(), phone.first), 204);
      let answer;
      do answer = await phone.stream.next('msg'); while (answer.t !== 'hs' || answer.s !== opening.sessionId);
      phone.sessionId = opening.sessionId;
      phone.channel = await opening.finish(answer);
      await before();
      await phone.say(first);
      return first.type === 'hello' ? phone.hear('state') : undefined;
    },
    async say(content: object) { for (const one of await phone.channel.seal(content)) phone.sent = await call('phone', phone.headers(), one); },
    /** The next content of a type in this session; the others are skipped. */
    async hear(type: string) {
      for (;;) {
        const envelope = await phone.stream.next('msg');
        if (envelope.s !== phone.sessionId || envelope.t !== 'msg') continue;
        const content = await phone.channel.open(envelope);
        if (content?.type === type) return content;
      }
    },
    post: (envelope: object) => call('phone', phone.headers(), envelope),
  });
}

/** Links a phone to a window: the whole path a person takes. */
async function link(t: TestContext, window: Any, url: string, phone = phoneOn(t, url)) {
  await window.companion.enable();
  const page = window.pages.at(-1);
  await until(() => page.link, 'the QR code');
  const code = await phone.scan(page.link);
  await until(() => page.asked, 'the question');
  assert.equal(page.asked.code, code);
  page.answer(true);
  await phone.linked();
  await until(() => page.done && window.state() === 'waiting', 'linked');
  return phone;
}
async function setup(t: TestContext, options = {}) {
  const server = await relayOn(t);
  const secrets = fakeSecrets();
  const folder = tempFolder(t);
  const window = openWindow(t, { secrets, folder, url: server.url, ...options });
  return { ...server, secrets, folder, window };
}

// --- The stored link ---

const linkData = (over = {}) => ({
  linkId: 'L1', serverUrl: 'https://a.example', project: { uri: 'file:///p', name: 'p' }, phone: { key: 'K', name: 'Pixel' },
  rights: { follow: true }, keys: { privateKey: 'x', publicKey: 'y' }, tokens: { computer: 'c', phone: 'd' }, ...over,
});

test('a link needs its secret and its file, both of the same link', async (t) => {
  const secrets = fakeSecrets();
  const folder = tempFolder(t);
  const store = createLinkStore({ secrets, folder });
  assert.equal(await store.read(), undefined);
  await store.create(linkData());
  const read = await store.read();
  assert.deepEqual({ ...read, created: 0 }, { v: 1, created: 0, ...linkData() });
  assert.equal(await store.holds('L1'), true);
  assert.equal(await store.holds('L2'), false);
  const file = join(folder, 'link.json');
  const first = readFileSync(file, 'utf8');
  for (const secret of ['"c"', '"d"', '"x"']) assert.ok(!JSON.parse(first).body.includes(secret), 'the file holds no secret');

  // Changed, made up, or an old one put back.
  const { body, mac } = JSON.parse(first);
  for (const bad of [{ body: body.replace('"follow":true', '"commands":true'), mac }, { body, mac: 'AAAA' }, { body }, {}, null]) {
    writeFileSync(file, JSON.stringify(bad));
    assert.equal(await store.holds('L1'), false, JSON.stringify(bad));
  }
  await store.create(linkData({ linkId: 'L2' }));
  assert.equal(await store.holds('L2'), true);
  writeFileSync(file, first);
  assert.equal(await store.holds('L1'), false);
  assert.equal(await store.holds('L2'), false);
  assert.deepEqual(readdirSync(folder), ['link.json'], 'no draft is left');
});

test('a stop halfway, two creations at once, or two hosts: at most one link works', async (t) => {
  const secrets = fakeSecrets();
  const [here, there] = [tempFolder(t), tempFolder(t)];
  const local = createLinkStore({ secrets, folder: here });
  const wsl = createLinkStore({ secrets, folder: there });
  await local.create(linkData());
  // Stopped after the secret: the old file is no longer vouched for.
  const broken = createLinkStore({ secrets, folder: join(here, 'link.json', 'x') });
  await assert.rejects(broken.create(linkData({ linkId: 'L2' })));
  assert.equal(await local.read(), undefined);
  assert.equal((await local.secret()).linkId, 'L2');

  await Promise.all([local.create(linkData({ linkId: 'L3' })), wsl.create(linkData({ linkId: 'L4' }))]);
  const alive = [await local.holds('L3'), await wsl.holds('L4')];
  assert.equal(alive.filter(Boolean).length, 1, 'the second ends the first, even on another host');
  await local.destroy();
  assert.deepEqual([await local.read(), await wsl.read()], [undefined, undefined]);
});

test('a damaged secret is no link, but can be removed; one that stays is said', async (t) => {
  const secrets = fakeSecrets();
  const store = createLinkStore({ secrets, folder: tempFolder(t) });
  for (const text of ['', 'x', '{}', '{"v":1}']) {
    secrets.kept.set(SECRET, text);
    assert.deepEqual(await store.secret(), { damaged: true });
    assert.equal(await store.read(), undefined);
  }
  await store.destroy();
  assert.equal(await store.secret(), undefined);
  await store.create(linkData());
  await assert.rejects(createLinkStore({ secrets: { ...secrets, delete: async () => {} }, folder: tempFolder(t) }).destroy());
});

test('thirty days without a session', async (t) => {
  let now = 1e12;
  const store = createLinkStore({ secrets: fakeSecrets(), folder: tempFolder(t), now: () => now });
  const day = 24 * 60 * 60_000;
  await store.create(linkData());
  now += 29 * day;
  assert.equal(await store.unused(await store.read()), false);
  await store.used('L1');
  now += 30 * day;
  assert.equal(await store.unused(await store.read()), false);
  now += 1;
  assert.equal(await store.unused(await store.read()), true);
  await store.used('another');
  assert.equal(await store.unused(await store.read()), true);
});

// --- The QR code ---

test('QR codes: those a reference generator gives, to the module', () => {
  // Compared once, by hand, with qrcode-terminal (shipped with npm); the shorter ones read by OpenCV.
  const known: [string, number, string][] = [
    ['a', 21, 'e8ab680854e4019c'],
    [`https://example.org/#p=1.${'A'.repeat(43)}.${'b'.repeat(43)}`, 45, '81f66c1518424377'],
    ['x'.repeat(300), 69, 'a6c4c99a50e77d18'],
    ['x'.repeat(666), 97, '497df6c35a67d13f'],
  ];
  for (const [text, side, hash] of known) {
    const rows = qrMatrix(text).map((row: boolean[]) => row.map(Number).join(''));
    assert.equal(rows.length, side);
    assert.equal(createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 16), hash);
  }
  assert.throws(() => qrMatrix('x'.repeat(667)), /too long/);
  assert.match(qrSvg('a'), /^<svg [^>]*viewBox="0 0 29 29"/);
});

test('the server\'s address: https, or this computer', () => {
  for (const [text, wanted] of [['https://a.example/', 'https://a.example'], [' https://a.example/egm/ ', 'https://a.example/egm'], ['http://localhost:8080', 'http://localhost:8080'], ['http://127.0.0.1:1', 'http://127.0.0.1:1']]) assert.equal(relayAddress(text), wanted);
  for (const bad of ['', undefined, 'a.example', 'http://a.example', 'http://localhost.a.example', 'ftp://a.example', 'https://u:p@a.example', 'https://a.example/?x', 'https://a.example/#x']) assert.equal(relayAddress(bad), undefined, String(bad));
});

test('an envelope is sent again, the same, when the server stumbles; not when it refuses', async (t) => {
  const got: string[] = [];
  const answers = [503, 0, 204, 204, 409];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (part) => { body += part; }).on('end', () => {
      got.push(body);
      const status = answers.shift();
      if (!status) { res.destroy(); return; }
      res.writeHead(status);
      res.end(status === 503 ? '{"error":"busy"}' : status === 409 ? '{"error":"absent"}' : undefined);
    });
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const relay = createRelay({ serverUrl: `http://127.0.0.1:${(server.address() as Any).port}`, linkId: 'x', token: 'y', timing: RELAY_TIMING });
  const sent = await Promise.allSettled([relay.send({ n: 0 }), relay.send({ n: 1 }), relay.send({ n: 2 })]);
  assert.deepEqual(got, ['{"n":0}', '{"n":0}', '{"n":0}', '{"n":1}', '{"n":2}'], 'one after the other');
  assert.deepEqual(sent.map((one) => one.status), ['fulfilled', 'fulfilled', 'rejected']);
});

// --- Linking ---

test('a phone is linked, opens a session, and comes back after a reload of VS Code', async (t) => {
  const { window, url, secrets, folder } = await setup(t);
  const phone = await link(t, window, url);
  assert.deepEqual(window.pages[0].asked, { name: 'Pixel', code: window.pages[0].asked.code, previous: undefined });
  assert.equal(phone.link.project, 'mon-projet');
  assert.deepEqual(phone.link.rights, { follow: true });
  assert.equal(await phone.connect(), 200);
  const state = await phone.session();
  assert.deepEqual({ ...state, mark: 0 }, { type: 'state', project: 'mon-projet', rights: { follow: true }, mark: 0, got: 1 });
  assert.equal(window.state(), 'connected');
  const beat = await phone.hear('beat');
  assert.ok(beat.mark > state.mark);

  window.companion.dispose();
  assert.deepEqual(await phone.stream.next('computer'), { windowId: null });
  const again = openWindow(t, { secrets, folder, url });
  await again.companion.refresh();
  assert.equal((await phone.session()).project, 'mon-projet');
  assert.equal(again.state(), 'connected');
  assert.equal(again.pages.length, 0, 'without another QR code');
});

test('refused, closed or late: nothing is linked, and the link in place still works', async (t) => {
  const { window, url, secrets, relay } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  const kept = secrets.kept.get(SECRET);
  const before = relay.counts().links;

  const other = phoneOn(t, url);
  for (const how of ['refused', 'closed', 'closed before']) {
    await window.companion.enable();
    const page = window.pages.at(-1);
    await until(() => page.link, 'the QR code');
    if (how !== 'closed before') {
      await other.scan(page.link);
      await until(() => page.asked, 'the question');
      assert.equal(page.asked.previous, 'mon-projet', 'what will be lost is said');
    }
    if (how === 'refused') { page.answer(false); await until(() => page.failed === 'refused', 'said'); } else page.close();
    page.answer?.(true); // too late
    await until(() => relay.counts().links === before, 'the relay forgets it');
    assert.equal(secrets.kept.get(SECRET), kept, how);
    assert.equal(page.done, undefined);
  }
  await phone.hear('beat');
  assert.equal(window.state(), 'connected');
});

test('an old or forged message shows no question; a second page is the first one', async (t) => {
  const { window, url } = await setup(t);
  await window.companion.enable();
  const page = window.pages[0];
  await until(() => page.link, 'the QR code');
  await window.companion.enable();
  assert.deepEqual([window.pages.length, page.focused], [1, 1]);
  const { publicKey } = P.readLinkAddress(page.link);
  const thief = await P.phonePairing({ publicKey, secret: P.randomSecret(), name: 'X', keys: await P.createKeys() });
  const post = async (body: object) => (await fetch(`${url}/api/1/pair`, { method: 'POST', headers: { 'Companion-Link': thief.linkId }, body: JSON.stringify(body) })).status;
  assert.equal(await post(await thief.begin()), 204);
  await pause();
  assert.deepEqual([page.asked, page.failed], [undefined, undefined]);
  // The right phone still can.
  const phone = phoneOn(t, url);
  const code = await phone.scan(page.link);
  await until(() => page.asked, 'the question');
  assert.equal(page.asked.code, code);
  assert.equal(await post(phone.third), 204);
  await pause();
  assert.equal(page.failed, undefined, 'message 3 sent again changes nothing');
});

test('a wrong message 3 cancels, without a question', async (t) => {
  const { window, url } = await setup(t);
  await window.companion.enable();
  const page = window.pages[0];
  const link = await until(() => page.link, 'the QR code');
  const { publicKey, secret } = P.readLinkAddress(link);
  const pair = await P.phonePairing({ publicKey, secret, name: 'X', keys: await P.createKeys() });
  const post = (body: object) => fetch(`${url}/api/1/pair`, { method: 'POST', headers: { 'Companion-Link': pair.linkId }, body: JSON.stringify(body) });
  await post(await pair.begin());
  await pause();
  await post({ t: 'pair', v: 1, linkId: pair.linkId, step: 3, c: P.encode(P.randomSecret()) });
  await until(() => page.failed === 'mismatch', 'said');
  assert.equal(page.asked, undefined);
  assert.equal(await window.store.secret(), undefined);
});

test('what is missing is said, and nothing is opened', async (t) => {
  const { window, url, relay, secrets, folder } = await setup(t);
  window.settings.enabled = false;
  await window.companion.enable();
  window.settings.enabled = true;
  window.settings.serverUrl = 'http://a.example';
  await window.companion.enable();
  window.settings.serverUrl = url;
  await openWindow(t, { secrets, folder, url, name: '' }).companion.enable();
  assert.deepEqual(window.tells, ['disabled', 'noServer']);
  assert.equal(window.pages.length, 0);
  assert.equal(relay.counts().streams, 0);
  window.settings.serverUrl = 'http://127.0.0.1:9';
  await window.companion.enable();
  await until(() => window.pages[0].failed === 'unreachable', 'a server that does not answer');
});

test('a link that cannot be written is not half made', async (t) => {
  const { url } = await relayOn(t);
  const secrets = fakeSecrets();
  const folder = tempFolder(t);
  writeFileSync(join(folder, 'file'), '');
  const window = openWindow(t, { secrets, folder: join(folder, 'file'), url });
  await window.companion.enable();
  const page = window.pages[0];
  await until(() => page.link, 'the QR code');
  await phoneOn(t, url).scan(page.link);
  await until(() => page.asked, 'the question');
  page.answer(true);
  await until(() => page.failed === 'notSaved', 'said');
  assert.equal(secrets.kept.size, 0);
});

// --- One link at a time ---

test('another project linked: the first phone is told, and gets nothing more', async (t) => {
  const { window, url, secrets, folder, relay } = await setup(t);
  const first = await link(t, window, url);
  await first.connect();
  await first.session();
  const other = openWindow(t, { secrets, folder, url, name: 'autre' });
  await other.companion.refresh();
  assert.deepEqual(other.status, { state: 'other', project: 'mon-projet' });

  const second = phoneOn(t, url);
  await other.companion.enable();
  const page = other.pages[0];
  await until(() => page.link, 'the QR code');
  await second.scan(page.link);
  await until(() => page.asked, 'the question');
  assert.equal(page.asked.previous, 'mon-projet');
  page.answer(true);
  await second.linked();
  await first.hear('ended');
  await until(() => window.state() === 'other' && other.state() === 'waiting', 'both windows show it');
  assert.equal(window.status.project, 'autre');
  await until(() => relay.counts().links === 1, 'the relay forgets the first');
  assert.equal(await first.connect(), 401);
  await second.connect();
  assert.equal((await second.session()).project, 'autre');
});

test('a window that hears nothing of it stops all the same, at its next sending', async (t) => {
  const { url, relay } = await relayOn(t);
  const secrets = fakeSecrets();
  const window = openWindow(t, { secrets, folder: tempFolder(t), url, told: false });
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  // From another host: its own folder, the same secrets.
  const wsl = openWindow(t, { secrets, folder: tempFolder(t), url, name: 'wsl', told: false });
  await wsl.companion.refresh();
  assert.equal(wsl.state(), 'other');
  assert.equal(await wsl.companion.disable(), true);
  assert.equal(wsl.state(), undefined);
  await phone.hear('ended');
  await until(() => window.status === undefined && relay.counts().links === 0, 'nothing is left');
});

test('a link removed while its window was closed: the relay is told later, by the other one', async (t) => {
  const { window, url, secrets, folder, relay } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect(); // its stream keeps the link at the relay
  window.companion.dispose();
  const other = openWindow(t, { secrets, folder, url, name: 'autre' });
  assert.equal(await other.companion.disable(), true);
  await until(() => relay.counts().links === 0, 'forgotten');
  assert.equal(existsSync(join(folder, 'link.json')), false);
  assert.equal(await other.companion.disable(), false);
});

test('the same project in two windows: the last one serves it, the other can take it back', async (t) => {
  const { window, url, secrets, folder } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  const second = openWindow(t, { secrets, folder, url });
  await second.companion.refresh();
  await until(() => window.state() === 'elsewhere', 'the first one steps back');
  await pause(150);
  assert.equal(second.state(), 'waiting', 'and does not fight');
  await window.companion.takeOver();
  await until(() => second.state() === 'elsewhere' && window.state() === 'waiting', 'taken back');
  await phone.stream.next('computer');
  phone.stream.events.length = 0;
  assert.equal((await phone.open(window.companion.windowId)).project, 'mon-projet');
});

test('the phone ends the link', async (t) => {
  const { window, url, secrets, folder } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  await phone.say({ type: 'unknown' });
  await phone.say({ type: 'end' });
  await phone.hear('ended');
  await until(() => window.tells.includes('endedByPhone'), 'said');
  assert.equal(secrets.kept.size, 0);
  assert.equal(existsSync(join(folder, 'link.json')), false);
  assert.equal(window.status, undefined);
});

// --- Settings ---

test('turned off in the settings, now or while VS Code was closed, the link is destroyed', async (t) => {
  const { window, url, secrets, folder, relay } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  window.settings.enabled = false;
  await window.companion.refresh();
  await phone.hear('ended');
  assert.equal(secrets.kept.size, 0);
  assert.equal(window.status, undefined);

  window.settings.enabled = true;
  await link(t, window, url);
  window.companion.dispose();
  const reopened = openWindow(t, { secrets, folder, url });
  reopened.settings.enabled = false;
  await reopened.companion.refresh();
  assert.equal(secrets.kept.size, 0);
  await until(() => relay.counts().links === 0, 'the relay forgets it');
});

test('another server address suspends the link, without destroying it: it may be typed letter by letter', async (t) => {
  const { window, url, secrets } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  window.settings.serverUrl = `${url}/x`;
  await window.companion.refresh();
  assert.deepEqual(window.status, { state: 'address', project: 'mon-projet' });
  assert.deepEqual(await phone.stream.next('computer'), { windowId: null });
  assert.equal(secrets.kept.size, 1);
  window.settings.serverUrl = url;
  await window.companion.refresh();
  assert.equal((await phone.session()).project, 'mon-projet');
});

test('unused for thirty days, the link is destroyed and it is said', async (t) => {
  let now = Date.now();
  const { window, url, secrets, folder } = await setup(t, { now: () => now });
  await link(t, window, url);
  window.companion.dispose();
  now += 31 * 24 * 60 * 60_000;
  const later = openWindow(t, { secrets, folder, url, now: () => now });
  await later.companion.refresh();
  assert.deepEqual(later.tells, ['unused']);
  assert.equal(secrets.kept.size, 0);
});

// --- Sessions ---

test('an old message 1 sent again does not close the session', async (t) => {
  const { window, url } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  const old = phone.first;
  for (let i = 0; i < 5; i += 1) assert.equal(await phone.post(old), 204);
  await pause();
  assert.equal(window.state(), 'connected');
  phone.stream.events.length = 0;
  await pause(100);
  assert.ok(phone.stream.events.some((one: Any) => one.data.t === 'msg' && one.data.s === phone.sessionId), 'the session goes on');
});

test('an old message 1 does not take the place of a session being opened; a session starts with hello', async (t) => {
  const { window, url } = await setup(t);
  const phone = await link(t, window, url);
  await phone.connect();
  const { windowId } = await phone.stream.next('computer');
  await phone.open(windowId);
  const old = phone.first;
  phone.stream.close();
  await until(() => window.state() === 'waiting', 'gone');
  await phone.connect();
  await phone.open(windowId, async () => { assert.equal(await phone.post(old), 204); });
  assert.equal(window.state(), 'connected');
  phone.stream.close();
  await until(() => window.state() === 'waiting', 'gone again');
  await phone.connect();
  await phone.open(windowId, undefined, { type: 'end' });
  await pause();
  assert.equal(window.state(), 'waiting');
  assert.ok(await window.store.secret(), 'the link is still there');
});

test('a newer session takes the place of the other', async (t) => {
  const { window, url } = await setup(t, { timing: { silence: 60_000 } });
  const phone = await link(t, window, url);
  await phone.connect();
  const { windowId } = await phone.stream.next('computer');
  await phone.open(windowId);
  const [stale] = await phone.channel.seal({ type: 'end' });
  await phone.open(windowId);
  assert.equal(await phone.post(stale), 204);
  await phone.hear('beat');
  assert.equal(window.state(), 'connected', 'the end asked in the old session is not heard');
  const [next] = await phone.channel.seal({ type: 'x' });
  await phone.post({ ...next, c: P.encode(P.randomSecret()) });
  await until(() => window.state() === 'waiting', 'closed');
  await phone.open(windowId);
  assert.equal(window.state(), 'connected');
});

test('a wrong message, or the phone leaving, closes the session at once: no beat is waited for', async (t) => {
  const { window, url } = await setup(t, { timing: { beat: 60_000, silence: 60_000 } });
  const phone = await link(t, window, url);
  await phone.connect();
  const { windowId } = await phone.stream.next('computer');
  await phone.open(windowId);
  const [next] = await phone.channel.seal({ type: 'x' });
  await phone.post({ ...next, c: P.encode(P.randomSecret()) });
  await until(() => window.state() === 'waiting', 'closed');
  await phone.open(windowId);
  assert.equal(window.state(), 'connected');
  phone.stream.close();
  await until(() => window.state() === 'waiting', 'gone');
});

test('a silent phone, or one that leaves, is no longer shown as connected', async (t) => {
  const { window, url } = await setup(t, { timing: { silence: 1200 } });
  const phone = await link(t, window, url);
  await phone.connect();
  await phone.session();
  await pause(700);
  await phone.say({ type: 'beat' });
  await pause(700);
  assert.equal(window.state(), 'connected');
  await until(() => window.state() === 'waiting', 'silence');
  phone.stream.close();
  await phone.connect();
  await phone.session();
  assert.equal(window.state(), 'connected');
  phone.stream.close();
  await until(() => window.state() === 'waiting', 'gone');
});

test('the server stopped, then back: the link works again by itself', async (t) => {
  const { window, url, stop, port } = await setup(t);
  const phone = await link(t, window, url);
  await stop();
  await until(() => window.state() === 'offline', 'shown');
  await relayOn(t, {}, port);
  await until(() => window.state() === 'waiting', 'back');
  await phone.connect();
  assert.equal((await phone.session()).project, 'mon-projet');
});
