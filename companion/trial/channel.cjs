// The stand-in for the computer's side of the companion's channel: SSE read with fetch one way, POST the
// other way. Tells whether something on the network blocks, holds or cuts it. See README.md.
'use strict';

const { createHash, randomBytes, randomUUID } = require('node:crypto');

const LABELS = { ok: 'OK', warn: 'ATTENTION', fail: 'ÉCHEC' };

/** The server's address, or an error: https only, http for this computer (as the companion will ask). */
function serverUrl(text) {
  const url = new URL(String(text).trim());
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('Adresse en https:// attendue (http:// seulement pour localhost).');
  if (url.username || url.password || url.search || url.hash) throw new Error('Adresse seule attendue, sans identifiants ni paramètres.');
  return url.href.replace(/\/+$/, '');
}

/**
 * `minutes`: how long the stream is watched. `scale` shortens every other time (tests only).
 * Returns { steps: [{ name, status, detail }], verdict }, without the address nor the token.
 */
async function runTrial({ url, token, minutes = 10, scale = 1, signal, onStep = () => {} }) {
  const base = serverUrl(url);
  const host = new URL(base).hostname;
  const headers = { Authorization: `Bearer ${token}` };
  const steps = [];
  const step = (name, status, detail) => { const s = { name, status, detail }; steps.push(s); onStep(s); return status; };
  const clean = (text) => String(text).replaceAll(token, '<jeton>').replaceAll(host, '<serveur>');
  const why = (e) => clean(e?.name === 'TimeoutError' ? 'délai dépassé' : e?.cause?.code ?? e?.cause?.message ?? e?.message ?? e);
  const s = (n) => n * 1000 * scale;
  const shown = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
  const sleep = (ms) => new Promise((done) => {
    const timer = setTimeout(end, ms);
    function end() { clearTimeout(timer); signal?.removeEventListener('abort', end); done(); }
    if (signal?.aborted) end(); else signal?.addEventListener('abort', end);
  });
  const limit = (ms, more) => AbortSignal.any([AbortSignal.timeout(Math.ceil(ms)), signal, more].filter(Boolean));
  const get = (path, ms) => fetch(base + path, { headers, signal: limit(ms), cache: 'no-store', redirect: 'manual' });
  const up = async (channel, id, body) => {
    const res = await fetch(`${base}/up?ch=${channel}&id=${id}`, {
      method: 'POST', body, headers: { ...headers, 'Content-Type': 'application/octet-stream' }, signal: limit(s(30)), redirect: 'manual',
    });
    if (!res.ok) throw new Error(`réponse ${res.status}`);
    return res.json();
  };

  /** Reads one stream until it ends: { close, ended } ; `ended` gives why, or null when we closed it. */
  function stream(channel, every, onEvent) {
    const mine = new AbortController();
    const ended = (async () => {
      try {
        const res = await fetch(`${base}/stream?ch=${channel}&every=${every}`, {
          headers: { ...headers, Accept: 'text/event-stream' }, cache: 'no-store', redirect: 'manual',
          signal: AbortSignal.any([mine.signal, signal].filter(Boolean)),
        });
        if (!res.ok || !/^text\/event-stream/.test(res.headers.get('content-type') ?? '')) {
          await res.body?.cancel();
          return `réponse ${res.status}, ${res.headers.get('content-type') ?? 'sans type'}`;
        }
        const decoder = new TextDecoder();
        let text = '';
        for await (const part of res.body) {
          text += decoder.decode(part, { stream: true });
          for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
            const block = text.slice(0, at);
            text = text.slice(at + 2);
            const type = /^event: (.+)$/m.exec(block)?.[1];
            const data = /^data: (.+)$/m.exec(block)?.[1];
            if (type && data) onEvent(type, JSON.parse(data));
          }
        }
        return 'flux terminé par le réseau ou le serveur';
      } catch (e) {
        return mine.signal.aborted || signal?.aborted ? null : why(e);
      }
    })();
    return { ended, close: () => { mine.abort(); return ended; } };
  }

  const done = (verdict) => ({ steps, verdict: signal?.aborted ? 'Essai interrompu : résultats partiels.' : verdict });

  // 1. The server answers, and it is this one: a proxy's page is not.
  try {
    const from = performance.now();
    const res = await get('/health', s(20));
    const body = await res.json().catch(() => null);
    if (body?.trial !== 'egm-channel') {
      step('Serveur joint', 'fail', `réponse ${res.status} qui ne vient pas du serveur d'essai (page d'un proxy, d'un portail ou d'un autre service)`);
      return done('Serveur non joint : le reste n\'a pas été essayé.');
    }
    step('Serveur joint', 'ok', `${shown(performance.now() - from)} ; relais déclarés : ${body.forwarded}${body.via ? ', en-tête Via présent' : ''}`);
  } catch (e) {
    step('Serveur joint', 'fail', why(e));
    return done('Serveur non joint : le reste n\'a pas été essayé.');
  }

  // 2. The stream arrives as it is written, not all at once; the answers to our POSTs come back through it.
  const EVERY = 1;
  const COUNT = 10;
  const channel = randomUUID();
  const ticks = [];
  const echoes = new Map();
  let hello = null;
  const opened = performance.now();
  const first = stream(channel, EVERY * scale, (type, data) => {
    if (type === 'hello') hello = performance.now() - opened;
    if (type === 'tick') ticks.push(performance.now());
    if (type === 'echo') echoes.set(data.id, performance.now());
  });
  let cut;
  void first.ended.then((reason) => { cut = reason; });
  await sleep(s(EVERY * COUNT + 2));
  const spread = ticks.length > 1 ? ticks.at(-1) - ticks[0] : 0;
  let live = 'fail';
  if (cut) step('Flux immédiat', 'fail', `coupé : ${cut}`);
  else if (hello === null) step('Flux immédiat', 'fail', `rien reçu en ${shown(s(EVERY * COUNT + 2))} : flux bloqué ou retenu`);
  else if (ticks.length < COUNT - 2 || spread < s(EVERY) * (ticks.length - 1) * 0.7) step('Flux immédiat', 'fail', `messages retenus puis livrés en bloc (${ticks.length} reçus sur ${COUNT})`);
  else live = step('Flux immédiat', hello > s(3) ? 'warn' : 'ok', `ouvert en ${shown(hello)}, ${ticks.length} messages au fil de l'eau`);

  if (live !== 'fail' && !signal?.aborted) {
    try {
      const trips = [];
      for (let i = 0; i < 10; i += 1) {
        const from = performance.now();
        await up(channel, `e${i}`, '{"type":"answer"}');
        for (let wait = 0; !echoes.has(`e${i}`) && wait < 100; wait += 1) await sleep(50 * scale);
        if (!echoes.has(`e${i}`)) throw new Error(`message ${i + 1} envoyé mais jamais revenu par le flux`);
        trips.push(echoes.get(`e${i}`) - from);
      }
      trips.sort((a, b) => a - b);
      step('Aller-retour', trips[5] > 2000 ? 'warn' : 'ok', `médiane ${shown(trips[5])}, maximum ${shown(trips[9])}`);
    } catch (e) { step('Aller-retour', 'fail', why(e)); }
  }
  // Random bytes: what an encrypted report looks like to a filter.
  if (!signal?.aborted) {
    try {
      const body = randomBytes(300 * 1024);
      const from = performance.now();
      const res = await fetch(`${base}/up?ch=${channel}&id=big`, { method: 'POST', body, headers: { ...headers, 'Content-Type': 'application/octet-stream' }, signal: limit(s(60)), redirect: 'manual' });
      const got = await res.json().catch(() => ({}));
      const same = got.sha256 === createHash('sha256').update(body).digest('hex');
      step('Envoi de 300 Ko chiffrés', same ? 'ok' : 'fail', same ? shown(performance.now() - from) : `réponse ${res.status}, contenu refusé ou modifié`);
    } catch (e) { step('Envoi de 300 Ko chiffrés', 'fail', why(e)); }
  }
  await first.close();
  if (signal?.aborted) return done('');

  // 3. At the same time: a held request (the fallback), a silent stream, and a stream with a beat.
  const poll = (async () => {
    try {
      const res = await get(`/poll?wait=${25 * scale}`, s(45));
      const body = await res.json().catch(() => null);
      return step('Requête tenue 25 s (repli)', body?.polled ? 'ok' : 'fail', body?.polled ? 'réponse reçue' : `réponse ${res.status}`);
    } catch (e) { return signal?.aborted ? 'fail' : step('Requête tenue 25 s (repli)', 'fail', why(e)); }
  })();
  const silent = live === 'fail' ? 'fail' : (async () => {
    let heard = false;
    let end;
    const quiet = stream(randomUUID(), 120 * scale, (type) => { if (type === 'tick') heard = true; });
    void quiet.ended.then((reason) => { end = reason; });
    const from = performance.now();
    while (!heard && end === undefined && performance.now() - from < s(130)) await sleep(s(0.5));
    const after = performance.now() - from;
    await quiet.close();
    if (signal?.aborted) return 'fail';
    return heard ? step('Flux muet 2 min', 'ok', 'resté ouvert')
      : step('Flux muet 2 min', 'warn', end ? `coupé après ${shown(after)} de silence : le battement est nécessaire` : 'ouvert en apparence, mais plus rien n\'arrive : le battement est nécessaire');
  })();
  const steady = live === 'fail' ? 'fail' : (async () => {
    const until = performance.now() + minutes * 60_000;
    const cuts = [];
    let beats = 0;
    let lost = 0; // tries in a row that heard nothing
    while (performance.now() < until && !signal?.aborted && lost < 5) {
      let last = performance.now();
      let heard = false;
      let end;
      const one = stream(randomUUID(), 15 * scale, (type) => { heard = true; last = performance.now(); if (type === 'tick') beats += 1; });
      void one.ended.then((reason) => { end = reason; });
      while (performance.now() < until && end === undefined && !signal?.aborted && performance.now() - last < s(40)) await sleep(s(0.5));
      if (end === undefined) {
        await one.close();
        if (performance.now() >= until || signal?.aborted) break;
        end = 'silence de 40 s';
      }
      cuts.push(end);
      lost = heard ? 0 : lost + 1;
      await sleep(s(2));
    }
    if (signal?.aborted) return 'fail';
    const name = `Flux avec battement, ${String(minutes).replace('.', ',')} min`;
    if (lost >= 5) return step(name, 'fail', `perdu, cinq reconnexions sans réponse (${cuts.at(-1)})`);
    if (cuts.length) return step(name, 'warn', `${cuts.length} coupure(s), reconnecté ensuite ; dernière cause : ${cuts.at(-1)}`);
    return step(name, beats ? 'ok' : 'fail', beats ? `aucune coupure, ${beats} battements` : 'aucun battement reçu');
  })();
  const [held, , long] = await Promise.all([poll, silent, steady]);

  const failed = steps.some((x) => x.status === 'fail' && x.name !== 'Requête tenue 25 s (repli)');
  if (live === 'fail') return done(held === 'ok' ? 'SSE inutilisable sur ce réseau ; les requêtes tenues passent et peuvent servir de repli.' : 'SSE inutilisable sur ce réseau, et le repli par requêtes tenues ne passe pas non plus.');
  if (failed || long === 'fail') return done('Le flux s\'ouvre, mais au moins un point échoue : à examiner avant de retenir SSE + POST.');
  return done(long === 'warn' ? 'SSE + POST utilisable, avec des coupures : la reconnexion est indispensable.' : 'SSE + POST convient sur ce réseau.');
}

/** The report to paste: neither the address nor the token. */
function report({ steps, verdict }, where) {
  return ['# Essai du canal du compagnon', '', `- Lancé depuis : ${where}`, `- Date : ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, '',
    '| Contrôle | Résultat | Détail |', '| --- | --- | --- |',
    ...steps.map((x) => `| ${x.name} | ${LABELS[x.status]} | ${x.detail.replace(/[|\r\n]+/g, ' ')} |`), '', `**${verdict}**`, ''].join('\n');
}

module.exports = { runTrial, report, serverUrl, LABELS };

if (require.main === module) {
  const [url, minutes] = process.argv.slice(2);
  const token = process.env.TRIAL_TOKEN;
  if (!url || !token) {
    console.error('TRIAL_TOKEN=<jeton> node channel.cjs https://serveur [minutes]');
    process.exitCode = 2;
  } else {
    runTrial({ url, token, minutes: Number(minutes) || 10, onStep: (x) => console.error(`${LABELS[x.status]}  ${x.name} : ${x.detail}`) })
      .then((result) => console.log(`\n${report(result, `Node ${process.versions.node}, hors de VS Code`)}`))
      .catch((e) => { console.error(e.message); process.exitCode = 1; });
  }
}
