// The trial must see what a network does to the channel: each bad proxy here is one it has to report.
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import { trialServer } from './server.mjs';

const { runTrial, report, serverUrl } = createRequire(import.meta.url)('./channel.cjs');
const TOKEN = 'jeton-de-test-0123456789';
const listen = (server) => new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)));

/** A trial through a proxy whose `relay(from, to, req)` passes the server's reply on in its own way. */
async function through(t, relay, token = TOKEN) {
  const server = trialServer(TOKEN);
  const port = await listen(server);
  const proxy = createServer((req, res) => {
    const on = request({ port, host: '127.0.0.1', path: req.url, method: req.method, headers: req.headers }, (reply) => relay(reply, res, req));
    on.on('error', () => res.destroy());
    res.on('close', () => on.destroy());
    req.pipe(on);
  });
  const front = await listen(proxy);
  t.after(() => { for (const s of [proxy, server]) { s.close(); s.closeAllConnections(); } });
  const result = await runTrial({ url: `http://127.0.0.1:${front}`, token, minutes: 0.05, scale: 0.05 });
  return { ...result, port: front, of: (name) => result.steps.find((x) => x.name.startsWith(name))?.status };
}
const pass = (reply, res) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); };
const isStream = (reply) => /event-stream/.test(reply.headers['content-type'] ?? '');

// Together: each has its own server and proxy, and mostly waits.
describe('the trial', { concurrency: 8 }, () => {
test('a clear network: everything passes, and the report tells neither the address nor the token', async (t) => {
  const r = await through(t, pass);
  assert.deepEqual(r.steps.filter((x) => x.status !== 'ok'), []);
  assert.equal(r.steps.length, 7);
  assert.match(r.verdict, /convient/);
  assert.doesNotMatch(report(r, 'test'), new RegExp(`${TOKEN}|127\\.0\\.0\\.1|${r.port}`));
});

test('a proxy that holds the stream: SSE is ruled out, the held request offered instead', async (t) => {
  const r = await through(t, (reply, res) => {
    if (!isStream(reply)) return pass(reply, res);
    reply.resume(); // read, never passed on
  });
  assert.equal(r.of('Flux immédiat'), 'fail');
  assert.equal(r.of('Requête tenue'), 'ok');
  assert.match(r.verdict, /inutilisable.*repli/);
});

test('a proxy that delivers in blocks is not taken for a live stream', async (t) => {
  const r = await through(t, (reply, res) => {
    if (!isStream(reply)) return pass(reply, res);
    res.writeHead(200, reply.headers);
    const kept = [];
    reply.on('data', (part) => kept.push(part));
    setTimeout(() => res.write(Buffer.concat(kept)), 520);
  });
  assert.equal(r.of('Flux immédiat'), 'fail');
});

test('a proxy that cuts silent connections: the beat is asked for, the stream with a beat holds', async (t) => {
  const r = await through(t, (reply, res) => {
    pass(reply, res);
    if (!isStream(reply)) return;
    let timer = setTimeout(() => res.destroy(), 1800);
    reply.on('data', () => { clearTimeout(timer); timer = setTimeout(() => res.destroy(), 1800); });
    res.on('close', () => clearTimeout(timer));
  });
  assert.equal(r.of('Flux muet'), 'warn');
  assert.equal(r.of('Flux avec battement'), 'ok');
});

test('a proxy that cuts long connections: counted, and the stream opened again', async (t) => {
  const r = await through(t, (reply, res) => { pass(reply, res); if (isStream(reply)) setTimeout(() => res.destroy(), 1300); });
  assert.equal(r.of('Flux avec battement'), 'warn');
  assert.match(r.verdict, /reconnexion/);
});

test('a proxy that changes what is sent, a page in place of the server, a wrong token', async (t) => {
  const changed = await through(t, (reply, res, req) => {
    if (!req.url.includes('id=big')) return pass(reply, res);
    reply.resume(); res.writeHead(403, { 'Content-Type': 'text/html' }); res.end('<h1>Bloqué</h1>');
  });
  assert.equal(changed.of('Envoi de 300 Ko'), 'fail');
  assert.match(changed.verdict, /au moins un point échoue/);
  const page = await through(t, (reply, res) => { reply.resume(); res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<h1>Connexion</h1>'); });
  assert.equal(page.of('Serveur joint'), 'fail');
  assert.equal(page.steps.length, 1);
  const wrong = await through(t, pass, 'un-autre-jeton-0123456789');
  assert.match(wrong.steps[1].detail, /401/);
});

test('only https, except for this computer; the server refuses a short token', () => {
  assert.equal(serverUrl(' https://a.example/x/ '), 'https://a.example/x');
  for (const bad of ['http://a.example', 'https://u:p@a.example', 'https://a.example/?t=1', 'ftp://a.example']) assert.throws(() => serverUrl(bad));
  assert.throws(() => trialServer('court'));
});
});
