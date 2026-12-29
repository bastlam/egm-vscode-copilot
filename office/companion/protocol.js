'use strict';
// The companion's key protocol, version 1 (roadmap/pwa-compagnon-cles.md): links a phone to a project
// (Noise IKpsk1, the secret of the QR code), then opens sessions between the two (Noise KK).
// On WebCrypto alone, so the same file runs in the extension and on the phone, where it is copied.
// Neither network, nor storage, nor VS Code here: envelopes come in, envelopes go out.
// Noise: https://noiseprotocol.org/noise.html, revision 34.

(function (root, make) {
  const api = make();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGMCompanionProtocol = api;
})(globalThis, () => {
  const VERSION = 1;
  const KEY = 32; // bytes of a key, a secret, a hash
  const ID = 16; // bytes of an identifier
  const TAG = 16; // bytes AES-GCM adds
  const NOISE_MAX = 65535; // bytes of a Noise message
  const CHUNK = NOISE_MAX - TAG - 1; // the first byte of the clear text says whether a piece follows
  const TO_PHONE_MAX = 2 * 1024 * 1024;
  const TO_COMPUTER_MAX = 64 * 1024;
  const NAME_MAX = 60; // characters of the phone's name
  const LINK_MS = 5 * 60_000; // life of a QR code
  const VALID_MS = 2 * 60_000; // life of a command, from the person's gesture
  const RESULTS_MS = 10 * 60_000; // how long the result of a command is remembered

  const { subtle } = globalThis.crypto;
  const NONE = new Uint8Array(0);

  /**
   * What went wrong, as a word: 'version', 'format', 'refused' (cannot be deciphered, or not for this
   * link), 'gap' (a message is missing), 'size', 'expired', 'used' or 'closed'. Never sent to the relay.
   */
  class ProtocolError extends Error {
    constructor(code) { super(`companion: ${code}`); this.name = 'ProtocolError'; this.code = code; }
  }
  const fail = (code) => { throw new ProtocolError(code); };

  // --- Bytes ---

  const utf8 = (text) => new TextEncoder().encode(text);
  const random = (length) => globalThis.crypto.getRandomValues(new Uint8Array(length));

  function concat(...parts) {
    const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) { all.set(part, at); at += part.length; }
    return all;
  }

  /** base64url, without padding. */
  function encode(bytes) {
    let text = '';
    for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }

  /** The bytes of a base64url text, of exactly `length` bytes when given. */
  function decode(text, length) {
    if (typeof text !== 'string' || !/^[\w-]*$/.test(text)) fail('format');
    let bytes;
    try {
      bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    } catch { fail('format'); }
    // One writing for each value: an identifier is also compared as text.
    if ((length !== undefined && bytes.length !== length) || encode(bytes) !== text) fail('format');
    return bytes;
  }

  function same(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
    return diff === 0;
  }

  // --- Primitives ---

  const sha256 = async (bytes) => new Uint8Array(await subtle.digest('SHA-256', bytes));

  async function hmac(key, bytes) {
    const k = await subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await subtle.sign('HMAC', k, bytes));
  }

  /** Noise's HKDF: `count` outputs of 32 bytes. */
  async function hkdf(chainingKey, input, count) {
    const temp = await hmac(chainingKey, input);
    const outputs = [];
    let last = NONE;
    for (let i = 1; i <= count; i += 1) {
      last = await hmac(temp, concat(last, Uint8Array.of(i)));
      outputs.push(last);
    }
    return outputs;
  }

  const cipherKey = (bytes) => subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

  /** Noise's nonce for AES-GCM: 32 zero bits, then the number on 64 bits, big-endian. */
  function gcm(number, additionalData) {
    const iv = new Uint8Array(12);
    new DataView(iv.buffer).setBigUint64(4, BigInt(number));
    return { name: 'AES-GCM', iv, additionalData };
  }
  const encrypt = async (key, number, ad, clear) => new Uint8Array(await subtle.encrypt(gcm(number, ad), key, clear));
  async function decrypt(key, number, ad, sealed) {
    try {
      return new Uint8Array(await subtle.decrypt(gcm(number, ad), key, sealed));
    } catch { return fail('refused'); }
  }

  /**
   * A key pair { privateKey, publicKey: bytes }. The phone's is never extractable; the computer's is
   * once, to be put in VS Code's secret storage (exportKeys).
   */
  async function createKeys({ extractable = false } = {}) {
    const pair = await subtle.generateKey({ name: 'X25519' }, extractable, ['deriveBits']);
    return { privateKey: pair.privateKey, publicKey: new Uint8Array(await subtle.exportKey('raw', pair.publicKey)) };
  }
  const exportKeys = async (keys) => ({
    privateKey: encode(new Uint8Array(await subtle.exportKey('pkcs8', keys.privateKey))), publicKey: encode(keys.publicKey),
  });
  async function importKeys(stored) {
    const publicKey = decode(stored?.publicKey, KEY);
    try {
      return { privateKey: await subtle.importKey('pkcs8', decode(stored.privateKey), { name: 'X25519' }, false, ['deriveBits']), publicKey };
    } catch { return fail('format'); }
  }

  async function dh(keys, publicKey) {
    try {
      const theirs = await subtle.importKey('raw', publicKey, { name: 'X25519' }, false, []);
      return new Uint8Array(await subtle.deriveBits({ name: 'X25519', public: theirs }, keys.privateKey, 256));
    } catch { return fail('refused'); } // among others, a null public key
  }

  // --- Noise handshakes ---

  const PATTERNS = {
    KK: { known: ['initiator', 'responder'], messages: [['e', 'es', 'ss'], ['e', 'ee', 'se']] },
    IKpsk1: { known: ['responder'], messages: [['e', 'es', 's', 'ss', 'psk'], ['e', 'ee', 'se']] },
  };

  /**
   * One handshake: `write(payload)` and `read(message)` in turn, then `split()`. `keys` are ours,
   * `remote` the other side's public key when it is known. `ephemeral` is for the published vectors only.
   */
  async function handshake({ pattern, initiator, prologue, keys, remote, psk, ephemeral }) {
    const { known, messages } = PATTERNS[pattern];
    const name = utf8(`Noise_${pattern}_25519_AESGCM_SHA256`);
    let hash = name.length <= KEY ? concat(name, new Uint8Array(KEY - name.length)) : await sha256(name);
    let chaining = hash;
    let key;
    let number = 0;
    let remoteEphemeral;
    let step = 0;
    let broken = false;

    const mixHash = async (bytes) => { hash = await sha256(concat(hash, bytes)); };
    const useKey = async (bytes) => { key = await cipherKey(bytes); number = 0; };
    const mixKey = async (bytes) => {
      const [next, temp] = await hkdf(chaining, bytes, 2);
      chaining = next;
      await useKey(temp);
    };
    const mixPsk = async () => {
      const [next, forHash, temp] = await hkdf(chaining, psk, 3);
      chaining = next;
      await mixHash(forHash);
      await useKey(temp);
    };
    // With a psk, the ephemeral keys go through mixKey too: easy to forget, and then it is no longer Noise.
    const mixEphemeral = async (bytes) => { await mixHash(bytes); if (psk) await mixKey(bytes); };
    const seal = async (clear) => {
      const sealed = key ? await encrypt(key, number, hash, clear) : clear;
      number += 1;
      await mixHash(sealed);
      return sealed;
    };
    const open = async (sealed) => {
      const clear = key ? await decrypt(key, number, hash, sealed) : sealed;
      number += 1;
      await mixHash(sealed);
      return clear;
    };
    const mixDh = async (token) => {
      const [mine, theirs] = {
        ee: () => [ephemeral, remoteEphemeral],
        ss: () => [keys, remote],
        es: () => (initiator ? [ephemeral, remote] : [keys, remoteEphemeral]),
        se: () => (initiator ? [keys, remoteEphemeral] : [ephemeral, remote]),
      }[token]();
      await mixKey(await dh(mine, theirs));
    };
    /** A handshake that failed, or was used out of turn, is over. */
    const turn = async (writing, work) => {
      if (broken || step >= messages.length || (step % 2 === 0) !== (writing === initiator)) { broken = true; fail('closed'); }
      const tokens = messages[step];
      step += 1;
      broken = true;
      const result = await work(tokens);
      broken = false;
      return result;
    };

    await mixHash(prologue);
    for (const side of known) await mixHash((side === 'initiator') === initiator ? keys.publicKey : remote);

    return {
      get remote() { return remote; },
      write: (payload) => turn(true, async (tokens) => {
        const parts = [];
        for (const token of tokens) {
          if (token === 'e') {
            ephemeral ??= await createKeys();
            parts.push(ephemeral.publicKey);
            await mixEphemeral(ephemeral.publicKey);
          } else if (token === 's') parts.push(await seal(keys.publicKey));
          else if (token === 'psk') await mixPsk();
          else await mixDh(token);
        }
        parts.push(await seal(payload));
        return concat(...parts);
      }),
      read: (message) => turn(false, async (tokens) => {
        let at = 0;
        const take = (length) => {
          if (message.length < at + length) fail('format');
          at += length;
          return message.slice(at - length, at);
        };
        for (const token of tokens) {
          if (token === 'e') {
            remoteEphemeral = take(KEY);
            await mixEphemeral(remoteEphemeral);
          } else if (token === 's') remote = await open(take(KEY + TAG));
          else if (token === 'psk') await mixPsk();
          else await mixDh(token);
        }
        return open(message.slice(at));
      }),
      /** The keys of what follows, { hash, send, receive }: once, after the last message. */
      async split() {
        if (broken || step !== messages.length) fail('closed');
        broken = true;
        const [first, second] = await hkdf(chaining, NONE, 2);
        const [ours, theirs] = initiator ? [first, second] : [second, first];
        const result = { hash, send: await cipherKey(ours), receive: await cipherKey(theirs) };
        ephemeral = undefined;
        chaining = undefined;
        return result;
      },
    };
  }

  // --- Contents and envelopes ---

  const pack = (content) => utf8(JSON.stringify(content));
  function unpack(bytes) {
    let content;
    try {
      content = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch { fail('format'); }
    if (!content || typeof content !== 'object' || Array.isArray(content)) fail('format');
    return content;
  }

  /** The bytes of an envelope of type `t`, whose clear fields must be `expected`. */
  function envelope(value, t, expected) {
    if (!value || typeof value !== 'object') fail('format');
    if (value.v !== VERSION) fail('version');
    if (value.t !== t) fail('format');
    for (const [name, wanted] of Object.entries(expected)) if (value[name] !== wanted) fail('refused');
    return decode(value.c);
  }

  /**
   * What follows a handshake: `seal(content)` gives the envelopes to send, in order; `open(envelope)`
   * gives a content, or undefined for a piece or a message already received. Any other error closes it:
   * a new session is then needed. `make` and `check` turn { n, c } into an envelope and back.
   */
  function channel({ send, receive, sendMax, receiveMax, onOpen, make, check }) {
    let sent = 0;
    let expected = 0;
    let closed = false;
    let pieces = [];
    let size = 0;
    let reading = Promise.resolve();
    const close = () => { closed = true; pieces = []; send = undefined; receive = undefined; };

    async function read(value) {
      if (closed) fail('closed');
      const { n, bytes } = check(value, expected);
      if (!Number.isSafeInteger(n) || n < 0) fail('format');
      if (n < expected) return undefined; // sent again by the network
      if (n > expected) fail('gap');
      if (bytes.length > NOISE_MAX) fail('size');
      const clear = await decrypt(receive, n, NONE, bytes);
      if (closed) fail('closed');
      expected += 1;
      if (clear.length === 0 || clear[0] > 1) fail('format');
      size += clear.length - 1;
      if (size > receiveMax) fail('size');
      pieces.push(clear.subarray(1));
      onOpen?.();
      if (clear[0] === 1) return undefined;
      const whole = concat(...pieces);
      pieces = [];
      size = 0;
      return unpack(whole);
    }

    return {
      get closed() { return closed; },
      /** How many messages were sent, and received: what a beat tells the other side. */
      get sent() { return sent; },
      get received() { return expected; },
      close,
      async seal(content) {
        if (closed) fail('closed');
        const bytes = pack(content);
        if (bytes.length > sendMax) fail('size'); // nothing was sent: the session goes on
        const key = send;
        const count = Math.max(1, Math.ceil(bytes.length / CHUNK));
        // Numbers are taken before anything is awaited: two calls at once never share one.
        const first = sent;
        sent += count;
        return Promise.all(Array.from({ length: count }, async (_, i) => {
          const piece = bytes.subarray(i * CHUNK, (i + 1) * CHUNK);
          const sealed = await encrypt(key, first + i, NONE, concat(Uint8Array.of(i < count - 1 ? 1 : 0), piece));
          return make({ n: first + i, c: encode(sealed) });
        }));
      },
      /** One at a time, in the order of the calls. */
      open(value) {
        const result = reading.then(() => read(value)).catch((error) => { close(); throw error; });
        reading = result.catch(() => {});
        return result;
      },
    };
  }

  // --- The link: QR code and pairing ---

  /** The link's identifier, from the computer's public key. */
  const linkIdOf = async (publicKey) => encode((await sha256(concat(utf8('egm-companion/1 id'), publicKey))).slice(0, ID));

  /** The address of the QR code. What follows # never reaches the server. */
  function linkAddress(server, publicKey, secret) {
    return `${server.replace(/\/+$/, '')}/#p=${VERSION}.${encode(publicKey)}.${encode(secret)}`;
  }
  /** { publicKey, secret } of such an address, or of its part after #. */
  function readLinkAddress(text) {
    const found = /#p=(\d+)\.([\w-]+)\.([\w-]+)$/.exec(String(text).trim());
    if (!found) fail('format');
    if (Number(found[1]) !== VERSION) fail('version');
    return { publicKey: decode(found[2], KEY), secret: decode(found[3], KEY) };
  }

  const pairPrologue = (linkId) => concat(utf8('egm-companion/1 pair'), decode(linkId, ID));

  /** The six digits both screens show. */
  async function pairingCode(hash, nonce) {
    const mac = await hmac(hash, concat(utf8('egm-companion/1 code'), nonce));
    return String(new DataView(mac.buffer, mac.byteOffset).getBigUint64(0) % 1_000_000n).padStart(6, '0');
  }

  /** Messages 3 and 4 of a pairing: their step stands for their number, each side sending only one. */
  const pairChannel = (keys, linkId, steps) => channel({
    ...keys, sendMax: CHUNK, receiveMax: CHUNK,
    make: ({ c }) => ({ t: 'pair', v: VERSION, linkId, step: steps.send, c }),
    check: (value) => ({ n: 0, bytes: envelope(value, 'pair', { linkId, step: steps.receive }) }),
  });

  /**
   * The phone's side: `begin()` gives message 1, `answer(message2)` gives { envelope, code } (message 3
   * and the digits to show), `finish(message4)` gives what the computer says of the link.
   */
  async function phonePairing({ publicKey, secret, name, keys }) {
    const linkId = await linkIdOf(publicKey);
    const nonce = random(KEY);
    const noise = await handshake({ pattern: 'IKpsk1', initiator: true, prologue: pairPrologue(linkId), keys, remote: publicKey, psk: secret });
    let secure;
    return {
      linkId,
      async begin() {
        // Only the nonce's hash: nobody can look for a key that would give the same digits.
        const hello = { name: String(name).slice(0, NAME_MAX), commit: encode(await sha256(nonce)) };
        return { t: 'pair', v: VERSION, linkId, step: 1, c: encode(await noise.write(pack(hello))) };
      },
      async answer(value) {
        const payload = await noise.read(envelope(value, 'pair', { linkId, step: 2 }));
        if (payload.length) fail('format');
        const { hash, ...ends } = await noise.split();
        secure = pairChannel(ends, linkId, { send: 3, receive: 4 });
        const [third] = await secure.seal({ nonce: encode(nonce) });
        return { envelope: third, code: await pairingCode(hash, nonce) };
      },
      async finish(value) {
        if (!secure) fail('closed');
        const link = await secure.open(value);
        secure.close();
        return link;
      },
    };
  }

  /**
   * The computer's side, for one QR code: `answer(message1)` gives message 2, `reveal(message3)` gives
   * { name, code, phoneKey } to show and confirm, `accept(link)` gives message 4. Until a message 1 is
   * right, wrong ones are refused without consequence: only the QR code gives the secret.
   */
  async function computerPairing({ keys, secret, clock = systemClock }) {
    const linkId = await linkIdOf(keys.publicKey);
    const prologue = pairPrologue(linkId);
    const shown = clock();
    let state = 'waiting';
    let noise;
    let phone;
    let secure;
    const alive = (wanted) => {
      if (state !== wanted) fail(state === 'over' ? 'closed' : 'used');
      if (elapsed(shown, clock()) > LINK_MS) { over(); fail('expired'); }
    };
    function over() { state = 'over'; secret = undefined; noise = undefined; secure?.close(); }
    return {
      linkId,
      cancel: over,
      async answer(value) {
        alive('waiting');
        const attempt = await handshake({ pattern: 'IKpsk1', initiator: false, prologue, keys, psk: secret });
        const hello = unpack(await attempt.read(envelope(value, 'pair', { linkId, step: 1 })));
        if (typeof hello.name !== 'string') fail('format');
        const commit = decode(hello.commit, KEY);
        alive('waiting'); // two phones at once: the first one wins
        state = 'answered';
        secret = undefined;
        noise = attempt;
        phone = { name: hello.name.slice(0, NAME_MAX), commit };
        return { t: 'pair', v: VERSION, linkId, step: 2, c: encode(await noise.write(NONE)) };
      },
      async reveal(value) {
        alive('answered');
        state = 'revealing';
        try {
          const { hash, ...ends } = await noise.split();
          secure = pairChannel(ends, linkId, { send: 4, receive: 3 });
          const { nonce } = await secure.open(value);
          const bytes = decode(nonce, KEY);
          if (!same(await sha256(bytes), phone.commit)) fail('refused');
          const code = await pairingCode(hash, bytes);
          alive('revealing');
          state = 'revealed';
          return { name: phone.name, phoneKey: noise.remote, code };
        } catch (error) { over(); throw error; }
      },
      async accept(link) {
        alive('revealed');
        state = 'accepting';
        const [fourth] = await secure.seal(link);
        over();
        return fourth;
      },
    };
  }

  // --- Sessions ---

  const sessionPrologue = ({ linkId, windowId, sessionId }) =>
    concat(utf8('egm-companion/1 session'), decode(linkId, ID), decode(windowId, ID), decode(sessionId, ID));

  function sessionChannel(ends, sessionId, computer, onOpen) {
    return channel({
      ...ends, onOpen,
      sendMax: computer ? TO_PHONE_MAX : TO_COMPUTER_MAX,
      receiveMax: computer ? TO_COMPUTER_MAX : TO_PHONE_MAX,
      make: ({ n, c }) => ({ t: 'msg', v: VERSION, s: sessionId, n, c }),
      check: (value) => ({ bytes: envelope(value, 'msg', { s: sessionId }), n: value.n }),
    });
  }

  /** The phone opens a session: `begin()` gives message 1, `finish(message2)` the channel. */
  async function phoneSession({ keys, computerKey, windowId }) {
    const linkId = await linkIdOf(computerKey);
    const sessionId = encode(random(ID));
    const clear = { linkId, windowId, s: sessionId };
    const noise = await handshake({ pattern: 'KK', initiator: true, prologue: sessionPrologue({ linkId, windowId, sessionId }), keys, remote: computerKey });
    return {
      sessionId,
      begin: async () => ({ t: 'hs', v: VERSION, ...clear, step: 1, c: encode(await noise.write(NONE)) }),
      async finish(value) {
        if ((await noise.read(envelope(value, 'hs', { ...clear, step: 2 }))).length) fail('format');
        const { hash, ...ends } = await noise.split();
        return sessionChannel(ends, sessionId, false);
      },
    };
  }

  /**
   * The computer answers message 1: { sessionId, envelope, channel, confirmed }. Message 1 may be an old
   * one sent again: the session counts, and may replace another, only once `confirmed`, when a first
   * message of the phone was read.
   */
  async function computerSession({ keys, phoneKey, windowId }, value) {
    const linkId = await linkIdOf(keys.publicKey);
    const message = envelope(value, 'hs', { linkId, windowId, step: 1 });
    const sessionId = value.s;
    const noise = await handshake({ pattern: 'KK', initiator: false, prologue: sessionPrologue({ linkId, windowId, sessionId }), keys, remote: phoneKey });
    if ((await noise.read(message)).length) fail('format');
    const answer = { t: 'hs', v: VERSION, linkId, windowId, s: sessionId, step: 2, c: encode(await noise.write(NONE)) };
    const { hash, ...ends } = await noise.split();
    let confirmed = false;
    const secure = sessionChannel(ends, sessionId, true, () => { confirmed = true; });
    return { sessionId, envelope: answer, channel: secure, get confirmed() { return confirmed; } };
  }

  // --- Time and commands ---

  /** Both clocks: the second one may stop while a device sleeps, the first one may be set. */
  const systemClock = () => ({ wall: Date.now(), steady: performance.now() });

  /** Milliseconds between two readings: the longer of the two, or Infinity when the wall clock went back. */
  function elapsed(from, to) {
    const wall = to.wall - from.wall;
    return wall >= 0 ? Math.max(wall, to.steady - from.steady) : Infinity;
  }

  /**
   * The computer's marks, for one session: `next()` numbers a beat, `valid({ mark, age })` says whether
   * a command is less than two minutes old. The wait at the relay counts, whatever the relay says.
   */
  function createMarks(clock = systemClock) {
    const issued = new Map();
    let last = 0;
    return {
      next() {
        const now = clock();
        // A mark too old to be accepted is forgotten.
        for (const [mark, at] of issued) if (elapsed(at, now) > VALID_MS) issued.delete(mark);
        last += 1;
        issued.set(last, now);
        return last;
      },
      valid({ mark, age } = {}) {
        const at = issued.get(mark);
        return at !== undefined && typeof age === 'number' && age >= 0 && age + elapsed(at, clock()) <= VALID_MS;
      },
    };
  }

  /**
   * A command of the phone, from the person's gesture: `stamp(mark)` gives its { id, mark, age } for one
   * sending, or undefined once it is too old. The same `id` is kept when it is sent again.
   */
  function createCommand(clock = systemClock) {
    const id = encode(random(ID));
    const gesture = clock();
    return {
      id,
      stamp(mark) {
        const age = Math.ceil(elapsed(gesture, clock()));
        return age <= VALID_MS ? { id, mark, age } : undefined;
      },
    };
  }

  /**
   * The commands a window ran, so that none runs twice. In this order: `seen(id)`, what is known of it
   * ({ running: true } or { result }) or undefined; then its validity and its target; then `begin(id)`,
   * without awaiting anything in between, which refuses a known one; and `end(id, result)`.
   */
  function createResults(clock = systemClock) {
    const known = new Map();
    return {
      seen(id) {
        decode(id, ID);
        const now = clock();
        for (const [other, { at, running }] of known) {
          const age = elapsed(at, now);
          if (!running && age > RESULTS_MS && age !== Infinity) known.delete(other);
        }
        const command = known.get(id);
        return command && (command.running ? { running: true } : { result: command.result });
      },
      begin(id) {
        if (this.seen(id)) fail('used');
        known.set(id, { at: clock(), running: true });
      },
      end(id, result) { if (known.has(id)) known.set(id, { at: clock(), running: false, result }); },
    };
  }

  return {
    VERSION, LINK_MS, VALID_MS, TO_PHONE_MAX, TO_COMPUTER_MAX, ProtocolError,
    encode, decode, randomSecret: () => random(KEY), randomId: () => encode(random(ID)),
    createKeys, exportKeys, importKeys, handshake,
    linkIdOf, linkAddress, readLinkAddress, phonePairing, computerPairing,
    phoneSession, computerSession,
    elapsed, createMarks, createCommand, createResults,
  };
});
