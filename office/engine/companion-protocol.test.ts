// The companion's key protocol (office/companion/protocol.js) against published Noise vectors, then
// against what a hostile relay, a photographed QR code or a sleeping phone would do to it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const P = createRequire(import.meta.url)('../companion/protocol.js');

// From https://github.com/mcginty/snow/blob/main/tests/vectors/cacophony.txt: [static, ephemeral]
// private keys, then [payload, ciphertext] of each message, the two handshake messages first.
const VECTORS: Record<string, { prologue: string; psk?: string; initiator: string[]; responder: string[]; hash: string; messages: string[][] }> = {
  KK: {
    prologue: '4a6f686e2047616c74',
    initiator: ['e61ef9919cde45dd5f82166404bd08e38bceb5dfdfded0a34c8df7ed542214d1', '893e28b9dc6ca8d611ab664754b8ceb7bac5117349a4439a6b0569da977c464a'],
    responder: ['4a3acbfdb163dec651dfa3194dece676d437029c62a408b4c5ea9114246e4893', 'bbdb4cdbd309f1a1f2e1456967fe288cadd6f712d65dc7b7793d5e63da6b375b'],
    hash: 'c03693acd830588fac76dd414c9e100e8c601d27511de855100239f7705fa3f2',
    messages: [
      ['4c756477696720766f6e204d69736573', 'ca35def5ae56cec33dc2036731ab14896bc4c75dbb07a61f879f8e3afa4c79448564738a841228e693caeec4c497a8bd562231c3e51a1f03c4fd45dfe3a67870'],
      ['4d757272617920526f746862617264', '95ebc60d2b1fa672c1f46a8aa265ef51bfe38e7ccb39ec5be34069f144808843b94504c4d83506f5dd2568b68490eba8ed6f9cf2cca194a273c56d7ae3c558'],
      ['462e20412e20486179656b', '6a5c10a201d4e3a08f79f64949e55731f774913a4d949bda3fcebf'],
      ['4361726c204d656e676572', '4e8a1bf06926fdd74e2f516e2b0c11cc1dc3387fadeb75389d4342'],
      ['4a65616e2d426170746973746520536179', 'c1df7194ca8ea51d4dd99059bc9b90288112d47237d8481f1773fb26a31629a05c'],
      ['457567656e2042f6686d20766f6e2042617765726b', '3edba4feaf590ee88dd8f5fba51db4bee651cf41afd410fe476c524ac9b1db24252fc55ff8'],
    ],
  },
  IKpsk1: {
    prologue: '4a6f686e2047616c74',
    psk: '54686973206973206d7920417573747269616e20706572737065637469766521',
    initiator: ['e61ef9919cde45dd5f82166404bd08e38bceb5dfdfded0a34c8df7ed542214d1', '893e28b9dc6ca8d611ab664754b8ceb7bac5117349a4439a6b0569da977c464a'],
    responder: ['4a3acbfdb163dec651dfa3194dece676d437029c62a408b4c5ea9114246e4893', 'bbdb4cdbd309f1a1f2e1456967fe288cadd6f712d65dc7b7793d5e63da6b375b'],
    hash: '60b2cc6a78e5c5170469bf6be88f6f083363113fe4216b791f04c79659884185',
    messages: [
      ['4c756477696720766f6e204d69736573', 'ca35def5ae56cec33dc2036731ab14896bc4c75dbb07a61f879f8e3afa4c7944cf5aec5a69cc937598c005d3f36940abe166f1eab777e15d8958d533d2d5eca2967c66cfc0788d6197989cac53ecb8e9cb04a2ff8bdf3a9d2bf1897b492c84639583c5486e0205e4012ac81400e569cb'],
      ['4d757272617920526f746862617264', '95ebc60d2b1fa672c1f46a8aa265ef51bfe38e7ccb39ec5be34069f144808843746e1ca9059ed09501f41b1c01dd32378315c2d754bdc29ced08b435f05259'],
      ['462e20412e20486179656b', '232fe1ce5018b3cd1e732e72894d61fc242473f6919344e30e569a'],
      ['4361726c204d656e676572', '419f5c6e5b039e67e125bcd7fb1cfbb79720ef97e8a3cb2c5a660a'],
      ['4a65616e2d426170746973746520536179', '086a04808638c811bb91733c7c6df2a475df82dba1ed7af5251cf4e6e13ccf4376'],
      ['457567656e2042f6686d20766f6e2042617765726b', '654b5ee2e3d367a1c1dfc242f53471f3e74e108562e66b0ed5d71327f02d08b17b5eb5fa6d'],
    ],
  },
};

const unhex = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const code = (wanted: string) => (error: { code?: string }) => { assert.equal(error.code, wanted); return true; };

/** A pair of keys from a raw private key. */
async function fromRaw(raw: string) {
  const pkcs8 = Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), Buffer.from(raw, 'hex')]);
  const key = await crypto.subtle.importKey('pkcs8', pkcs8, 'X25519', true, ['deriveBits']);
  const { x } = await crypto.subtle.exportKey('jwk', key);
  return { privateKey: key, publicKey: new Uint8Array(Buffer.from(x!, 'base64url')) };
}

/** Both clocks, moved by hand. */
function fakeClock() {
  const now = { wall: 1_000_000, steady: 500 };
  const clock = () => ({ ...now });
  return Object.assign(clock, {
    pass: (ms: number) => { now.wall += ms; now.steady += ms; },
    sleep: (ms: number) => { now.wall += ms; }, // the steady clock stopped
    set: (ms: number) => { now.wall += ms; now.steady += 1; },
  });
}

/** An envelope with one bit of its content changed. */
function altered(envelope: { c: string }) {
  const bytes = P.decode(envelope.c);
  bytes[bytes.length - 1] ^= 1;
  return { ...envelope, c: P.encode(bytes) };
}
/** What the network does to an envelope: nothing but text goes through. */
const wire = <T>(envelope: T): T => JSON.parse(JSON.stringify(envelope));

for (const [pattern, vector] of Object.entries(VECTORS)) {
  test(`Noise ${pattern}: the published vector, to the byte`, async () => {
    const [initiatorKeys, initiatorEphemeral, responderKeys, responderEphemeral] = await Promise.all([...vector.initiator, ...vector.responder].map(fromRaw));
    const common = { pattern, prologue: unhex(vector.prologue), psk: vector.psk && unhex(vector.psk) };
    const a = await P.handshake({ ...common, initiator: true, keys: initiatorKeys, remote: responderKeys.publicKey, ephemeral: initiatorEphemeral });
    const b = await P.handshake({ ...common, initiator: false, keys: responderKeys, remote: pattern === 'KK' ? initiatorKeys.publicKey : undefined, ephemeral: responderEphemeral });
    for (const [i, [writer, reader]] of [[a, b], [b, a]].entries()) {
      const message = await writer.write(unhex(vector.messages[i][0]));
      assert.equal(hex(message), vector.messages[i][1]);
      assert.equal(hex(await reader.read(message)), vector.messages[i][0]);
    }
    assert.equal(hex(b.remote), hex(initiatorKeys.publicKey), 'the responder knows who called');
    const [x, y] = [await a.split(), await b.split()];
    assert.equal(hex(x.hash), vector.hash);
    assert.equal(hex(y.hash), vector.hash);
    for (const [i, [payload, sealed]] of vector.messages.slice(2).entries()) {
      const [from, to] = i % 2 === 0 ? [x, y] : [y, x];
      const iv = new Uint8Array(12);
      iv[11] = i >> 1;
      assert.equal(hex(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, from.send, unhex(payload)))), sealed);
      assert.equal(hex(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, to.receive, unhex(sealed)))), payload);
    }
  });
}

test('keys: the phone\'s never leaves it, the computer\'s comes back from storage, a null one is refused', async () => {
  const phone = await P.createKeys();
  await assert.rejects(crypto.subtle.exportKey('pkcs8', phone.privateKey));
  await assert.rejects(P.exportKeys(phone));
  const computer = await P.createKeys({ extractable: true });
  const stored = wire(await P.exportKeys(computer));
  const back = await P.importKeys(stored);
  assert.equal(back.privateKey.extractable, false);
  assert.deepEqual(back.publicKey, computer.publicKey);
  await assert.rejects(P.importKeys({ ...stored, privateKey: 'AAAA' }), code('format'));
  await assert.rejects(P.importKeys(undefined), code('format'));
  const noise = await P.handshake({ pattern: 'KK', initiator: true, prologue: new Uint8Array(0), keys: phone, remote: new Uint8Array(32) });
  await assert.rejects(noise.write(new Uint8Array(0)), code('refused'));
});

test('base64url has one writing for each value', () => {
  assert.deepEqual(P.decode(P.encode(Uint8Array.of(251, 255, 1))), Uint8Array.of(251, 255, 1));
  for (const bad of ['a', 'AB', 'AA==', 'A+/A', 'é', 5, undefined]) assert.throws(() => P.decode(bad), code('format'));
  assert.throws(() => P.decode('AAAA', 16), code('format'));
});

// --- Pairing ---

async function pairing({ clock = fakeClock(), name = 'Pixel de Zoé' } = {}) {
  const computerKeys = await P.createKeys({ extractable: true });
  const secret = P.randomSecret();
  const address = P.linkAddress('https://example.org/', computerKeys.publicKey, secret);
  const computer = await P.computerPairing({ keys: computerKeys, secret, clock });
  const phoneKeys = await P.createKeys();
  const phone = await P.phonePairing({ ...P.readLinkAddress(address), name, keys: phoneKeys });
  return { clock, computer, computerKeys, phone, phoneKeys, secret, address };
}

test('a phone is linked: both screens show the same digits, and the relay sees nothing', async () => {
  const { computer, computerKeys, phone, phoneKeys, address, secret } = await pairing();
  assert.match(address, /^https:\/\/example\.org\/#p=1\.[\w-]{43}\.[\w-]{43}$/);
  assert.equal(phone.linkId, computer.linkId);
  const one = wire(await phone.begin());
  const two = wire(await computer.answer(one));
  const { envelope: three, code: onPhone } = await phone.answer(two);
  const shown = await computer.reveal(wire(three));
  assert.match(shown.code, /^\d{6}$/);
  assert.equal(shown.code, onPhone);
  assert.equal(shown.name, 'Pixel de Zoé');
  assert.deepEqual(shown.phoneKey, phoneKeys.publicKey);
  const four = await computer.accept({ project: 'mon-projet', token: 'jeton' });
  assert.deepEqual(await phone.finish(wire(four)), { project: 'mon-projet', token: 'jeton' });
  const seen = JSON.stringify([one, two, three, four]);
  for (const hidden of ['Pixel', 'mon-projet', 'jeton', P.encode(secret), P.encode(phoneKeys.publicKey), P.encode(computerKeys.publicKey), onPhone]) {
    assert.ok(!seen.includes(hidden) && !Buffer.concat([one, two, three, four].map((m) => Buffer.from(m.c, 'base64url'))).includes(hidden), hidden);
  }
  assert.deepEqual([one, two, three, four].map((m) => Object.keys(m).sort().join()), Array(4).fill('c,linkId,step,t,v'));
});

test('a QR code works once; without its secret nothing happens, and it still works for the right phone', async () => {
  const { computer, computerKeys, phone, phoneKeys } = await pairing();
  const thief = await P.phonePairing({ publicKey: computerKeys.publicKey, secret: P.randomSecret(), name: 'X', keys: await P.createKeys() });
  await assert.rejects(computer.answer(await thief.begin()), code('refused'));
  const one = await phone.begin();
  await assert.rejects(computer.answer(altered(one)), code('refused'));
  await computer.answer(one);
  await assert.rejects(computer.answer(one), code('used'));
  assert.ok(phoneKeys);
});

test('two phones that scan the same QR code: the first one wins, the other shows no digits', async () => {
  const { computer, phone, address } = await pairing();
  const other = await P.phonePairing({ ...P.readLinkAddress(address), name: 'Autre', keys: await P.createKeys() });
  const hellos = await Promise.all([phone.begin(), other.begin()]);
  const answers = await Promise.allSettled(hellos.map((hello) => computer.answer(hello)));
  const won = answers.filter((a) => a.status === 'fulfilled') as PromiseFulfilledResult<{ c: string }>[];
  assert.equal(won.length, 1);
  const read = await Promise.allSettled([phone.answer(won[0].value), other.answer(won[0].value)]);
  assert.deepEqual(read.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
});

test('an old message 1 sent again by the relay asks the person nothing', async () => {
  const first = await pairing();
  const one = await first.phone.begin();
  // The same QR code shown by a computer that has not seen it: message 2 goes out, no digits come.
  const again = await P.computerPairing({ keys: first.computerKeys, secret: first.secret, clock: first.clock });
  await again.answer(one);
  await assert.rejects(again.reveal({ t: 'pair', v: 1, linkId: again.linkId, step: 3, c: P.encode(P.randomSecret()) }), code('refused'));
  await assert.rejects(again.accept({}), code('closed'));
});

test('the digits are bound to a nonce promised in message 1', async () => {
  const { computer, computerKeys, secret, phoneKeys } = await pairing();
  // A phone that promises one nonce and reveals another, to choose its digits.
  const prologue = Buffer.concat([Buffer.from('egm-companion/1 pair'), Buffer.from(computer.linkId, 'base64url')]);
  const noise = await P.handshake({ pattern: 'IKpsk1', initiator: true, prologue: new Uint8Array(prologue), keys: phoneKeys, remote: computerKeys.publicKey, psk: secret });
  const say = (content: object) => new TextEncoder().encode(JSON.stringify(content));
  const envelope = (step: number, bytes: Uint8Array) => ({ t: 'pair', v: 1, linkId: computer.linkId, step, c: P.encode(bytes) });
  const two = await computer.answer(envelope(1, await noise.write(say({ name: 'X', commit: P.encode(P.randomSecret()) }))));
  await noise.read(P.decode(two.c));
  const { send } = await noise.split();
  const clear = new Uint8Array([0, ...say({ nonce: P.encode(P.randomSecret()) })]);
  const three = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: new Uint8Array(12) }, send, clear));
  await assert.rejects(computer.reveal(envelope(3, three)), code('refused'));
  await assert.rejects(computer.accept({}), code('closed'), 'cancelled');
});

test('a QR code lasts five minutes, up to the confirmation, even if the computer slept', async () => {
  const late = await pairing();
  late.clock.sleep(P.LINK_MS + 1);
  await assert.rejects(late.computer.answer(await late.phone.begin()), code('expired'));
  const slow = await pairing();
  const { envelope } = await slow.phone.answer(await slow.computer.answer(await slow.phone.begin()));
  await slow.computer.reveal(envelope);
  slow.clock.pass(P.LINK_MS + 1);
  await assert.rejects(slow.computer.accept({}), code('expired'));
  const closed = await pairing();
  closed.computer.cancel();
  await assert.rejects(closed.computer.answer(await closed.phone.begin()), code('closed'));
});

test('a QR address of another version, or damaged, is refused as such', async () => {
  const { address } = await pairing();
  assert.throws(() => P.readLinkAddress(address.replace('#p=1.', '#p=2.')), code('version'));
  for (const bad of ['', 'https://example.org/', address.slice(0, -2), `${address}.x`]) assert.throws(() => P.readLinkAddress(bad), code('format'));
});

// --- Sessions ---

async function session(change: { windowId?: string } = {}) {
  const [computerKeys, phoneKeys] = [await P.createKeys(), await P.createKeys()];
  const windowId = P.randomId();
  const computer = { keys: computerKeys, phoneKey: phoneKeys.publicKey, windowId };
  const opening = await P.phoneSession({ keys: phoneKeys, computerKey: computerKeys.publicKey, windowId: change.windowId ?? windowId });
  const one = wire(await opening.begin());
  return { computer, computerKeys, phoneKeys, windowId, opening, one };
}
async function opened() {
  const s = await session();
  const answer = await P.computerSession(s.computer, s.one);
  const phone = await s.opening.finish(wire(answer.envelope));
  return { ...s, answer, phone, computer: answer.channel, side: s.computer };
}
/** Sends a content through, each envelope as text. */
async function pass(from: any, to: any, content: object) {
  let got;
  for (const envelope of await from.seal(content)) got = await to.open(wire(envelope));
  return got;
}

test('a session carries contents both ways, and counts only once the phone has spoken', async () => {
  const { answer, phone, computer } = await opened();
  assert.equal(answer.confirmed, false, 'message 1 alone may be an old one');
  assert.deepEqual(await pass(phone, computer, { type: 'hello' }), { type: 'hello' });
  assert.equal(answer.confirmed, true);
  assert.deepEqual(await pass(computer, phone, { type: 'state', title: 'Été' }), { type: 'state', title: 'Été' });
  assert.deepEqual([phone.sent, phone.received, computer.sent, computer.received], [1, 1, 1, 1]);
});

test('a long content goes in pieces; contents sent at once keep their order', async () => {
  const { phone, computer } = await opened();
  const long = { text: 'é'.repeat(100_000) };
  const envelopes = await computer.seal(long);
  assert.equal(envelopes.length, 4);
  assert.deepEqual(envelopes.map((e: { n: number }) => e.n), [0, 1, 2, 3]);
  const read = await Promise.all(envelopes.map((e: object) => phone.open(wire(e))));
  assert.deepEqual(read, [undefined, undefined, undefined, long]);
  const many = await Promise.all([1, 2, 3].map((i) => computer.seal({ i })));
  assert.deepEqual(await Promise.all(many.flat().map((e: object) => phone.open(e))), [{ i: 1 }, { i: 2 }, { i: 3 }]);
});

test('contents have a size: too long, one is not sent and the session goes on; received, it ends it', async () => {
  const { phone, computer, ...s } = await opened();
  await assert.rejects(phone.seal({ text: 'x'.repeat(P.TO_COMPUTER_MAX) }), code('size'));
  assert.deepEqual(await pass(phone, computer, { ok: 1 }), { ok: 1 });
  // A phone that ignores the limit: the same handshake, by hand.
  const sessionId = P.randomId();
  const clear = { linkId: await P.linkIdOf(s.computerKeys.publicKey), windowId: s.windowId, s: sessionId };
  const prologue = Buffer.concat([Buffer.from('egm-companion/1 session'), ...Object.values(clear).map((id) => Buffer.from(id, 'base64url'))]);
  const noise = await P.handshake({ pattern: 'KK', initiator: true, prologue: new Uint8Array(prologue), keys: s.phoneKeys, remote: s.computerKeys.publicKey });
  const answer = await P.computerSession(s.side, { t: 'hs', v: 1, ...clear, step: 1, c: P.encode(await noise.write(new Uint8Array(0))) });
  await noise.read(P.decode(answer.envelope.c));
  const { send } = await noise.split();
  const piece = async (n: number) => {
    const iv = new Uint8Array(12);
    iv[11] = n;
    const bytes = new Uint8Array(40_000).fill(120);
    bytes[0] = 1; // another piece follows
    return { t: 'msg', v: 1, s: sessionId, n, c: P.encode(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, send, bytes))) };
  };
  assert.equal(await answer.channel.open(await piece(0)), undefined);
  await assert.rejects(answer.channel.open(await piece(1)), code('size'));
  assert.equal(answer.channel.closed, true);
});

test('a session is for one link, one window and one phone', async () => {
  const other = await session({ windowId: P.randomId() });
  await assert.rejects(P.computerSession(other.computer, other.one), code('refused'));
  // The relay changes the clear fields so that they match: the handshake itself fails.
  await assert.rejects(P.computerSession(other.computer, { ...other.one, windowId: other.windowId }), code('refused'));
  const s = await session();
  await assert.rejects(P.computerSession(s.computer, { ...s.one, s: P.randomId() }), code('refused'));
  await assert.rejects(P.computerSession({ ...s.computer, phoneKey: (await P.createKeys()).publicKey }, s.one), code('refused'));
  await assert.rejects(P.computerSession(s.computer, { ...s.one, v: 2 }), code('version'));
  await assert.rejects(P.computerSession(s.computer, { ...s.one, linkId: P.randomId() }), code('refused'));
  const answer = await P.computerSession(s.computer, s.one);
  await assert.rejects(s.opening.finish(altered(answer.envelope)), code('refused'));
});

test('an old message 1 sent again opens nothing', async () => {
  const { side, one, phone } = await opened();
  const again = await P.computerSession(side, one);
  for (const envelope of await phone.seal({ type: 'hello' })) await assert.rejects(again.channel.open(envelope), code('refused'));
  assert.equal(again.confirmed, false);
});

test('a message received twice is ignored; one missing, changed or from another session closes', async () => {
  const twice = await opened();
  const [first] = await twice.phone.seal({ i: 1 });
  assert.deepEqual(await twice.computer.open(first), { i: 1 });
  assert.equal(await twice.computer.open(first), undefined);
  assert.deepEqual(await pass(twice.phone, twice.computer, { i: 2 }), { i: 2 });

  const cases: [string, (s: any) => Promise<object>][] = [
    ['gap', async (s) => { await s.phone.seal({ i: 1 }); return (await s.phone.seal({ i: 2 }))[0]; }],
    ['refused', async (s) => altered((await s.phone.seal({ i: 1 }))[0])],
    ['refused', async (s) => ({ ...(await s.phone.seal({ i: 1 }), await s.phone.seal({ i: 2 }))[0], n: 0 })],
    ['refused', async (s) => (await (await opened()).phone.seal({ i: 1 }))[0] && { ...(await (await opened()).phone.seal({ i: 1 }))[0], s: s.opening.sessionId }],
    ['refused', async (s) => (await s.computer.seal({ i: 1 }))[0]], // its own message sent back
    ['format', async (s) => ({ ...(await s.phone.seal({ i: 1 }))[0], n: '0' })],
  ];
  for (const [wanted, make] of cases) {
    const s = await opened();
    const envelope = await make(s);
    await assert.rejects(s.computer.open(envelope), code(wanted));
    assert.equal(s.computer.closed, true);
    await assert.rejects(s.computer.seal({}), code('closed'));
    await assert.rejects(s.computer.open(envelope), code('closed'));
  }
});

test('the last message lost is seen from the numbers of the next beat', async () => {
  const { phone, computer } = await opened();
  await phone.seal({ i: 1 }); // never arrives
  const beat = await pass(computer, phone, { type: 'beat', got: computer.received });
  assert.ok(beat.got < phone.sent);
});

// --- Time and commands ---

test('a command is good for two minutes from the gesture, the wait at the relay included', () => {
  const [computer, phone] = [fakeClock(), fakeClock()];
  const marks = P.createMarks(computer);
  const mark = marks.next();
  const command = P.createCommand(phone);
  phone.pass(30_000);
  const stamp = command.stamp(mark);
  assert.deepEqual(stamp, { id: command.id, mark, age: 30_000 });
  computer.pass(90_000);
  assert.equal(marks.valid(stamp), true);
  computer.pass(1);
  assert.equal(marks.valid(stamp), false, 'held by the relay');
  const fresh = marks.next();
  assert.equal(marks.valid({ mark: fresh, age: 0 }), true);
  for (const bad of [{ mark: 99, age: 0 }, { mark: fresh, age: -1 }, { mark: fresh, age: NaN }, { mark: fresh, age: '0' }, { mark: fresh }, {}, undefined]) assert.equal(marks.valid(bad), false);
});

test('a phone or a computer that slept, or whose clock went back, does not make a command younger', () => {
  const phone = fakeClock();
  const asleep = P.createCommand(phone);
  phone.sleep(60 * 60_000);
  assert.equal(asleep.stamp(1), undefined);
  const setBack = P.createCommand(phone);
  phone.set(-1000);
  assert.equal(setBack.stamp(1), undefined);

  const computer = fakeClock();
  const marks = P.createMarks(computer);
  const before = marks.next();
  computer.sleep(P.VALID_MS + 1);
  assert.equal(marks.valid({ mark: before, age: 0 }), false);
  const after = marks.next();
  computer.set(-1000);
  assert.equal(marks.valid({ mark: after, age: 0 }), false);
});

test('a command runs once, and its result is told again, even after two minutes', () => {
  const clock = fakeClock();
  const results = P.createResults(clock);
  const { id } = P.createCommand(clock);
  assert.equal(results.seen(id), undefined);
  assert.equal(results.seen(id), undefined, 'asking notes nothing: it may still be refused');
  results.begin(id);
  assert.throws(() => results.begin(id), code('used'));
  assert.deepEqual(results.seen(id), { running: true });
  clock.pass(P.VALID_MS * 10);
  assert.deepEqual(results.seen(id), { running: true }, 'as long as it runs');
  results.end(id, 'done');
  clock.pass(P.VALID_MS + 1);
  assert.deepEqual(results.seen(id), { result: 'done' });
  clock.pass(10 * 60_000);
  assert.equal(results.seen(id), undefined, 'forgotten: by then its mark is long gone');
  assert.throws(() => results.seen('x'), code('format'));
});
