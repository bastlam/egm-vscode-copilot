// EGM Office panel: header, gates as buttons, Goldfish roster and journal, wired to the extension.
(function () {
  'use strict';
  const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
  const post = (message) => (vscode ? vscode.postMessage(message) : window.dispatchEvent(new CustomEvent('egm-office-out', { detail: message })));
  /** To the extension, unless the demo answers it here (see demoAnswers). */
  const send = (message) => (demoAnswers(message) ? undefined : post(message));
  /** The demo being played ({ cancelled, answer }), and the made-up files of the last demo shown. */
  let demoRun = null;
  let demoFiles = null;
  const $ = (id) => document.getElementById(id);
  const LENSES = ['zoom_out', 'inventive_catalyst', 'comprehension', 'design_critic', 'structural', 'style', 'implementation_readiness', 'codebase_details'];
  /** Translator of the interface language, set by the extension's 'config' message (egmOffice.uiLanguage). */
  let t = window.EGMI18n.translator('en');
  /** Name of a Goldfish lens in the interface language, or undefined for an unknown lens. */
  const lensName = (key) => (LENSES.includes(key) ? t(`lens.${key}`) : undefined);
  const scene = new window.EGMScene($('scene'));
  /** Goldfish of the current wave only (emptied when a new wave starts): id -> item. */
  const roster = new Map();
  /** Every finished Goldfish report of the action, kept across waves: path -> item. */
  const reports = new Map();
  /** Documents the Elephant wrote, oldest first: { report, title, turn, deliverable: true }. */
  const deliverables = [];
  let running = false;
  /** The last answer given to the Elephant: a run that ends right after a « pause » answer is paused. */
  let lastAnswer = '';
  /** The action is driven from Copilot Chat: the chat asks the Elephant's questions, not this panel. */
  let askInChat = false;
  /** Question asked in the chat and not answered yet: { question, options, link }. */
  let chatQuestion = null;
  /** Timestamp of the history event being replayed, so the journal shows its original time. */
  let replayTs;

  const clock = (ts) => new Date(ts ?? Date.now()).toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  /** "model X", or both models when the Goldfish do not use the Elephant's. */
  const models = (lead, goldfish) => (!goldfish || goldfish === lead ? t('models.one', { model: lead }) : t('models.both', { lead, goldfish }));
  const seconds = (ms) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.max(1, Math.round(ms / 1000))} s`);

  /** Status pill: a translation key (shown again in the new language when it changes) and its colour. */
  let status = { key: 'p.state.idle', kind: 'idle' };
  function setStatus(key, kind) {
    status = { key, kind };
    const pill = $('status');
    pill.textContent = t(key);
    pill.className = `pill ${kind}`;
  }

  function setRunning(value) {
    running = value;
    $('stop').disabled = !value;
    $('start').disabled = value;
    $('resume').disabled = value;
  }

  /** Text with clickable Markdown file paths (opened in the editor by the extension). */
  function linkify(parent, text) {
    const pattern = /`?((?:[A-Za-z]:)?[\p{L}\p{N}_.\-/\\]+\.md)`?/gu;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      parent.append(text.slice(last, match.index));
      const a = document.createElement('a');
      a.textContent = match[1];
      a.title = t('p.openInEditor');
      a.addEventListener('click', () => send({ type: 'open', path: match[1].trim() }));
      parent.append(a);
      last = match.index + match[0].length;
    }
    parent.append(text.slice(last));
  }

  function log(kind, summary, detail) {
    const li = document.createElement('li');
    li.className = kind;
    const time = document.createElement('time');
    time.textContent = replayTs ? clock(replayTs) : clock();
    if (detail) {
      const box = document.createElement('details');
      const sum = document.createElement('summary');
      sum.append(time, summary);
      const pre = document.createElement('pre');
      linkify(pre, detail);
      box.append(sum, pre);
      li.append(box);
    } else {
      li.append(time);
      linkify(li, summary);
    }
    $('log').append(li);
    li.scrollIntoView({ block: 'nearest' });
  }


  const STAGE_COLORS = { brainstorm: '#b35fe0', 5: '#4f8fe8', 6: '#2fb5a3', 7: '#e0524f', 8: '#4f8fe8', 9: '#5bb34a' };

  function setStage(event) {
    const pill = $('stage');
    stage = event;
    if (!event) { pill.hidden = true; return; }
    pill.hidden = false;
    pill.textContent = t(`stage.${event.stage}`);
    pill.style.setProperty('--stage-color', STAGE_COLORS[event.stage] || 'var(--fg)');
  }

  /** Speech bubble over a Goldfish's desk: findings by severity and the most severe one. */
  function showNote(event) {
    const spot = scene.stationAt(event.key);
    const s = event.summary;
    if (!spot || !s) return;
    const canvas = $('scene');
    const layer = $('notes');
    const scale = canvas.clientWidth / canvas.width;
    const box = layer.getBoundingClientRect();
    const rect = canvas.getBoundingClientRect();
    layer.querySelector(`[data-key="${event.key}"]`)?.remove();
    const note = document.createElement('div');
    note.className = 'note';
    note.dataset.key = event.key;
    note.style.left = `${rect.left - box.left + spot.x * scale}px`;
    note.style.top = `${rect.top - box.top + spot.y * scale}px`;
    note.title = t('p.openReport');
    const counts = document.createElement('div');
    counts.className = 'counts';
    countChips(counts, s);
    if (!counts.childElementCount) counts.textContent = t('p.noFindings');
    const text = document.createElement('div');
    text.textContent = s.excerpt;
    note.append(counts, text);
    note.addEventListener('click', () => showReport(roster.get(event.id) || { key: event.key, report: event.report, summary: event.summary }));
    layer.append(note);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => note.classList.add('fade'), reduce ? 9000 : 8000);
    setTimeout(() => note.remove(), 9000);
  }

  /** One row of the Goldfish list: colour, name (opens the report), state, link to the file. */
  /** State of a Goldfish in the list, in the interface language: at work, retrying, done in…, failed. */
  function stateOf(item) {
    if (item.kind === 'ok') return t('p.finishedIn', { time: seconds(item.ms ?? 0) });
    if (item.kind === 'bad') return t('p.failed');
    return t(item.attempt > 1 ? 'p.newAttempt' : 'p.atWork');
  }

  function rosterRow(item, stateText) {
    const li = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = window.EGMSprites.LENS_COLORS[item.key] || '#8a8f9c';
    const label = `${lensName(item.key) || item.title || item.key}`;
    const readable = item.report && item.kind === 'ok';
    const name = document.createElement(readable ? 'a' : 'span');
    name.className = 'name';
    name.textContent = label;
    name.title = readable ? t('p.readReport', { name: item.report }) : item.title || item.key;
    if (readable) name.addEventListener('click', () => showReport(item));
    const state = document.createElement('span');
    state.className = `state ${item.kind || ''}`;
    state.textContent = stateText ?? stateOf(item);
    const open = document.createElement('span');
    open.className = 'open';
    if (readable) {
      const a = document.createElement('a');
      a.textContent = t('p.file');
      a.title = t('p.openInEditorFile', { path: item.report });
      a.addEventListener('click', () => send({ type: 'open', path: item.report }));
      open.append(a);
    }
    li.append(swatch, name, state, open);
    return li;
  }

  function renderRoster() {
    $('roster').replaceChildren(...[...roster.values()].map((item) => rosterRow(item)));
    $('roster-empty').hidden = roster.size > 0;
    // Earlier waves leave the list but stay readable here, newest first.
    const shown = new Set(roster.values());
    const earlier = [...reports.values()].filter((item) => !shown.has(item)).reverse();
    const wave = (item) => {
      const n = Number(String(item.id ?? '').split('-')[0]);
      return Number.isFinite(n) && n > 0 ? t('p.wave', { n }) : t('p.previousWave');
    };
    $('roster-earlier-list').replaceChildren(...earlier.map((item) => rosterRow(item, wave(item))));
    $('roster-earlier-title').textContent = t('p.earlierReports', { n: earlier.length });
    $('roster-earlier').hidden = earlier.length === 0;
  }

  function hideGate() {
    $('gate').hidden = true;
    $('gate-options').replaceChildren();
    $('gate-form').hidden = true;
  }

  function answer(text, shown) {
    hideGate();
    setStatus('p.state.working', 'run');
    log('ask', t('p.yourAnswer', { text: shown }));
    send({ type: 'answer', text });
  }

  /**
   * Chat-driven action: the question is asked in the chat; the journal notes it, with a link to
   * answer here anyway (for instance when the chat was closed).
   */
  function noteChatQuestion(question, options) {
    const li = document.createElement('li');
    li.className = 'ask';
    const time = document.createElement('time');
    time.textContent = replayTs ? clock(replayTs) : clock();
    li.append(time, t('p.chatQuestion'));
    const link = document.createElement('a');
    link.className = 'read-here';
    link.textContent = t('p.answerHere');
    link.title = t('p.showQuestion');
    link.addEventListener('click', () => { link.remove(); showGate(question, options); });
    li.append(link);
    $('log').append(li);
    li.scrollIntoView({ block: 'nearest' });
    chatQuestion = { question, options, link };
    setStatus('p.state.chatQuestion', 'ask');
  }

  function showGate(question, options) {
    chatQuestion = null;
    $('gate').hidden = false;
    renderMarkdown($('gate-question'), question);
    const box = $('gate-options');
    box.replaceChildren();
    if (options) {
      options.forEach((option, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = index === 0 ? 'primary' : '';
        button.textContent = option;
        button.addEventListener('click', () => answer(`option ${index}: ${option}`, option));
        box.append(button);
      });
      box.querySelector('button')?.focus();
    } else {
      $('gate-form').hidden = false;
      $('gate-text').value = '';
      $('gate-text').focus();
    }
    setStatus('p.state.waiting', 'ask');
  }

  /**
   * Applies one engine event. With `replay` (history of a resumed run) the event only
   * fills the journal and the roster: no animation, no gate, no status change.
   */
  function onEvent(event, replay = false, restoring = false) {
    replayTs = replay || restoring ? event.ts : undefined;
    if (!replay) scene.handle(event);
    else if (event.type === 'goldfish.start') scene.waveStart(event);
    else if (event.type === 'goldfish.end') {
      scene.waveEnd(event);
      if (event.status === 'completed') scene.addMail(event.key);
    } else if (event.type === 'run.end') scene.atWork.clear(); // Goldfish stopped with their run
    else if (event.type === 'deliverable') scene.addLeadMail();
    if (replay && (event.type === 'run.start' || event.type === 'run.end' || event.type === 'gate' || event.type === 'question')) {
      if (event.type === 'run.start') log('lead', event.resumed ? t('p.resumedAction') : t('p.launched', { models: models(event.model, event.goldfishModel) }));
      else if (event.type === 'run.end') log('bad', t('p.interrupted', { status: event.status }));
      else log('ask', event.type === 'gate' ? event.gate.question : event.question);
      replayTs = undefined;
      return;
    }
    switch (event.type) {
      case 'run.start':
        lastAnswer = '';
        setRunning(true);
        setStatus('p.state.working', 'run');
        log('lead', t(event.resumed ? 'p.resumedSession' : 'p.launched', { models: models(event.model, event.goldfishModel) }));
        break;
      case 'lead.turn.start':
        log('lead', t('p.thinking', { turn: event.turn }));
        break;
      case 'lead.turn.end':
        log('lead', t('p.turnDone', { turn: event.turn, time: seconds(event.ms) }), event.output);
        break;
      case 'goldfish.start':
        // A new wave (no Goldfish still at work, not a retry): the list shows only the new ones.
        // Earlier reports stay readable from the desks' envelopes and the journal.
        if (!(event.attempt > 1) && ![...roster.values()].some((item) => !item.kind)) roster.clear();
        roster.set(event.id, { key: event.key, title: event.title, attempt: event.attempt });
        renderRoster();
        break;
      case 'goldfish.end': {
        const item = roster.get(event.id) || { key: event.key };
        item.id = event.id;
        const ok = event.status === 'completed';
        Object.assign(item, { kind: ok ? 'ok' : 'bad', ms: event.ms, report: ok ? event.report : undefined, summary: event.summary });
        roster.set(event.id, item);
        if (ok && event.report) reports.set(event.report, item);
        renderRoster();
        if (!ok) {
          const cause = event.detail === 'timeout' ? t('p.timeout') : /\b(503|429)\b|high demand|overloaded|rate limit/i.test(event.detail || '') ? t('p.modelBusy') : '';
          const next = event.attempt === 1 ? t('p.retrying') : '';
          log('bad', t('p.failure', { lens: lensName(event.key) || event.key, attempt: event.attempt, cause: cause ? `, ${cause}` : '', next }), event.detail);
        }
        if (ok && !replay && !restoring) showNote(event);
        break;
      }
      case 'gate':
        if (askInChat) noteChatQuestion(event.gate.question, event.gate.options);
        else {
          log('ask', event.gate.question);
          showGate(event.gate.question, event.gate.options);
        }
        break;
      case 'question':
        if (askInChat) noteChatQuestion(event.question, null);
        else {
          log('ask', event.question);
          showGate(event.question, null);
        }
        break;
      case 'lead.session.new':
        log('lead', t('p.newSession'));
        break;
      case 'lead.error':
        log('bad', t('p.leadError'), event.detail || t('p.unknown'));
        setStatus('status.failed', 'bad');
        break;
      case 'run.end': {
        hideGate();
        chatQuestion?.link.remove();
        chatQuestion = null;
        setRunning(false);
        const labels = {
          done: ['status.done', 'done'], stopped: ['status.stopped', 'bad'], failed: ['status.failed', 'bad'],
          'max-turns': ['p.state.tooManyTurns', 'bad'], running: ['status.running', 'bad'],
        };
        const paused = event.status === 'done' && /\b(pause|pausa)\b/i.test(lastAnswer);
        const [key, kind] = paused ? ['status.paused', 'ask'] : labels[event.status] || [event.status, 'bad'];
        setStatus(key, kind);
        log(kind === 'bad' ? 'bad' : 'lead', t('p.actionEnd', {
          state: t(key), turns: t.n('turns', event.turns ?? 0), resume: paused || kind === 'bad' ? t('p.resumeHint') : '',
        }));
        break;
      }
      case 'deliverable':
        addDeliverable(event);
        break;
      case 'answer':
        lastAnswer = String(event.answer ?? '');
        break;
      case 'stage':
        setStage(event);
        log('lead', t(`stage.${event.stage}`));
        break;
      case 'chat.start':
        setRunning(true);
        setStatus('p.state.goldfishWorking', 'run');
        log('lead', t('p.chatStart', { count: event.count, engine: event.engine ? `${event.engine}, ` : '', model: event.model }));
        break;
      case 'chat.end':
        setRunning(false);
        setStatus(event.stopped ? 'status.stopped' : 'p.state.sentToChat', event.stopped ? 'bad' : 'done');
        log(event.completed === event.total ? 'lead' : 'bad', t('p.chatEnd', { completed: event.completed, total: event.total }));
        break;
      default:
        break;
    }
    replayTs = undefined;
  }


  /** The Éléphant card: the documents it wrote, newest first, shown only when there is one. */
  function renderLeadFiles() {
    $('lead-files').replaceChildren(...[...deliverables].reverse().map((item) => {
      const li = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = window.EGMSprites.P.gold;
      const name = document.createElement('a');
      name.className = 'name';
      name.textContent = item.title;
      name.title = t('p.readDeliverable', { name: item.report });
      name.addEventListener('click', () => showReport(item));
      const state = document.createElement('span');
      state.className = 'state';
      state.textContent = item.turn ? t('p.turn', { n: item.turn }) : '';
      const open = document.createElement('span');
      open.className = 'open';
      const a = document.createElement('a');
      a.textContent = t('p.file');
      a.title = t('p.openInEditorFile', { path: item.report });
      a.addEventListener('click', () => send({ type: 'open', path: item.report }));
      open.append(a);
      li.append(swatch, name, state, open);
      return li;
    }));
    $('lead-empty').hidden = deliverables.length > 0;
  }

  /** A document the Elephant wrote: listed, logged with a link to read it here, envelope on its desk. */
  function addDeliverable(event) {
    const known = deliverables.findIndex((item) => item.report === event.path);
    if (known >= 0) deliverables.splice(known, 1);
    const item = { report: event.path, title: event.path.split('/').pop(), turn: event.turn, deliverable: true };
    deliverables.push(item);
    renderLeadFiles();
    const li = document.createElement('li');
    li.className = 'lead';
    const time = document.createElement('time');
    time.textContent = replayTs ? clock(replayTs) : clock();
    li.append(time);
    linkify(li, t('p.deliverableWritten', { path: event.path }));
    const read = document.createElement('a');
    read.className = 'read-here';
    read.textContent = t('p.read');
    read.title = t('p.readHere');
    read.addEventListener('click', () => showReport(item));
    li.append(read);
    $('log').append(li);
    li.scrollIntoView({ block: 'nearest' });
  }

  /** Report viewer: asks the extension for a Goldfish report and renders it as Markdown (textContent only). */
  let shownReport = null;

  function spans(parent, list) {
    for (const span of list) {
      if (span.t === 'br') {
        parent.append(document.createElement('br'));
        continue;
      }
      const tag = { b: 'strong', i: 'em', code: 'code' }[span.t];
      const node = tag ? document.createElement(tag) : document.createTextNode(span.v);
      if (tag) node.textContent = span.v;
      if (span.t === 'b') {
        if (/\b(blocker|bloquant)|🔴/i.test(span.v)) node.className = 'sev-b';
        else if (/\b(major|majeur)|🟡/i.test(span.v)) node.className = 'sev-m';
        else if (/\b(nit|mineur)|🟢/i.test(span.v)) node.className = 'sev-n';
      }
      parent.append(node);
    }
  }

  function renderMarkdown(container, text) {
    container.replaceChildren();
    for (const block of window.EGMMarkdown.parse(text)) {
      let node;
      if (block.type === 'h') {
        node = document.createElement(`h${Math.min(5, block.level + 2)}`);
        spans(node, block.spans);
      } else if (block.type === 'ul' || block.type === 'ol') {
        node = document.createElement(block.type);
        for (const item of block.items) {
          const li = document.createElement('li');
          spans(li, item);
          node.append(li);
        }
      } else if (block.type === 'code') {
        node = document.createElement('pre');
        node.textContent = block.text;
      } else if (block.type === 'quote') {
        node = document.createElement('blockquote');
        spans(node, block.spans);
      } else if (block.type === 'table') {
        node = document.createElement('table');
        for (const row of block.rows) {
          const tr = document.createElement('tr');
          for (const cell of row) {
            const td = document.createElement('td');
            spans(td, cell);
            tr.append(td);
          }
          node.append(tr);
        }
      } else {
        node = document.createElement('p');
        spans(node, block.spans);
      }
      container.append(node);
    }
  }

  function countChips(parent, s) {
    parent.replaceChildren();
    if (!s) return;
    for (const [cls, n, key] of [['b', s.blocker, 'sev.blocker'], ['m', s.major, 'sev.major'], ['n', s.nit, 'sev.nit']]) {
      if (!n) continue;
      const chip = document.createElement('span');
      chip.className = cls;
      chip.textContent = t.n(key, n);
      parent.append(chip);
    }
  }

  /** Buttons to switch between the Elephant's documents, shown above one of them. */
  function renderFiles(item) {
    const box = $('report-files');
    box.replaceChildren();
    box.hidden = !item.deliverable || deliverables.length < 2;
    if (box.hidden) return;
    for (const other of deliverables) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = other.title;
      button.title = other.report;
      button.setAttribute('aria-current', String(other.report === item.report));
      button.addEventListener('click', () => showReport(other));
      box.append(button);
    }
  }

  function showReport(item) {
    if (!item || !item.report) return;
    shownReport = item;
    if (item.deliverable) scene.markLeadRead();
    else scene.markRead(item.key);
    renderFiles(item);
    const title = item.deliverable ? t('p.deliverableHeading', { title: item.title }) : t('p.findingsHeading', { lens: lensName(item.key) || item.title || item.key });
    $('report-title').textContent = title;
    countChips($('report-counts'), item.summary);
    $('report-body').textContent = t('p.loading');
    if ($('report').hidden) reportReturn = document.activeElement;
    $('report').hidden = false;
    $('report').scrollTop = 0;
    $('report-close').focus();
    send({ type: 'read', path: item.report, title, summary: item.summary });
  }

  /** Element focused before the viewer opened, focused again when it closes. */
  let reportReturn = null;

  function closeReport() {
    const open = !$('report').hidden;
    $('report').hidden = true;
    shownReport = null;
    if (open && reportReturn && document.contains(reportReturn)) reportReturn.focus();
    reportReturn = null;
  }

  /** The newest finished report of a lens (a lens can run in several waves). */
  function reportOf(key) {
    return [...reports.values()].reverse().find((item) => item.key === key);
  }

  $('report-close').addEventListener('click', closeReport);
  $('report-editor').addEventListener('click', () => shownReport && send({ type: 'open', path: shownReport.report }));
  /** What a click at this page point would open: a Goldfish report or the Elephant's newest document. */
  function pointOf(e) {
    const canvas = $('scene');
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * canvas.width / rect.width, y: (e.clientY - rect.top) * canvas.height / rect.height };
  }
  function itemAt(e) {
    const { x, y } = pointOf(e);
    if (scene.leadAtPoint(x, y)) return deliverables.at(-1);
    const key = scene.stationAtPoint(x, y);
    // Only a desk with an envelope (latest wave) opens its report.
    return key && scene.mail.has(key) ? reportOf(key) : undefined;
  }
  /** The dunce is drawn over the desks: a click on it pokes it instead of opening a report. */
  function onDunce(e) {
    const { x, y } = pointOf(e);
    return scene.dunceAtPoint(x, y);
  }
  $('scene').addEventListener('click', (e) => {
    if (onDunce(e)) {
      scene.pokeDunce();
      return;
    }
    const item = itemAt(e);
    if (item) showReport(item);
  });
  $('scene').addEventListener('mousemove', (e) => {
    const canvas = $('scene');
    const dunce = onDunce(e);
    const item = dunce ? undefined : itemAt(e);
    canvas.classList.toggle('clickable', dunce || !!item);
    canvas.title = dunce ? t('p.dunce') : !item ? '' : item.deliverable ? t('p.readDeliverable', { name: item.title }) : t('p.readReport', { name: lensName(item.key) || item.key });
  });

  /** Help page: commands, characters, lights and settings. */
  function toggleHelp(open) {
    const help = $('help');
    const show = open ?? help.hidden;
    help.hidden = !show;
    $('help-open').setAttribute('aria-expanded', String(show));
    if (show) {
      help.scrollIntoView({ block: 'start', behavior: 'smooth' });
      $('help-close').focus();
    } else {
      $('help-open').focus();
    }
  }
  /** The header line of the action shown, kept to be written again in another language. */
  let meta = null;
  /** The stage shown, kept for the same reason. */
  let stage = null;
  const metaText = (data) => `${data.project} · ${data.workflow}${data.engine ? ` · ${data.engine}` : ''} · ${models(data.model, data.goldfishModel)}${data.language ? ` · ${t('p.language', { language: data.language })}` : ''}`;

  /** Static text of the page (data-i18n attributes) and the help, in the interface language. */
  function applyLanguage() {
    document.documentElement.lang = t.lang;
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    for (const node of document.querySelectorAll('[data-i18n-title]')) node.title = t(node.dataset.i18nTitle);
    for (const node of document.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
    for (const node of document.querySelectorAll('[data-i18n-aria-label]')) node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
    // Our own static help (no outside text): headings, lists and tables.
    for (const node of document.querySelectorAll('[data-i18n-html]')) node.innerHTML = t(node.dataset.i18nHtml);
    for (const key of LENSES) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = window.EGMSprites.LENS_COLORS[key];
      li.append(dot, lensName(key));
      $('help-lenses').append(li);
    }
    setStatus(status.key, status.kind);
    if (stage) setStage(stage);
    if (meta) $('meta').textContent = metaText(meta);
    renderRoster();
    renderLeadFiles();
  }
  $('help-open').addEventListener('click', () => toggleHelp());
  $('help-close').addEventListener('click', () => toggleHelp(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('report').hidden) closeReport();
    else if (!$('help').hidden) toggleHelp(false);
  });

  $('start').addEventListener('click', () => send({ type: 'start' }));
  $('resume').addEventListener('click', () => send({ type: 'resume' }));
  $('demo')?.addEventListener('click', () => send({ type: 'demo' }));
  $('stop').addEventListener('click', () => { send({ type: 'stop' }); setStatus('p.state.stopping', 'bad'); });
  $('gate-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('gate-text').value.trim();
    if (text) answer(text, text);
  });
  $('gate-text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('gate-form').requestSubmit();
  });

  /**
   * Plays a demo (window.EGMDemo): the same events as a real action, timed here, with made-up
   * reports. Nothing reaches the extension, so no model runs and no token is spent.
   */
  function playDemo(name) {
    stopDemo();
    const demo = window.EGMDemo.demo(name, t.lang);
    const me = { cancelled: false, answer: null };
    demoRun = me;
    receive(demo.reset);
    demoFiles = demo.files;
    (async () => {
      for (const step of demo.steps) {
        if (step.waitAnswer) {
          await new Promise((resolve) => { me.answer = resolve; });
          me.answer = null;
        } else {
          await new Promise((resolve) => setTimeout(resolve, step[0]));
        }
        if (me.cancelled) return;
        if (!step.waitAnswer) receive({ type: 'event', event: { ts: Date.now(), ...step[1] } });
      }
      if (demoRun === me) demoRun = null;
    })();
  }

  /** Ends the demo being played; `status` (stopped) shows it ended like a real action would. */
  function stopDemo(status) {
    if (!demoRun) return;
    demoRun.cancelled = true;
    demoRun.answer?.();
    demoRun = null;
    if (status) receive({ type: 'event', event: { type: 'run.end', status, turns: 0 } });
  }

  /** True when the demo handles a panel message itself (answers, its reports, stop). */
  function demoAnswers(message) {
    const own = demoFiles && typeof message.path === 'string' && Object.hasOwn(demoFiles, message.path);
    if (message.type === 'read' && own) {
      const text = demoFiles[message.path];
      setTimeout(() => receive({ type: 'report', path: message.path, found: true, text, summary: message.summary }), 50);
      return true;
    }
    if (message.type === 'open' && own) return true; // made-up file: nothing to open in the editor
    if (!demoRun) return false;
    if (message.type === 'answer') {
      receive({ type: 'event', event: { type: 'answer', answer: message.text } });
      demoRun.answer?.();
      return true;
    }
    if (message.type === 'stop') {
      stopDemo('stopped');
      return true;
    }
    if (message.type === 'start' || message.type === 'resume') stopDemo();
    return false;
  }

  /** Applies one message from the extension; `restoring` replays a panel closed and opened again. */
  function receive(data, restoring = false) {
    if (data.type === 'reset') {
      askInChat = !!data.askInChat;
      chatQuestion = null;
      roster.clear();
      reports.clear();
      deliverables.length = 0;
      renderLeadFiles();
      renderRoster();
      hideGate();
      $('log').replaceChildren();
      $('notes').replaceChildren();
      closeReport();
      setStage(null);
      scene.reset();
      $('action').textContent = `EGM Office — ${data.action}`;
      meta = data;
      $('meta').removeAttribute('data-i18n');
      $('meta').textContent = metaText(data);
      setStatus('p.state.starting', 'run');
      setRunning(true);
    } else if (data.type === 'history' && Array.isArray(data.events)) {
      for (const event of data.events) onEvent(event, true);
      log('lead', t('p.resumeSeparator'));
    } else if (data.type === 'report') {
      if (shownReport && shownReport.report === data.path) {
        // Counted again from the file: a report from an older version may have been miscounted.
        if (data.summary && !shownReport.deliverable) countChips($('report-counts'), data.summary);
        if (data.found && data.text) renderMarkdown($('report-body'), data.text);
        else $('report-body').textContent = t('p.notFound');
      }
    } else if (data.type === 'seen' && typeof data.path === 'string') {
      // A report read before the panel was closed: its envelope is open again. Order matters:
      // a report that arrived after this reading comes later in the replay and seals it again.
      const goldfish = reports.get(data.path);
      if (goldfish) scene.markRead(goldfish.key);
      else if (deliverables.some((item) => item.report === data.path)) scene.markLeadRead();
    } else if (data.type === 'config') {
      // egmOffice.fontSize: base text size of the panel, every other size follows it.
      const size = Number(data.fontSize);
      if (Number.isFinite(size) && size >= 8 && size <= 32) document.documentElement.style.setProperty('--fs', `${size}px`);
      // egmOffice.theme: decor of the room (unknown names keep the classic office).
      if (data.theme) window.EGMSprites.setTheme(data.theme);
      if (data.lang && data.lang !== t.lang) {
        t = window.EGMI18n.translator(data.lang);
        applyLanguage();
      }
    } else if (data.type === 'answered') {
      // Answered from the Copilot Chat: close the gate shown here, or the pending chat question.
      if (!$('gate').hidden || chatQuestion) {
        chatQuestion?.link.remove();
        chatQuestion = null;
        hideGate();
        setStatus('p.state.working', 'run');
        log('ask', t('p.yourChatAnswer', { text: String(data.text ?? '').replace(/^option \d+: /, '') }));
      }
    } else if (data.type === 'event') {
      onEvent(data.event, false, restoring);
    } else if (data.type === 'restore' && Array.isArray(data.messages)) {
      for (const item of data.messages) receive(item, true);
      // Lets the walks finish at once: Goldfish at their desks, or gone when their wave is over.
      scene.advance(10_000);
      if (!data.running) setRunning(false);
    }
  }

  window.addEventListener('message', (message) => {
    const data = message.data || {};
    if (data.type === 'demo') return playDemo(data.name);
    // A real action (or the last one, restored) replaces the demo.
    if (['reset', 'restore', 'history'].includes(data.type)) { stopDemo(); demoFiles = null; }
    return receive(data);
  });

  applyLanguage();
  send({ type: 'ready' });
  window.EGMPanel = { onEvent, scene };
}());
