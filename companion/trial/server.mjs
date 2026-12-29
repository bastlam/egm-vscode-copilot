// Trial server for the companion's channel (roadmap/pwa-compagnon-etude.md, lot 0). Not the companion's
// server: it only answers channel.cjs, keeps nothing and stops by itself. One file, no dependency.
//   TRIAL_TOKEN=<16 characters or more> [PORT=8080] [TRIAL_HOURS=24] node server.mjs
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 512 * 1024;
const MAX_STREAMS = 8;
const MAX_REFUSED = 30; // wrong tokens per minute, all callers together
const sha = (text) => createHash('sha256').update(text).digest();
const seconds = (value, fallback) => Math.min(600, Math.max(0.05, Number(value) || fallback));

export function trialServer(token) {
  if (!token || token.length < 16) throw new Error('TRIAL_TOKEN : 16 caractères au moins.');
  const expected = sha(`Bearer ${token}`);
  const streams = new Map(); // channel -> send(event, data)
  let refused = 0;
  const refill = setInterval(() => { refused = 0; }, 60_000);
  refill.unref();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://trial');
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    // What stands between the two, without any address.
    const via = { forwarded: String(req.headers['x-forwarded-for'] ?? '').split(',').filter(Boolean).length, via: !!req.headers.via };
    if (req.method === 'GET' && url.pathname === '/health') return json(200, { trial: 'egm-channel', ...via });
    if (refused >= MAX_REFUSED) return json(429, { error: 'too many refusals' });
    if (!timingSafeEqual(sha(req.headers.authorization ?? ''), expected)) { refused += 1; return json(401, { error: 'token' }); }

    const channel = url.searchParams.get('ch') ?? '';
    if (req.method === 'GET' && url.pathname === '/stream') {
      if (streams.size >= MAX_STREAMS) return json(503, { error: 'too many streams' });
      if (!channel || streams.has(channel)) return json(409, { error: 'channel' });
      res.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no',
      });
      const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      streams.set(channel, send);
      send('hello', via);
      let n = 0;
      const timer = setInterval(() => send('tick', { n: ++n }), seconds(url.searchParams.get('every'), 15) * 1000);
      res.on('close', () => { clearInterval(timer); streams.delete(channel); });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/poll') {
      const timer = setTimeout(() => json(200, { polled: true }), seconds(url.searchParams.get('wait'), 25) * 1000);
      res.on('close', () => clearTimeout(timer));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/up') {
      const parts = [];
      let size = 0;
      try {
        for await (const part of req) {
          size += part.length;
          if (size > MAX_BODY) { json(413, { error: 'size' }); req.destroy(); return; }
          parts.push(part);
        }
      } catch { return; } // the caller left
      const id = url.searchParams.get('id') ?? '';
      const send = streams.get(channel);
      send?.('echo', { id });
      return json(send ? 200 : 404, { size, sha256: createHash('sha256').update(Buffer.concat(parts)).digest('hex') });
    }
    return json(404, { error: 'path' });
  });
  server.on('close', () => clearInterval(refill));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8080;
  const hours = Number(process.env.TRIAL_HOURS) || 24;
  const server = trialServer(process.env.TRIAL_TOKEN);
  const stop = () => { server.close(); server.closeAllConnections(); };
  server.listen(port, () => console.log(`Essai du canal : port ${port}, arrêt automatique dans ${hours} h.`));
  setTimeout(stop, hours * 3_600_000).unref();
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
