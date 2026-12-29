'use strict';
// The computer's end of the companion's relay (contract: companion/README.md): one stream read with
// fetch, reopened as long as it is wanted, and envelopes posted one after the other. Nothing here knows
// what an envelope says, and nothing is ever logged.

const TIMING = {
  silence: 40_000, // without a beat (15 s), the stream is dead
  request: 20_000,
  retry: [1000, 2000, 5000, 10_000, 30_000],
};

/**
 * The address of a server as the companion uses it, or undefined: https, or http for this computer
 * only, without credentials nor parameters.
 */
function relayAddress(text) {
  let url;
  try { url = new URL(String(text ?? '').trim()); } catch { return undefined; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return undefined;
  if (url.username || url.password || url.search || url.hash) return undefined;
  return url.href.replace(/\/+$/, '');
}

/** What the relay answered: 'absent', 'refused', 'busy', 'full'…, or 'unreachable'. */
class RelayError extends Error {
  constructor(code) { super(`companion relay: ${code}`); this.code = code; }
}

function createRelay({ serverUrl, linkId, token, timing = TIMING }) {
  const url = `${serverUrl}/api/1/computer`;
  const identity = { 'Companion-Link': linkId, Authorization: `Bearer ${token}` };
  let queue = Promise.resolve();
  const wait = (ms, signal) => new Promise((done) => {
    const timer = setTimeout(end, ms);
    function end() { clearTimeout(timer); signal?.removeEventListener('abort', end); done(); }
    if (signal?.aborted) end(); else signal?.addEventListener('abort', end);
  });

  // Redirections are refused: the token is for this server alone.
  const ask = (options) => fetch(url, { cache: 'no-store', redirect: 'error', ...options, headers: { ...identity, ...options.headers } });
  async function refusal(res) {
    const body = await res.json().catch(() => undefined);
    return new RelayError(typeof body?.error === 'string' ? body.error : 'unreachable');
  }

  /** The same bytes each time: the other side drops what it already received. */
  async function post(body) {
    for (let tried = 0; ; tried += 1) {
      let error;
      try {
        const res = await ask({ method: 'POST', body, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(timing.request) });
        if (res.ok) { await res.body?.cancel(); return; }
        error = await refusal(res);
      } catch { error = new RelayError('unreachable'); }
      if (tried === 2 || !['busy', 'full', 'error', 'unreachable'].includes(error.code)) throw error;
      await wait(timing.retry[tried]);
    }
  }

  return {
    /** Sends one envelope, after those before it. Success only says that it is on its way. */
    send(envelope) {
      const sent = queue.then(() => post(JSON.stringify(envelope)));
      queue = sent.catch(() => {});
      return sent;
    },

    /** Has the relay forget the link. True when it did, or never knew it. */
    async end() {
      try {
        const res = await ask({ method: 'DELETE', signal: AbortSignal.timeout(timing.request) });
        await res.body?.cancel();
        return res.ok;
      } catch { return false; }
    },

    /**
     * Keeps a stream open until `close()`, or until a newer one takes its place. `onEvent(event, data)`;
     * `onState(true)` when it is open, `onState(false, code)` each time it is not.
     */
    listen({ phoneHash, windowId, pair = false, onEvent, onState }) {
      const stop = new AbortController();
      const headers = { Accept: 'text/event-stream', 'Companion-Phone': phoneHash, 'Companion-Window': windowId, ...(pair ? { 'Companion-Pair': '1' } : {}) };

      async function once() {
        const attempt = new AbortController();
        const cut = () => attempt.abort();
        stop.signal.addEventListener('abort', cut);
        let timer = setTimeout(cut, timing.request);
        let opened = false;
        try {
          const res = await ask({ headers, signal: attempt.signal });
          if (!res.ok) return { opened, code: (await refusal(res)).code };
          if (!/^text\/event-stream/.test(res.headers.get('content-type') ?? '')) { cut(); return { opened, code: 'unreachable' }; }
          const decoder = new TextDecoder();
          let text = '';
          for await (const part of res.body) {
            clearTimeout(timer);
            timer = setTimeout(cut, timing.silence);
            text += decoder.decode(part, { stream: true });
            for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
              const [, event, data] = /^event: (\w+)\ndata: (.+)$/.exec(text.slice(0, at)) ?? [];
              text = text.slice(at + 2);
              if (stop.signal.aborted) return { opened };
              if (!event) continue;
              if (event === 'replaced') return { opened, code: 'replaced' };
              if (!opened) { opened = true; onState(true); }
              if (event !== 'beat') onEvent(event, JSON.parse(data));
            }
          }
        } catch { /* cut, or never opened */ } finally {
          clearTimeout(timer);
          stop.signal.removeEventListener('abort', cut);
          cut();
        }
        return { opened, code: 'unreachable' };
      }

      (async () => {
        for (let failures = 0; !stop.signal.aborted;) {
          const { opened, code } = await once();
          if (stop.signal.aborted) return;
          onState(false, code);
          if (code === 'replaced') return;
          failures = opened ? 0 : failures + 1;
          const delay = timing.retry[Math.min(failures, timing.retry.length - 1)];
          await wait(delay * (0.8 + Math.random() * 0.4), stop.signal);
        }
      })();
      return { close: () => stop.abort() };
    },
  };
}

module.exports = { createRelay, relayAddress, RelayError };
