// The companion's relay: passes sealed envelopes between a computer and its phone, and serves the
// phone's page. It holds no key, reads no content, writes nothing to disk and logs nothing about anyone.
// What it knows of a link comes from the computer each time it connects: after a restart, all is back
// by itself. The contract is described in ../README.md; no dependency.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { isIPv6 } from 'node:net';

const MB = 1024 * 1024;
const MINUTE = 60_000;
const DEFAULTS = {
  trustProxy: false, // the caller's address is the last one of X-Forwarded-For
  files: new Map(), // path -> { type, body, etag }: the phone's page (files.mjs)
  beatMs: 15_000,
  pairMs: 5 * MINUTE, // life of the box where a link is created
  idleMs: 10 * MINUTE, // a link without any stream is forgotten after this
  maxLinks: 200,
  linksPerCaller: 20,
  createdPerMinute: 10, // links one caller may create
  callerPerMinute: 300, // requests of one caller without a right token, page included
  linkPerMinute: 600, // requests of one link
  linkBytesPerMinute: 30 * MB,
  streamsPerCaller: 40,
  bufferBytes: 4 * MB, // waiting for one slow stream
  totalBufferBytes: 64 * MB, // waiting for all of them
};
const ENVELOPE_MAX = 90_000; // a Noise message in base64url, and its clear fields
const PAIR_MAX = 4096;
const PAIR_MESSAGES = 20; // from phones, for one link's creation
const PAIR_STREAMS = 4;
const VERSION = 1;
const ID = /^[\w-]{22}$/; // 16 bytes
const HASH = /^[\w-]{43}$/; // 32 bytes

const PAGE_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; "
    + "manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

class Refusal extends Error {
  constructor(status, code, more) { super(code); Object.assign(this, { status, code, more }); }
}
const refuse = (status, code, more) => { throw new Refusal(status, code, more); };

const hashOf = (token) => createHash('sha256').update(token).digest('base64url');
const sameHash = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Who calls: an IPv4 address, or the /64 network of an IPv6 one, which a single person may hold. */
function callerOf(req, trustProxy) {
  let address = req.socket.remoteAddress ?? '';
  if (trustProxy) address = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || address;
  address = address.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!isIPv6(address)) return address.slice(0, 45);
  const [head, tail] = address.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':');
}

/** Counts per minute: `take(key, amount, max)` is false once `max` is passed. Bounded, whoever calls. */
function counter() {
  let counts = new Map();
  return {
    take(key, amount, max) {
      const kept = counts.has(key) || counts.size < 10_000 ? key : 'others';
      const count = (counts.get(kept) ?? 0) + amount;
      counts.set(kept, count);
      return count <= max;
    },
    clear() { counts = new Map(); },
  };
}

/** The HTTP server, not listening yet. `options`: see DEFAULTS. */
export function createRelay(options = {}) {
  const o = { ...DEFAULTS, ...options };
  /**
   * linkId -> { computerHash, phoneHash, caller, computer, phone, pairing, idleSince }, where `computer`
   * and `phone` are their streams and `pairing` the box of a link being created.
   */
  const links = new Map();
  const streams = new Set();
  const [callers, creations, linkRequests, linkBytes] = [counter(), counter(), counter(), counter()];

  // --- Streams ---

  /** Opens the answer as a stream of events: { send(event, data), end(), caller }. */
  function openStream(req, res, caller, onClose) {
    if ([...streams].filter((one) => one.caller === caller).length >= o.streamsPerCaller) refuse(429, 'busy');
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    const stream = {
      caller,
      get waiting() { return res.writableLength; },
      /** False when the stream is over, or too slow: it is then cut, and the session starts again. */
      send(event, data) {
        if (res.destroyed || res.writableEnded) return false;
        const text = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        const total = [...streams].reduce((sum, one) => sum + one.waiting, text.length);
        if (res.writableLength + text.length > o.bufferBytes || total > o.totalBufferBytes) { res.destroy(); return false; }
        res.write(text);
        return true;
      },
      end() { res.end(); },
    };
    streams.add(stream);
    // 'close' comes late, or never for a peer that vanished: what follows checks that it is still ours.
    res.on('close', () => { streams.delete(stream); onClose(stream); });
    return stream;
  }

  /** Gives `side` of a link its new stream: the newest one wins, the other is told so. */
  function attach(link, side, stream) {
    const old = link[side];
    link[side] = stream;
    link.idleSince = undefined;
    old?.send('replaced', {});
    old?.end();
  }
  function detach(link, side, stream) {
    if (link[side] !== stream) return;
    link[side] = undefined;
    if (side === 'computer') link.phone?.send('computer', { windowId: null });
    else link.computer?.send('phone', { present: false });
    if (!link.computer && !link.phone) link.idleSince = Date.now();
  }

  function forget(linkId, link) {
    if (links.get(linkId) === link) links.delete(linkId);
    endPairing(link);
    const { computer, phone } = link;
    link.computer = undefined;
    link.phone = undefined;
    computer?.end();
    phone?.end();
  }
  function endPairing(link) {
    if (!link.pairing) return;
    clearTimeout(link.pairing.timer);
    for (const stream of link.pairing.streams) stream.end();
    link.pairing = undefined;
  }

  // --- Who may do what ---

  /** The link and token of a request, both in headers: an address would end up in a proxy's log. */
  function credentials(req) {
    const linkId = req.headers['companion-link'];
    const token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1];
    return { linkId: ID.test(linkId ?? '') ? linkId : undefined, hash: token && hashOf(token) };
  }

  /** The link `side` may use, or a refusal, the same whether the link or the token is wrong. */
  function authorized(req, caller, side) {
    const { linkId, hash } = credentials(req);
    const link = links.get(linkId);
    if (!link || !hash || !sameHash(link[`${side}Hash`], hash)) {
      if (!callers.take(caller, 1, o.callerPerMinute)) refuse(429, 'busy');
      refuse(401, 'refused');
    }
    if (!linkRequests.take(linkId, 1, o.linkPerMinute)) refuse(429, 'busy');
    return { linkId, link };
  }

  /** An envelope of one of the `types`, for this link. Its content is not looked at. */
  async function envelopeOf(req, linkId, types, max = ENVELOPE_MAX) {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > max) refuse(413, 'size', { Connection: 'close' });
      parts.push(part);
    }
    if (!linkBytes.take(linkId, size, o.linkBytesPerMinute)) refuse(429, 'busy');
    let envelope;
    try { envelope = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { refuse(400, 'format'); }
    if (!envelope || typeof envelope !== 'object' || !types.includes(envelope.t) || typeof envelope.c !== 'string') refuse(400, 'format');
    if (envelope.v !== VERSION) refuse(400, 'version');
    if (envelope.t !== 'msg' && envelope.linkId !== linkId) refuse(400, 'format');
    return envelope;
  }

  // --- The routes: `METHOD /api/1/name` ---

  const routes = {
    /**
     * The computer listens, and says what the relay needs to know: the hash of the phone's token, its
     * window. An unknown link is created; with `Companion-Pair: 1`, a phone can then be linked to it.
     */
    'GET computer': (req, res, caller) => {
      const { linkId, hash } = credentials(req);
      const phoneHash = req.headers['companion-phone'];
      const windowId = req.headers['companion-window'];
      if (!linkId || !hash || !HASH.test(phoneHash ?? '') || !ID.test(windowId ?? '') || phoneHash === hash) refuse(400, 'format');
      let link = links.get(linkId);
      if (link) {
        authorized(req, caller, 'computer');
        if (link.phoneHash !== phoneHash) { link.phoneHash = phoneHash; link.phone?.end(); }
      } else {
        if (!callers.take(caller, 1, o.callerPerMinute) || !creations.take(caller, 1, o.createdPerMinute)) refuse(429, 'busy');
        if (links.size >= o.maxLinks || [...links.values()].filter((one) => one.caller === caller).length >= o.linksPerCaller) refuse(503, 'full');
        link = { computerHash: hash, phoneHash, caller };
      }
      const stream = openStream(req, res, caller, (closed) => detach(link, 'computer', closed));
      if (!links.has(linkId)) {
        links.set(linkId, link);
        if (req.headers['companion-pair'] === '1') {
          link.pairing = { answers: new Map(), received: 0, streams: new Set(), timer: setTimeout(() => endPairing(link), o.pairMs) };
          link.pairing.timer.unref();
        }
      }
      attach(link, 'computer', stream);
      link.windowId = windowId;
      stream.send('phone', { present: !!link.phone });
      link.phone?.send('computer', { windowId });
    },

    /** The computer sends to the phone, or answers the one that is being linked. */
    'POST computer': async (req, res, caller) => {
      const { linkId, link } = authorized(req, caller, 'computer');
      const envelope = await envelopeOf(req, linkId, ['pair', 'hs', 'msg']);
      if (envelope.t !== 'pair') return deliver(res, link.phone, envelope);
      if (!link.pairing) refuse(409, 'absent');
      if (![2, 4].includes(envelope.step) || JSON.stringify(envelope).length > PAIR_MAX) refuse(400, 'format');
      // Kept until the box closes: the phone may sleep while the person looks at the computer.
      link.pairing.answers.set(envelope.step, envelope);
      for (const stream of link.pairing.streams) stream.send('msg', envelope);
      return done(res);
    },

    /** The computer ends the link. Asked again, or after a restart, it succeeds all the same. */
    'DELETE computer': (req, res, caller) => {
      const { linkId } = credentials(req);
      if (links.has(linkId)) forget(linkId, authorized(req, caller, 'computer').link);
      else if (!callers.take(caller, 1, o.callerPerMinute)) refuse(429, 'busy');
      done(res);
    },

    'GET phone': (req, res, caller) => {
      const { link } = authorized(req, caller, 'phone');
      const stream = openStream(req, res, caller, (closed) => detach(link, 'phone', closed));
      attach(link, 'phone', stream);
      endPairing(link); // it has its token: linked
      stream.send('computer', { windowId: link.computer ? link.windowId : null });
      link.computer?.send('phone', { present: true });
    },

    'POST phone': async (req, res, caller) => {
      const { linkId, link } = authorized(req, caller, 'phone');
      return deliver(res, link.computer, await envelopeOf(req, linkId, ['hs', 'msg']));
    },

    /** A phone being linked has no token yet: the box of a link being created is open to who knows it. */
    'GET pair': (req, res, caller) => {
      const { pairing } = beingPaired(req, caller);
      if (pairing.streams.size >= PAIR_STREAMS) refuse(429, 'busy');
      const stream = openStream(req, res, caller, (closed) => pairing.streams.delete(closed));
      pairing.streams.add(stream);
      stream.send('ready', {});
      for (const envelope of pairing.answers.values()) stream.send('msg', envelope);
    },
    'POST pair': async (req, res, caller) => {
      const link = beingPaired(req, caller);
      if (link.pairing.received >= PAIR_MESSAGES) refuse(429, 'busy');
      link.pairing.received += 1;
      const envelope = await envelopeOf(req, req.headers['companion-link'], ['pair'], PAIR_MAX);
      if (![1, 3].includes(envelope.step)) refuse(400, 'format');
      return deliver(res, link.pairing && link.computer, envelope);
    },
  };

  function beingPaired(req, caller) {
    if (!callers.take(caller, 1, o.callerPerMinute)) refuse(429, 'busy');
    const link = links.get(credentials(req).linkId);
    if (!link?.pairing) refuse(401, 'refused');
    return link;
  }

  /** Nothing is kept for someone absent. Success only means « put on the way », never « received ». */
  function deliver(res, stream, envelope) {
    if (!stream?.send('msg', envelope)) refuse(409, 'absent');
    done(res);
  }
  const done = (res) => { res.writeHead(204); res.end(); };

  // --- The server ---

  function page(req, res, caller, path) {
    if (!callers.take(caller, 1, o.callerPerMinute)) refuse(429, 'busy');
    const file = o.files.get(path === '/' ? '/index.html' : path);
    if (!file) refuse(404, 'path');
    if (!['GET', 'HEAD'].includes(req.method)) refuse(405, 'method');
    const headers = { ...PAGE_HEADERS, ETag: file.etag, 'Cache-Control': 'no-cache' };
    if (req.headers['if-none-match'] === file.etag) { res.writeHead(304, headers); res.end(); return; }
    res.writeHead(200, { ...headers, 'Content-Type': file.type, 'Content-Length': file.body.length });
    res.end(req.method === 'HEAD' ? undefined : file.body);
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 10_000, maxHeaderSize: 8192 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const path = req.url.split('?')[0];
      if (path === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ companion: 'egm', protocol: VERSION }));
        return;
      }
      const caller = callerOf(req, o.trustProxy);
      const [, version, name] = /^\/api\/(\d+)\/(\w+)$/.exec(path) ?? [];
      if (!version) { page(req, res, caller, path); return; }
      if (Number(version) !== VERSION) refuse(404, 'version');
      const route = routes[`${req.method} ${name}`]; // the space: nothing of Object's own
      if (!route) refuse(404, 'path');
      await route(req, res, caller);
    } catch (error) {
      if (res.headersSent || res.destroyed) { res.destroy(); return; }
      const { status, code, more } = error instanceof Refusal ? error : { status: 500, code: 'error' };
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '30' } : {}), ...more });
      res.end(JSON.stringify({ error: code }));
    }
  });

  const timers = [
    // Keeps the streams open through proxies, and lets each side notice a dead one.
    setInterval(() => { for (const stream of streams) stream.send('beat', {}); }, o.beatMs),
    setInterval(() => { for (const count of [callers, creations, linkRequests, linkBytes]) count.clear(); }, MINUTE),
    setInterval(() => {
      for (const [linkId, link] of links) if (link.idleSince !== undefined && Date.now() - link.idleSince > o.idleMs) forget(linkId, link);
    }, Math.min(MINUTE, o.idleMs)),
  ];
  for (const timer of timers) timer.unref();
  server.on('close', () => { for (const timer of timers) clearInterval(timer); });
  /** Numbers only, for the tests. */
  server.counts = () => ({ links: links.size, streams: streams.size });
  return server;
}
