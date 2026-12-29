'use strict';
// The companion on the computer's side: creates the link with a phone, keeps the channel open for the
// linked project, opens sessions, and ends it all when asked, here or from another window. The rules
// are those of roadmap/pwa-compagnon-cles.md. No VS Code here: `ui` shows and asks (window.cjs).

const { createHash } = require('node:crypto');
const P = require('./protocol.js');
const { createRelay, relayAddress } = require('./relay.cjs');

const TIMING = {
  beat: 15_000,
  silence: 60_000, // without anything from the phone, its session is over
  session: 12 * 60 * 60_000,
  handshake: 10_000, // for a session to be confirmed by the phone
  endLater: 30_000, // before asking the relay to forget a link another window should have ended
};
const HANDSHAKES = 3; // waiting for their confirmation at once: an old one sent again must not drop the real one

const hashOf = (token) => createHash('sha256').update(token).digest('base64url');

/**
 * `store`: link.cjs. `settings()`: { enabled, serverUrl }. `project()`: { uri, name }, or undefined
 * when the window has none to link.
 * `ui`: `status({ state, project })`, or undefined for none, where state is 'waiting' (no phone),
 * 'connected', 'offline' (relay), 'elsewhere' (another window took it), 'other' (another project),
 * 'address' (the setting changed) or 'damaged'; `tell(key, vars)`; `pairing(onClose)`, the page of the
 * QR code: { show(address, until), confirm({ name, code, previous }), done(project), fail(key), focus() }.
 */
function createCompanion({ store, settings, project, ui, timing = TIMING, relayTiming, clock }) {
  const windowId = P.randomId();
  let active; // the link this window serves
  let pairing;
  let disposed = false;
  let turn = Promise.resolve();
  const later = new Set();
  const relayFor = ({ serverUrl, linkId, tokens }) => createRelay({ serverUrl, linkId, token: tokens.computer, ...(relayTiming ? { timing: relayTiming } : {}) });

  /** One change at a time: settings, windows and the person may all ask at once. */
  function inTurn(work) {
    const result = turn.then(work);
    turn = result.catch(() => {});
    return result;
  }

  const show = (state, name) => { if (!disposed) ui.status(state && { state, project: name }); };
  function showActive() {
    if (!active) return;
    show(active.replaced ? 'elsewhere' : !active.online ? 'offline' : active.session ? 'connected' : 'waiting', active.link.project.name);
  }

  // --- The linked project ---

  /** Goes by what is stored and set, whatever happened meanwhile: another window, a reload, a setting. */
  async function update() {
    if (disposed) return;
    const { enabled, serverUrl } = settings();
    const secret = await store.secret();
    if (!enabled) {
      pairing?.close();
      if (secret) await destroy(secret);
      show(undefined);
      return;
    }
    const link = secret && await store.read();
    const mine = link && project()?.uri === link.project.uri;
    if (active && active.link.linkId !== secret?.linkId) await leave({ ended: true });
    if (!secret) { show(undefined); return; }
    if (secret.damaged) { show('damaged'); return; }
    if (!mine) { await leave(); show('other', secret.project); return; }
    if (link.serverUrl !== relayAddress(serverUrl)) { await leave(); show('address', secret.project); return; }
    if (await store.unused(link)) {
      await destroy(secret);
      show(undefined);
      ui.tell('unused', { project: secret.project });
      return;
    }
    if (!active) await join(link);
    showActive();
  }

  async function join(link) {
    const relay = relayFor(link);
    const keys = await P.importKeys(link.keys);
    const mine = { link, relay, keys, phoneKey: P.decode(link.phone.key, 32), handshakes: new Map(), session: undefined, online: false, reading: Promise.resolve() };
    active = mine;
    mine.stream = relay.listen({
      phoneHash: hashOf(link.tokens.phone), windowId,
      onState(online, code) {
        if (active !== mine) return;
        mine.online = online;
        mine.replaced = code === 'replaced';
        if (mine.replaced) closeSession(mine);
        showActive();
      },
      onEvent(event, data) {
        if (event === 'phone' && !data.present) closeSession(mine);
        if (event === 'msg') mine.reading = mine.reading.then(() => receive(mine, data)).catch(() => {});
      },
    });
  }

  /** Stops serving the link. `ended`: it no longer exists; the phone, if there, is told, and so is the relay. */
  async function leave({ ended = false } = {}) {
    if (!active) return;
    const mine = active;
    const session = mine.session;
    active = undefined;
    if (ended && session) {
      try { await post(mine, session, { type: 'ended' }); } catch { /* it will see for itself */ }
    }
    closeSession(mine);
    mine.stream.close();
    if (ended) await mine.relay.end();
  }

  /** Ends the link `secret` describes. Throws when it could not be erased. */
  async function destroy(secret) {
    const here = active && active.link.linkId === secret.linkId;
    await store.destroy();
    if (here) await leave({ ended: true });
    else endLater(secret);
  }

  /** The window that served the link ends it at the relay; this is for when it was closed. */
  function endLater(secret) {
    if (secret.damaged || !relayAddress(secret.serverUrl)) return;
    const timer = setTimeout(() => { later.delete(timer); relayFor(secret).end(); }, timing.endLater);
    timer.unref?.();
    later.add(timer);
  }

  // --- Sessions ---

  /** To be asked before each command and each sending. When the link is gone, everything stops. */
  async function holds(mine) {
    if (active === mine && !mine.replaced && settings().enabled && relayAddress(settings().serverUrl) === mine.link.serverUrl && await store.holds(mine.link.linkId)) return active === mine;
    inTurn(update);
    return false;
  }

  function closeSession(mine) {
    const session = mine.session;
    mine.session = undefined;
    mine.handshakes.clear();
    if (!session) return;
    clearInterval(session.timer);
    session.channel.close();
    if (active === mine) showActive();
  }

  /** Contents leave in the order of the calls, each whole. */
  function post(mine, session, content) {
    const sent = session.sending.then(async () => {
      const envelopes = await session.channel.seal(content);
      await Promise.all(envelopes.map((envelope) => mine.relay.send(envelope)));
    });
    session.sending = sent.catch(() => {});
    return sent;
  }
  async function send(mine, session, content) {
    if (!(await holds(mine)) || mine.session !== session) return;
    try { await post(mine, session, content); } catch { if (mine.session === session) closeSession(mine); }
  }

  async function receive(mine, envelope) {
    if (active !== mine) return;
    if (envelope.t === 'hs') {
      if (!(await holds(mine))) return;
      let opening;
      try { opening = await P.computerSession({ keys: mine.keys, phoneKey: mine.phoneKey, windowId }, envelope); } catch { return; }
      const now = Date.now();
      for (const [id, one] of mine.handshakes) if (now - one.since > timing.handshake) mine.handshakes.delete(id);
      if (mine.handshakes.size >= HANDSHAKES) mine.handshakes.delete(mine.handshakes.keys().next().value);
      mine.handshakes.set(opening.sessionId, { ...opening, channel: opening.channel, since: now });
      await mine.relay.send(opening.envelope).catch(() => {});
      return;
    }
    if (envelope.t !== 'msg') return;
    const session = mine.session;
    if (envelope.s === session?.id) {
      let content;
      try { content = await session.channel.open(envelope); } catch { closeSession(mine); return; }
      session.heard = Date.now();
      if (content) await command(mine, session, content);
      return;
    }
    const opening = mine.handshakes.get(envelope.s);
    if (!opening || Date.now() - opening.since > timing.handshake) return;
    let content;
    try { content = await opening.channel.open(envelope); } catch { mine.handshakes.delete(envelope.s); return; }
    // The phone has spoken: this session takes the place of the previous one.
    if (content?.type !== 'hello' || !(await holds(mine))) return;
    closeSession(mine);
    const next = { id: envelope.s, channel: opening.channel, marks: P.createMarks(clock), since: Date.now(), heard: Date.now(), sending: Promise.resolve() };
    mine.session = next;
    next.timer = setInterval(() => beat(mine, next), timing.beat);
    next.timer.unref?.();
    showActive();
    store.used(mine.link.linkId).catch(() => {});
    await send(mine, next, { type: 'state', project: mine.link.project.name, rights: mine.link.rights, mark: next.marks.next(), got: next.channel.received });
  }

  function beat(mine, session) {
    const now = Date.now();
    if (now - session.heard > timing.silence || now - session.since > timing.session) { closeSession(mine); return; }
    send(mine, session, { type: 'beat', mark: session.marks.next(), got: session.channel.received });
  }

  /** What the phone may ask. For now, only to end the link, which needs no right. */
  async function command(mine, session, content) {
    if (content.type !== 'end' || !(await holds(mine)) || mine.session !== session) return;
    const name = mine.link.project.name;
    inTurn(async () => {
      const secret = await store.secret();
      if (secret?.linkId !== mine.link.linkId) return;
      await destroy(secret);
      show(undefined);
      ui.tell('endedByPhone', { project: name });
    }).catch(() => ui.tell('notErased'));
  }

  // --- Creating the link ---

  /** Shows the QR code of this window's project. The link in place works until the new one is confirmed. */
  async function enable() {
    if (pairing) { pairing.page.focus(); return; }
    const { enabled, serverUrl: address } = settings();
    const serverUrl = relayAddress(address);
    const target = project();
    if (!enabled) { ui.tell('disabled'); return; }
    if (!serverUrl) { ui.tell('noServer'); return; }
    if (!target) { ui.tell('noProject'); return; }

    const mine = { over: false };
    pairing = mine;
    const finish = () => {
      if (mine.over) return;
      mine.over = true;
      clearTimeout(mine.timer);
      mine.desk?.cancel();
      mine.stream?.close();
      if (!mine.linked) mine.relay?.end();
      if (pairing === mine) pairing = undefined;
    };
    mine.close = () => { mine.page?.fail('cancelled'); finish(); };
    const fail = (key) => { if (!mine.over) { mine.page.fail(key); finish(); } };
    mine.page = ui.pairing(finish);

    try {
      const keys = await P.createKeys({ extractable: true });
      const secret = P.randomSecret();
      const tokens = { computer: P.encode(P.randomSecret()), phone: P.encode(P.randomSecret()) };
      mine.desk = await P.computerPairing({ keys, secret, clock });
      const { linkId } = mine.desk;
      if (mine.over) return;
      mine.relay = relayFor({ serverUrl, linkId, tokens });
      const until = Date.now() + P.LINK_MS;
      mine.timer = setTimeout(() => fail('expired'), P.LINK_MS);
      let shown = false;
      let reading = Promise.resolve();
      mine.stream = mine.relay.listen({
        phoneHash: hashOf(tokens.phone), windowId, pair: true,
        onState(online, code) {
          if (mine.over) return;
          // Once the code is shown, a cut is waited for: the box is kept at the relay.
          if (online && !shown) { shown = true; mine.page.show(P.linkAddress(serverUrl, keys.publicKey, secret), until); }
          if (!online && !shown) fail(code === 'full' || code === 'busy' ? 'full' : 'unreachable');
        },
        onEvent(event, data) { if (event === 'msg') reading = reading.then(() => answer(data)).catch(() => {}); },
      });

      const answer = async (envelope) => {
        if (mine.over || envelope.t !== 'pair') return;
        if (envelope.step === 1) {
          let second;
          // Without the QR code's secret, or once a phone has answered, nothing happens.
          try { second = await mine.desk.answer(envelope); } catch { return; }
          await mine.relay.send(second).catch(() => fail('unreachable'));
        } else if (envelope.step === 3) {
          let phone;
          try { phone = await mine.desk.reveal(envelope); } catch (error) { if (error.code !== 'used') fail('mismatch'); return; }
          // Not awaited: the page may be closed, or the time run out, before the person answers.
          confirm(phone).catch(() => fail('notSaved'));
        }
      };

      const confirm = async (phone) => {
        const previous = await store.secret();
        const yes = await mine.page.confirm({ name: phone.name, code: phone.code, previous: previous && !previous.damaged ? previous.project : undefined });
        if (mine.over) return;
        if (!yes) { fail('refused'); return; }
        const now = settings();
        if (!now.enabled || relayAddress(now.serverUrl) !== serverUrl) { fail('cancelled'); return; }
        const rights = { follow: true }; // for now, the phone only looks
        let fourth;
        try { fourth = await mine.desk.accept({ project: target.name, rights, token: tokens.phone }); } catch { fail('expired'); return; }
        await inTurn(async () => {
          const replaced = await store.secret();
          const link = { linkId, serverUrl, project: target, phone: { key: P.encode(phone.phoneKey), name: phone.name }, rights, keys: await P.exportKeys(keys), tokens };
          // Half a link is none, but would be shown as one.
          try { await store.create(link); } catch (error) { await store.destroy().catch(() => {}); throw error; }
          mine.linked = true;
          if (replaced && active?.link.linkId !== replaced.linkId) endLater(replaced);
        });
        await mine.relay.send(fourth).catch(() => {}); // lost: the phone says so, and starts again
        if (!mine.over) mine.page.done(target.name);
        finish();
        await refresh();
      };
    } catch { fail('unreachable'); }
  }

  /** Ends the link, whatever the project it is for. False when there was none. */
  function disable() {
    pairing?.close();
    return inTurn(async () => {
      const secret = await store.secret();
      if (!secret) return false;
      await destroy(secret);
      show(undefined);
      return true;
    });
  }

  function refresh() { return inTurn(update); }

  return {
    windowId,
    refresh,
    enable,
    disable,
    /** « Resume here »: takes the link back from another window. */
    takeOver: () => inTurn(async () => { if (active?.replaced) { await leave(); await update(); } }),
    /** The window closes: the link stays, and is taken up again when the project is opened. */
    dispose() {
      disposed = true;
      pairing?.close();
      for (const timer of later) clearTimeout(timer);
      if (active) { closeSession(active); active.stream.close(); active = undefined; }
    },
  };
}

module.exports = { createCompanion };
