// The companion on the phone's side: links it with the QR code's address, keeps the channel open, opens
// sessions, and forgets the link when the computer says so. The rules are those of
// roadmap/pwa-compagnon-cles.md. No page here: app.js shows `state`, and gives the storage.
import './protocol.js';

const P = globalThis.EGMCompanionProtocol;

export const TIMING = {
  silence: 45_000, // without a beat (15 s), of the relay or of the computer
  stale: 20_000, // back on screen after this without news: everything is opened again
  request: 20_000,
  handshake: 10_000,
  ended: 10_000, // for the computer to confirm the end
  retry: [1000, 2000, 5000, 10_000, 30_000],
};

/** What went wrong while linking, as a word: see `pairing.error`. */
class PairingError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/**
 * `api`: address of the relay's API, with its last slash. `store`: { get(), set(link), delete(linkId),
 * note({ linkId, at }), noted() }, for the only link and the last time its computer was heard.
 * `hold(steal, onLost)`: whether this page is the one that may speak, as only one may.
 *
 * `state`: { ready, link: { project, rights } or undefined, connection, seen, pairing, notice }, given
 * to `onChange` each time. `connection`: 'connecting', 'open', 'absent' (no computer), 'silent' (it does
 * not answer), 'offline' (no server), 'refused' (link unknown to the server), 'elsewhere' (another
 * page) or 'version'. `pairing`: { step: 'joining' | 'code' | 'failed', code, error }. `notice`: why
 * there is no link any more.
 */
export function createPhone({ api, store, hold, onChange = () => {}, timing = TIMING }) {
  let state = { ready: false, link: undefined, connection: undefined, seen: undefined, pairing: undefined, notice: undefined };
  let link; // as stored: { linkId, computerKey, keys, token, project, rights }
  let live; // the connection in use
  let joining; // the pairing in progress

  const change = (patch) => { state = { ...state, ...patch }; onChange(state); };
  const shown = () => link && { project: link.project, rights: link.rights };
  const wait = (ms, signal) => new Promise((done) => {
    const timer = setTimeout(end, ms);
    function end() { clearTimeout(timer); signal?.removeEventListener('abort', end); done(); }
    if (signal?.aborted) end(); else signal?.addEventListener('abort', end);
  });
  const delay = (failures) => timing.retry[Math.min(failures, timing.retry.length - 1)] * (0.8 + Math.random() * 0.4);

  // --- The relay ---

  async function codeOf(res) {
    const body = await res.json().catch(() => undefined);
    return typeof body?.error === 'string' ? body.error : 'unreachable';
  }

  /** Reads a stream until it ends: { opened, code }, code being why. */
  async function listen(name, headers, signal, onEvent) {
    const attempt = new AbortController();
    const cut = () => attempt.abort();
    signal.addEventListener('abort', cut);
    let timer = setTimeout(cut, timing.request);
    let opened = false;
    try {
      const res = await fetch(api + name, { headers: { Accept: 'text/event-stream', ...headers }, cache: 'no-store', redirect: 'error', signal: attempt.signal });
      if (!res.ok) return { opened, code: await codeOf(res) };
      if (!/^text\/event-stream/.test(res.headers.get('content-type') ?? '')) return { opened, code: 'unreachable' };
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(cut, timing.silence);
        text += decoder.decode(value, { stream: true });
        for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
          const [, event, data] = /^event: (\w+)\ndata: (.+)$/.exec(text.slice(0, at)) ?? [];
          text = text.slice(at + 2);
          if (signal.aborted) return { opened };
          if (event === 'replaced') return { opened, code: 'replaced' };
          if (!event) continue;
          opened = true;
          if (event !== 'beat') onEvent(event, JSON.parse(data));
        }
      }
    } catch { /* cut, or never opened */ } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', cut);
      cut();
    }
    return { opened, code: 'unreachable' };
  }

  /** Posts one envelope, the same bytes each time. Throws the relay's word when it is not on its way. */
  async function post(name, headers, envelope, signal) {
    const body = JSON.stringify(envelope);
    for (let tried = 0; ; tried += 1) {
      let code = 'unreachable';
      try {
        const res = await fetch(api + name, {
          method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers }, cache: 'no-store', redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(timing.request)]),
        });
        if (res.ok) return;
        code = await codeOf(res);
      } catch { /* unreachable */ }
      if (signal.aborted || tried === 2 || !['busy', 'full', 'error', 'unreachable'].includes(code)) throw new PairingError(code);
      await wait(delay(tried), signal);
    }
  }

  // --- The connection of the link ---

  const identity = () => ({ 'Companion-Link': link.linkId, Authorization: `Bearer ${link.token}` });

  function disconnect() {
    const mine = live;
    live = undefined;
    if (!mine) return;
    closeSession(mine);
    mine.stop.abort();
  }

  function connect() {
    disconnect();
    if (!link) return;
    const mine = { stop: new AbortController(), headers: identity(), reading: Promise.resolve(), session: undefined, opening: undefined, failures: 0 };
    live = mine;
    change({ connection: 'connecting' });
    (async () => {
      for (let failures = 0; live === mine;) {
        const { opened, code } = await listen('phone', mine.headers, mine.stop.signal, (event, data) => {
          if (live !== mine) return;
          if (event === 'computer') {
            if (data.windowId) open(mine, data.windowId);
            else { closeSession(mine); change({ connection: 'absent' }); }
          }
          if (event === 'msg') mine.reading = mine.reading.then(() => receive(mine, data)).catch(() => {});
        });
        if (live !== mine) return;
        closeSession(mine);
        if (code === 'replaced') { live = undefined; change({ connection: 'elsewhere' }); return; }
        // Refused is not ended: a server that restarted no longer knows the link either.
        change({ connection: ['refused', 'version'].includes(code) ? code : 'offline' });
        failures = opened ? 0 : failures + 1;
        await wait(delay(failures), mine.stop.signal);
      }
    })();
  }

  function closeSession(mine) {
    clearTimeout(mine.opening?.timer);
    mine.opening = undefined;
    const session = mine.session;
    mine.session = undefined;
    if (!session) return;
    clearInterval(session.timer);
    session.channel.close();
    remember(session.heard);
  }

  /** When the computer was last heard, for « offline since ». */
  function remember(seen) {
    if (!link) return;
    // Apart from the link: another page may have linked again meanwhile, and must not lose it.
    store.note({ linkId: link.linkId, at: seen }).catch(() => {});
    change({ seen });
  }

  /** Opens a session with this window of VS Code, again and again until it answers. */
  async function open(mine, windowId) {
    closeSession(mine);
    const opening = { windowId };
    mine.opening = opening;
    if (state.connection !== 'silent') change({ connection: 'connecting' });
    opening.timer = setTimeout(() => {
      if (mine.opening !== opening) return;
      change({ connection: 'silent' });
      again(mine, windowId);
    }, timing.handshake);
    try {
      const handshake = await P.phoneSession({ keys: link.keys, computerKey: P.decode(link.computerKey, 32), windowId });
      const first = await handshake.begin();
      if (mine.opening !== opening) return;
      opening.handshake = handshake;
      await post('phone', mine.headers, first, mine.stop.signal);
    } catch (error) {
      if (live !== mine || mine.opening !== opening) return;
      // Absent: the relay will say when a window is back.
      if (error.code === 'absent') { closeSession(mine); change({ connection: 'absent' }); }
    }
  }
  async function again(mine, windowId) {
    closeSession(mine);
    const opening = {};
    mine.opening = opening;
    await wait(delay(mine.failures), mine.stop.signal);
    mine.failures += 1;
    if (live === mine && mine.opening === opening) open(mine, windowId);
  }

  async function receive(mine, envelope) {
    if (live !== mine) return;
    const { opening, session } = mine;
    if (envelope.t === 'hs' && envelope.s === opening?.handshake?.sessionId) {
      const channel = await opening.handshake.finish(envelope);
      if (mine.opening !== opening) return;
      clearTimeout(opening.timer);
      mine.opening = undefined;
      const next = { id: envelope.s, windowId: opening.windowId, channel, heard: Date.now(), sending: Promise.resolve() };
      mine.session = next;
      next.timer = setInterval(() => {
        if (Date.now() - next.heard > timing.silence) { change({ connection: 'silent' }); again(mine, next.windowId); }
      }, timing.silence / 3);
      send(mine, next, { type: 'hello' });
      return;
    }
    if (envelope.t !== 'msg' || !session || envelope.s !== session.id) return;
    let content;
    try { content = await session.channel.open(envelope); } catch {
      if (mine.session === session) again(mine, session.windowId);
      return;
    }
    if (mine.session !== session) return;
    session.heard = Date.now();
    if (content?.type === 'state') {
      mine.failures = 0;
      link = { ...link, project: String(content.project), rights: content.rights };
      change({ link: shown(), connection: 'open' });
      remember(session.heard);
    }
    if (content?.type === 'beat') { change({ seen: session.heard }); send(mine, session, { type: 'beat', got: session.channel.received }); }
    if (content?.type === 'ended') await forget('ended');
  }

  /** Contents leave in the order of the calls. One that does not leave ends the session. */
  function send(mine, session, content) {
    session.sending = session.sending.then(async () => {
      for (const envelope of await session.channel.seal(content)) await post('phone', mine.headers, envelope, mine.stop.signal);
    }).catch(() => { if (live === mine && mine.session === session) again(mine, session.windowId); });
    return session.sending;
  }

  /** Erases the link, and nothing of another one linked meanwhile. */
  async function forget(notice) {
    disconnect();
    const { linkId } = link;
    link = undefined;
    await store.delete(linkId);
    if (!link) change({ link: undefined, connection: undefined, seen: undefined, notice });
    endWaiting?.();
  }
  let endWaiting;

  // --- Linking ---

  /** The address of a QR code, checked: { publicKey, secret }. Throws 'format', 'version' or 'server'. */
  function readAddress(text) {
    const address = P.readLinkAddress(text);
    let given;
    try { given = new URL(String(text).trim()); } catch { throw new PairingError('format'); }
    // Never sent elsewhere: a link of another server is opened there.
    if (new URL('api/1/', given.href.split('#')[0]).href !== api) throw new PairingError('server');
    return address;
  }

  /** Links this phone. The link in place works until the computer has confirmed. */
  async function pair(text, name) {
    cancel();
    const mine = { stop: new AbortController() };
    joining = mine;
    change({ pairing: { step: 'joining' }, notice: undefined });
    try {
      const { publicKey, secret } = readAddress(text);
      const keys = await P.createKeys();
      const phone = await P.phonePairing({ publicKey, secret, name, keys });
      const accepted = await exchange(mine, phone);
      if (joining !== mine) return;
      const next = { linkId: phone.linkId, computerKey: P.encode(publicKey), keys, token: accepted.token, project: accepted.project, rights: accepted.rights };
      await store.set(next); // one write: the previous link is gone, or this one was never there
      disconnect();
      link = next;
      joining = undefined;
      change({ link: shown(), pairing: undefined, seen: undefined });
      await hold(true, lost);
      connect();
    } catch (error) {
      if (joining !== mine) return;
      joining = undefined;
      mine.stop.abort();
      change({ pairing: { step: 'failed', error: error?.name === 'NotSupportedError' ? 'unsupported' : error?.code ?? 'error' } });
    }
  }

  /** Messages 1 to 4, through the relay's box, reopened when the phone slept meanwhile. */
  function exchange(mine, phone) {
    const guest = { 'Companion-Link': phone.linkId };
    const { signal } = mine.stop;
    const until = Date.now() + P.LINK_MS;
    return new Promise((resolve, reject) => {
      let first;
      let step = 'first';
      let reading = Promise.resolve();
      const stop = (settle, value) => { settle(value); mine.stop.abort(); };
      async function heard(event, envelope) {
        if (signal.aborted) return;
        if (event === 'ready' && step === 'first') {
          first ??= await phone.begin();
          await post('pair', guest, first, signal);
          return;
        }
        if (event !== 'msg') return;
        if (envelope.step === 2 && step === 'first') {
          step = 'second';
          let answer;
          // Another phone was faster, or the code is not the computer's.
          try { answer = await phone.answer(envelope); } catch { throw new PairingError('used'); }
          await post('pair', guest, answer.envelope, signal);
          if (joining === mine) change({ pairing: { step: 'code', code: answer.code } });
          step = 'third';
        } else if (envelope.step === 4 && step === 'third') {
          step = 'fourth';
          stop(resolve, await phone.finish(envelope));
        }
      }
      (async () => {
        for (let failures = 0; !signal.aborted; failures += 1) {
          const { opened, code } = await listen('pair', guest, signal, (event, data) => { reading = reading.then(() => heard(event, data)).catch((error) => stop(reject, error)); });
          await reading;
          if (signal.aborted) return;
          // The box is closed: too late, refused on the computer, or never there.
          if (code === 'refused') { stop(reject, new PairingError(step === 'third' ? 'declined' : 'expired')); return; }
          if (Date.now() > until || (failures >= 4 && step === 'first')) { stop(reject, new PairingError(step === 'first' ? 'unreachable' : 'expired')); return; }
          if (opened) failures = 0;
          await wait(delay(failures), signal);
        }
      })();
    });
  }

  function cancel() {
    const mine = joining;
    joining = undefined;
    mine?.stop.abort();
    if (state.pairing) change({ pairing: undefined });
  }

  /** Another page took over. */
  function lost() {
    disconnect();
    change({ connection: link && 'elsewhere' });
  }

  return {
    get state() { return state; },
    readAddress,
    pair,
    cancel,

    /** Reads the link kept, and connects unless another page does. */
    async start() {
      link = await store.get();
      const mine = link && await hold(false, lost);
      const noted = await store.noted();
      change({ ready: true, link: shown(), seen: noted?.linkId === link?.linkId ? noted?.at : undefined, connection: link && !mine ? 'elsewhere' : undefined });
      if (mine) connect();
    },

    /** « Use here »: the other page steps back. It may have changed the link. */
    async useHere() {
      await hold(true, lost);
      link = await store.get();
      change({ link: shown(), connection: undefined });
      connect();
    },

    /** Back on screen, or online: Android freezes a page, whose streams are then dead without saying so. */
    wake() {
      if (live && !(live.session && Date.now() - live.session.heard < timing.stale)) connect();
    },

    /**
     * Ends the link. True when the computer confirmed; otherwise this phone forgets it, and the computer
     * keeps a link that no phone can use.
     */
    async end() {
      const mine = live;
      if (mine?.session && state.connection === 'open') {
        const confirmed = new Promise((done) => { endWaiting = () => done(true); });
        send(mine, mine.session, { type: 'end' });
        const yes = await Promise.race([confirmed, wait(timing.ended).then(() => false)]);
        endWaiting = undefined;
        if (yes) { change({ notice: 'endedHere' }); return true; }
      }
      if (link) await forget('forgotten');
      return false;
    },

    /** The page closes. */
    stop() { cancel(); disconnect(); },
  };
}
