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
  // Lenses started in Mode: BRAINSTORM (goldfish.start `mode`): several cover another angle there
  // than their name says (codebase_details: observability…), named by that angle (`lens.bs.*`).
  const brainstormLenses = new Set();
  const brainstormName = (key) => (t(`lens.bs.${key}`) !== `lens.bs.${key}` ? t(`lens.bs.${key}`) : undefined);
  const lensName = (key) => (LENSES.includes(key) ? (brainstormLenses.has(key) && brainstormName(key)) || t(`lens.${key}`) : undefined);
  const scene = new window.EGMScene($('scene'));
  /** The vector drawing of the room, over the pixel art (egmOffice.renderer). */
  const vector = window.EGMVector.attach(scene, $('scene'), $('now-icon'));
  /** Goldfish of the current wave only (emptied when a new wave starts): id -> item. */
  const roster = new Map();
  /** Every finished Goldfish report of the action, kept across waves: path -> item. */
  const reports = new Map();
  /** Documents the Elephant wrote, oldest first: { report, title, turn, deliverable: true }. */
  const deliverables = [];
  /** The document the action starts from (a draft's brief), read-only: { report, title, source: true }. */
  let sourceDoc = null;
  /** The document the action works on (a review's), read-only here: { report, title, source: true, target: true }. */
  let targetDoc = null;
  /** The Elephant's documents from earlier actions and the design documents (extension: earlierDocuments). */
  let earlierDocs = [];
  /** The documents prepared to ask someone's opinion in this action, newest first (extension: opinionDocuments). */
  let opinionDocs = [];
  /** The action shown has a folder: a document can be added even before the first one. */
  let opinionsOpen = false;
  /** The questionnaire just created, whose context is asked for once it is shown. */
  let firstQuestion = '';
  let running = false;
  /** The last answer given to the Elephant: a run that ends right after a « pause » answer is paused. */
  let lastAnswer = '';
  /** The Elephant's last message: opening on a pause (« The review is paused… »), it paused the run too. */
  let lastOutput = '';
  const { PAUSE_ANSWER, PAUSE_SAID, REPORT_NAME, SEVERITY_STARTS } = window.EGMRecognise;
  /** The « What next? » card shown (see showNext), or null. */
  let nextCard = null;
  /** The welcome of a project without any action yet is shown (see showWelcome). */
  let welcoming = false;
  /** The settings of the card #settings (settingsMessage), or null while the extension sent none. */
  let settings = null;
  /** The latest action ended paused (« pause » in its last answer): resuming it is the next step. */
  let endedPaused = false;
  /**
   * The dunce's help during a question of the Elephant (docs/designs/egm-office-aide-etude.md).
   * `extension`: the extension answers the help messages (not yet: only the demo does);
   * `entries`: this question's conversation ({ who: 'you' | 'dunce' | 'bad', text });
   * `previous`: the last conversation of the action, which « Resume » continues;
   * `resume`: the next message continues `previous`; `asked`: questions shown in this action.
   */
  // extension: a real action offers the help (reset's `help`); file: where the conversation is written.
  const help = { extension: false, open: false, entries: [], previous: null, resume: false, busy: false, since: 0, id: 0, asked: 0, question: '', options: null, file: '' };
  /** A colleague's opinion on the question asked now: its document (`file`), and what to check in it. */
  const opinion = { open: false, busy: false, since: 0, id: 0, file: '', checks: null, heading: '', error: '' };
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

  /**
   * What the action consumed: the `usage` events summed for the Elephant and for the Goldfish,
   * and the last account limit reported (Claude Code). Shown as a pill, the detail in its tooltip.
   */
  const usage = { lead: null, goldfish: null, limit: null };
  const addUsage = (a, b) => {
    if (!a) return { ...b };
    const sum = { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, cachedTokens: a.cachedTokens + b.cachedTokens };
    for (const key of ['premiumRequests', 'aiCredits', 'costUsd']) {
      if (a[key] !== undefined || b[key] !== undefined) sum[key] = (a[key] ?? 0) + (b[key] ?? 0);
    }
    return sum;
  };
  const amount = (n, digits = 0) => new Intl.NumberFormat(t.locale, { notation: n >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: n >= 10_000 ? 1 : digits }).format(n);

  function renderUsage() {
    const pill = $('usage');
    const total = usage.lead && usage.goldfish ? addUsage(usage.lead, usage.goldfish) : usage.lead || usage.goldfish;
    // The account limit only while an action runs: once it ends (or before a resumed one reports
    // again) it is no longer current.
    const limit = running ? usage.limit : null;
    if (!total && !limit) {
      if (!pill.hidden) { pill.hidden = true; fitLog(); }
      return;
    }
    const parts = [];
    if (total) {
      parts.push(t('usage.tokens', { n: amount(total.inputTokens + total.outputTokens) }));
      if (total.premiumRequests !== undefined) parts.push(t('usage.requests', { n: amount(total.premiumRequests, 1) }));
      if (total.aiCredits !== undefined) parts.push(t('usage.credits', { n: amount(total.aiCredits, 2) }));
      if (total.costUsd !== undefined) parts.push(t('usage.cost', { n: amount(total.costUsd, 2) }));
    }
    const lines = [t('usage.title')];
    for (const who of ['lead', 'goldfish']) {
      const u = usage[who];
      if (u) lines.push(t('usage.line', { who: t(`usage.${who}`), input: amount(u.inputTokens), cached: amount(u.cachedTokens), output: amount(u.outputTokens) }));
    }
    let kind = '';
    if (limit) {
      // A status or limit name this version does not know is shown as the CLI gives it.
      const known = (key, value) => (t(key) === key ? value : t(key));
      const state = [known(`usage.limit.${limit.status}`, limit.status)];
      if (typeof limit.utilization === 'number') state.push(t('usage.limitUsed', { pct: `${Math.round(limit.utilization * 100)} %` }));
      if (typeof limit.resetsAt === 'number') state.push(t('usage.limitReset', { time: new Date(limit.resetsAt).toLocaleString(t.locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }) }));
      const name = limit.kind ? known(`usage.kind.${limit.kind}`, limit.kind) : '';
      const line = (text) => t('usage.limit', { kind: name, state: text }).replace(/\s{2,}/g, ' ').trim();
      lines.push(line(state.join(', ')));
      if (limit.status !== 'allowed') {
        // The pill keeps it short: the state and the share used; the reset time is in the tooltip.
        const pct = typeof limit.utilization === 'number' ? ` (${Math.round(limit.utilization * 100)} %)` : '';
        parts.push(line(`${state[0]}${pct}`));
        kind = limit.status === 'rejected' ? 'bad' : 'ask';
      }
    }
    pill.textContent = parts.join(' · ');
    pill.title = lines.join('\n');
    pill.className = `usage-pill${kind ? ` ${kind}` : ''}`;
    // Shown at the bottom of the panel: the journal leaves it room (body padding, see office.css).
    if (pill.hidden) { pill.hidden = false; fitLog(); }
  }

  function onUsage(event, replay = false) {
    if (event.usage) usage[event.who === 'goldfish' ? 'goldfish' : 'lead'] = addUsage(usage[event.who === 'goldfish' ? 'goldfish' : 'lead'], event.usage);
    // The limit of an earlier part (history of a resumed action) is out of date: not kept.
    if (event.limit && !replay) usage.limit = event.limit;
    renderUsage();
  }

  function setRunning(value) {
    running = value;
    $('stop').disabled = !value;
    $('start').disabled = value;
    $('resume').disabled = value;
    renderApproval();
    renderVersion();
    renderUsage();
  }

  /**
   * The footer's right side: the running version and, when the last check found a newer one, a
   * link that installs it (see updateFromPanel in extension.cjs), disabled during an action.
   */
  const versionInfo = { version: '', update: undefined };
  function renderVersion() {
    $('version').textContent = versionInfo.version ? t('p.version', { version: versionInfo.version }) : '';
    const link = $('update-link');
    link.hidden = !versionInfo.update;
    if (!versionInfo.update) return;
    link.textContent = t('p.update', { version: versionInfo.update });
    link.disabled = running;
    link.title = t(running ? 'p.updateBusy' : 'p.updateTitle', { version: versionInfo.update });
  }
  $('update-link').addEventListener('click', () => { if (!running) send({ type: 'update' }); });

  // The Elephant's commands waiting for the person (Claude Code, Copilot CLI or Codex CLI with egmOffice.elephantCommands =
  // ask, see OfficeRun.answerApproval): the first one is shown, nothing runs without « Allow ».
  const approvals = [];
  const approvalText = (item) => {
    const input = item.input || {};
    return typeof input.command === 'string' ? input.command : JSON.stringify(input, null, 2);
  };
  /** What else the person should know of a command: its folder when it is not the project's, its other options. */
  const approvalDetails = (item) => {
    const { command, description, cwd, unsandboxed, ...rest } = item.input || {};
    if (typeof command !== 'string') return []; // all of it is in approvalText
    const value = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
    return [...(unsandboxed ? [t('p.approvalUnsandboxed')] : []), ...(cwd ? [t('p.approvalFolder', { folder: value(cwd) })] : []), ...Object.entries(rest).map(([k, v]) => `${k}: ${value(v)}`)];
  };
  /** Past this many characters, a command is folded in the journal, its beginning in the entry. */
  const COMMAND_SHOWN = 100;
  /**
   * A command of the Elephant in the journal: its beginning in the entry, and the whole command
   * in a fold below when it has several lines (a script, a here-string) or one long line (a
   * PowerShell script on one line), as events.jsonl keeps it.
   */
  function logCommand(kind, key, item) {
    const text = [approvalText(item).replace(/\s+$/, ''), ...approvalDetails(item)].join('\n');
    const first = text.split('\n')[0];
    const shown = first.length > COMMAND_SHOWN ? first.slice(0, COMMAND_SHOWN).replace(/\s+$/, '') : first;
    const folded = shown !== text;
    log(kind, t(key, { command: folded ? `${shown} …` : text }), folded ? text : undefined);
  }
  /** The request on screen, the one a click answers; its buttons wait a little. */
  let shownApproval;
  let approvalTimer;
  const APPROVAL_WAIT_MS = 700;
  const approvalButtons = ['approval-allow', 'approval-always', 'approval-deny'].map($);
  function renderApproval() {
    const item = running ? approvals[0] : undefined;
    $('approval').hidden = !item;
    if (item?.id !== shownApproval) {
      // Another command takes its place: neither the click nor the words meant for the last one count.
      shownApproval = item?.id;
      $('approval-text').value = '';
      clearTimeout(approvalTimer);
      for (const button of approvalButtons) button.disabled = true;
      approvalTimer = setTimeout(() => { for (const button of approvalButtons) button.disabled = false; }, APPROVAL_WAIT_MS);
    }
    if (!item) return;
    setLogRoomy(false);
    const input = item.input || {};
    const what = String(input.description || (typeof input.command === 'string' ? '' : t('p.approvalTool', { tool: item.tool })));
    $('approval-what').textContent = what;
    $('approval-what').hidden = !what;
    $('approval-command').textContent = approvalText(item);
    const details = approvalDetails(item);
    $('approval-details').textContent = details.join('\n');
    $('approval-details').hidden = !details.length;
    const hint = typeof input.command === 'string' && input.cwd ? 'html.approvalHintFolder' : 'html.approvalHint';
    $('approval-hint').dataset.i18n = hint;
    $('approval-hint').textContent = t(hint);
    $('approval-queue').textContent = approvals.length > 1 ? t('p.approvalQueue', { n: approvals.length - 1 }) : '';
    setStatus('p.state.waiting', 'ask');
  }
  function answerApproval(event, allow, always = false) {
    if (event.detail > 1) return;
    const item = approvals.find((one) => one.id === shownApproval);
    if (!item) return;
    send({ type: 'approval', id: item.id, allow, always, message: allow ? '' : $('approval-text').value.trim() });
    // « Always allow »: the engine allows the commands already waiting too, and says so (approval.done).
    approvals.splice(approvals.indexOf(item), 1);
    if (!approvals.length) setStatus('p.state.working', 'run');
    renderApproval();
  }
  function dropApproval(id) {
    const at = approvals.findIndex((item) => item.id === id);
    if (at >= 0) approvals.splice(at, 1);
    // Settled without a click here (a reopened panel replays the action): nothing waits any more,
    // unless a question does.
    if (at >= 0 && !approvals.length && $('gate').hidden && status.key === 'p.state.waiting') setStatus('p.state.working', 'run');
    renderApproval();
  }
  $('approval-allow').addEventListener('click', (event) => answerApproval(event, true));
  $('approval-deny').addEventListener('click', (event) => answerApproval(event, false));
  $('approval-always').addEventListener('click', (event) => answerApproval(event, true, true));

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
    appendLog(li);
    return li;
  }

  /**
   * A new line at the end of the journal. The journal follows it only when it was at its end:
   * scrolled up to read earlier lines, it stays there (a run can add a line every few seconds).
   * Only the journal scrolls, never the panel around it.
   */
  function appendLog(li) {
    const list = $('log');
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    list.append(li);
    if (atEnd) list.scrollTop = list.scrollHeight;
  }

  /**
   * Live activity: what the Elephant does in each turn and each Goldfish in each attempt
   * (thoughts, tools, results, messages), received from the extension and kept in memory only.
   * It unfolds under its journal line (the Elephant's turn) or its row in the Goldfish list.
   * `liveKeys`: the turns and reviews still under way; `activityViews`: the blocks shown, by key;
   * `openFish`: the Goldfish unfolded in the list (kept when the list is drawn again).
   */
  const activity = new Map();
  const liveKeys = new Set();
  const activityViews = new Map();
  const openFish = new Set();
  const ACTIVITY_PER_KEY = 2000;
  const leadKey = (turn) => `lead:${turn}`;
  const fishKey = (id, attempt) => `fish:${id}:${attempt ?? 1}`;
  const activityKey = (item) => (item.who === 'lead' ? leadKey(item.turn) : fishKey(item.id, item.attempt));

  function addActivity(items) {
    for (const item of items) {
      if (!item || typeof item.text !== 'string' || !['thought', 'text', 'tool', 'output'].includes(item.kind)) continue;
      const key = activityKey(item);
      const first = !activity.has(key);
      const list = activity.get(key) ?? [];
      list.push(item);
      if (list.length > ACTIVITY_PER_KEY) list.splice(0, list.length - ACTIVITY_PER_KEY);
      activity.set(key, list);
      // The Elephant's posture in the office (reading, writing…): live items only, not a replay.
      if (item.who === 'lead' && (!item.ts || Date.now() - item.ts < 30_000)) scene.leadActivity(item);
      // A Goldfish's too, at its desk (reading, the web, thinking…).
      if (item.who === 'goldfish' && (!item.ts || Date.now() - item.ts < 30_000)) scene.fishActivity(item);
      const view = activityViews.get(key);
      if (view && document.contains(view.box)) appendActivity(view, item);
      else if (view) activityViews.delete(key);
      // A Goldfish's « see » link shows once it has something to show.
      if (first && item.who === 'goldfish') renderRoster();
    }
  }

  function activityRow(item) {
    const li = document.createElement('li');
    li.className = item.kind + (item.error ? ' bad' : '');
    const kind = document.createElement('span');
    kind.className = 'act-kind';
    kind.textContent = item.kind === 'tool' && item.tool ? item.tool : t(`p.act.${item.error ? 'error' : item.kind}`);
    let body;
    if (item.kind === 'output' && item.text) {
      // Results can be long: folded, their size in the summary.
      body = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = t.n('p.act.lines', item.text.split('\n').length);
      const pre = document.createElement('pre');
      pre.textContent = item.text;
      body.append(summary, pre);
    } else {
      body = document.createElement('p');
      body.className = 'act-text';
      body.textContent = item.text || t('p.act.empty');
    }
    li.append(kind, body);
    return li;
  }

  /** The block that shows a key's activity, filled with what is already known. */
  function activityBlock(key) {
    const box = document.createElement('div');
    box.className = 'activity-box';
    const note = document.createElement('p');
    note.className = 'activity-note';
    const empty = document.createElement('p');
    empty.className = 'activity-empty';
    const list = document.createElement('ol');
    list.className = 'activity-list';
    box.append(note, empty, list);
    const view = { key, box, note, empty, list };
    activityViews.set(key, view);
    fillActivity(view);
    return box;
  }

  function fillActivity(view) {
    view.note.textContent = t('p.activityNote');
    view.list.replaceChildren(...(activity.get(view.key) ?? []).map(activityRow));
    renderActivityState(view);
    view.box.scrollTop = view.box.scrollHeight;
  }

  /** « Nothing yet » while the agent starts, « nothing in memory » once it is over. */
  function renderActivityState(view) {
    const empty = !(activity.get(view.key)?.length);
    view.empty.hidden = !empty;
    view.empty.textContent = t(liveKeys.has(view.key) ? 'p.activityWaiting' : 'p.activityNone');
  }

  function refreshActivityStates() {
    for (const [key, view] of activityViews) {
      if (document.contains(view.box)) renderActivityState(view);
      else activityViews.delete(key);
    }
  }

  /** A new line in a block; it follows the newest lines unless scrolled up. */
  function appendActivity(view, item) {
    const box = view.box;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    // What scrolls around an unfolded block (the journal for the Elephant, the column of files
    // and Goldfish for a Goldfish): the block grows with each line (up to its own height), and
    // that list, at its end before, stays there instead of cutting the block.
    const outer = box.parentElement?.closest('#log, .stack');
    const outerAtBottom = outer && outer.scrollHeight - outer.scrollTop - outer.clientHeight < 40;
    view.list.append(activityRow(item));
    renderActivityState(view);
    if (atBottom) box.scrollTop = box.scrollHeight;
    if (outerAtBottom) outer.scrollTop = outer.scrollHeight;
  }

  /** The journal line of an Elephant's turn: it unfolds into what the Elephant is doing. */
  function logTurn(turn) {
    const key = leadKey(turn);
    const li = document.createElement('li');
    li.className = 'lead';
    const time = document.createElement('time');
    time.textContent = replayTs ? clock(replayTs) : clock();
    const details = document.createElement('details');
    details.className = 'activity-details';
    const summary = document.createElement('summary');
    summary.title = t('p.activityLinkTitle');
    const hint = document.createElement('span');
    hint.className = 'live-hint';
    hint.textContent = t('p.activitySee');
    summary.append(time, t('p.thinking', { turn }), hint);
    const box = activityBlock(key);
    details.append(summary, box);
    // Unfolded: shown at its newest lines, once laid out (scrolled before, the webview could
    // leave the block blank), and its own layer rebuilt as the journal's is (repaintLog).
    details.addEventListener('toggle', () => {
      if (!details.open) return;
      requestAnimationFrame(() => {
        box.scrollTop = box.scrollHeight;
        repaintLog();
      });
    });
    li.append(details);
    appendLog(li);
    return li;
  }


  const STAGE_COLORS = { brainstorm: '#b35fe0', 5: '#4f8fe8', 6: '#2fb5a3', 7: '#e0524f', 8: '#4f8fe8', 9: '#5bb34a' };

  /** The EGM stage the Elephant announced (a review's 5 to 9, a brainstorm): shown in the frieze. */
  function setStage(event) {
    stage = event;
    renderFlow();
  }

  /**
   * The frieze of EGM's path in the bar (sent by the extension, see flow.cjs; the demo sends its
   * own): brainstorm, draft, review, resolve, each done (its document a click away), not done in
   * EGM Office, current, next or to do. Under it: the review's stage (dots and name), the
   * document the current step works from, or the next step (prepared by « What next? »).
   */
  let flow = null;
  const FLOW_WORKFLOW = { brainstorm: 'egm-brainstorm', draft: 'egm-draft', review: 'egm-review', resolve: 'egm-resolve' };
  const FLOW_COLORS = { brainstorm: STAGE_COLORS.brainstorm, draft: '#4f8fe8', review: '#4f8fe8', resolve: '#5bb34a' };
  const fileName = (rel) => String(rel).split('/').pop();
  function openFlowDoc(rel) {
    const own = deliverables.find((item) => item.report === rel);
    showReport(own ?? { report: rel, title: fileName(rel), earlier: true });
  }
  function renderFlow() {
    const nav = $('flow');
    nav.replaceChildren();
    nav.hidden = !flow?.steps;
    if (!flow?.steps) return;
    const current = flow.steps.find((step) => step.state === 'current');
    const next = flow.steps.find((step) => step.state === 'next');
    // The review's stage, as the Elephant announces it (other workflows may name stages too).
    const reviewStage = current?.key === 'review' && /^[5-9]$/.test(String(stage?.stage ?? '')) ? Number(stage.stage) : null;
    nav.style.setProperty('--step-color', reviewStage ? STAGE_COLORS[reviewStage] : current ? FLOW_COLORS[current.key] : next ? 'var(--accent)' : 'var(--ok)');
    const list = document.createElement('ol');
    for (const step of flow.steps) {
      const li = document.createElement('li');
      li.className = step.state;
      const dot = document.createElement('span');
      dot.className = 'flow-dot';
      if (step.state === 'done') dot.textContent = '✓';
      const label = document.createElement('span');
      label.className = 'flow-name';
      const title = t(`action.${FLOW_WORKFLOW[step.key]}.label`);
      label.textContent = step === current && reviewStage ? `${title} ${reviewStage}/9` : title;
      li.append(dot, label);
      const tips = [title];
      const opens = !!step.doc && (step.exists ?? step.state === 'done');
      if (step.state === 'done' && step.doc) tips.push(opens ? t('flow.open', { file: step.doc }) : step.doc);
      else if (step.state === 'skipped') tips.push(step.doc ? t(opens ? 'flow.existingOpen' : 'flow.existing', { file: step.doc }) : t('flow.notHere'));
      else if (step.doc) tips.push(opens ? t('flow.open', { file: step.doc }) : step.doc);
      li.title = tips.join('\n');
      // A click opens the step's document when it is in the project (`exists`, checked by the
      // extension), done here or elsewhere; without it (the demo), only a step done here does.
      if (opens) {
        li.dataset.doc = step.doc;
        li.addEventListener('click', () => openFlowDoc(step.doc));
      }
      list.append(li);
    }
    nav.append(list);
    const sub = document.createElement('div');
    sub.className = 'flow-sub';
    const text = (value) => {
      const span = document.createElement('span');
      span.className = 'flow-label';
      span.textContent = value;
      span.title = value;
      sub.append(span);
    };
    if (reviewStage) {
      const pips = document.createElement('span');
      pips.className = 'flow-pips';
      for (let n = 5; n <= 9; n++) {
        const pip = document.createElement('i');
        pip.className = n < reviewStage ? 'past' : n === reviewStage ? 'here' : '';
        pip.title = t(`stage.${n}`);
        pips.append(pip);
      }
      sub.append(pips);
      text(t(`stage.${reviewStage}`).replace(/^[^—]*—\s*/, ''));
    } else if (current) {
      // What the current step works from: the brief of a draft, the design of a review, the report of a resolve.
      const from = { draft: 'brainstorm', review: 'draft', resolve: 'review' }[current.key];
      const doc = flow.steps.find((step) => step.key === from)?.doc;
      if (doc) text(t('flow.from', { file: fileName(doc) }));
    } else if (next) {
      // The « What next? » card prepares it: the frieze only says which step it is.
      text(t('flow.nextStep', { step: t(`action.${FLOW_WORKFLOW[next.key]}.label`) }));
    } else text(t('flow.done'));
    if (sub.childElementCount) nav.append(sub);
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
    // Its live activity, while it works and afterwards (as long as the panel keeps it): unfolds
    // under its row.
    const key = item.id ? fishKey(item.id, item.attempt) : null;
    const watchable = key && (liveKeys.has(key) || activity.has(key));
    if (watchable) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'link-button live-link';
      toggle.textContent = t(openFish.has(key) ? 'p.activityHide' : 'p.activityLink');
      toggle.title = t('p.activityLinkTitle');
      toggle.setAttribute('aria-expanded', String(openFish.has(key)));
      toggle.addEventListener('click', () => {
        if (openFish.has(key)) openFish.delete(key);
        else openFish.add(key);
        renderRoster();
        // As in the journal: shown at its newest lines once laid out, its layer rebuilt.
        const view = activityViews.get(key);
        if (view) requestAnimationFrame(() => {
          view.box.scrollTop = view.box.scrollHeight;
          repaintNode($('roster'));
        });
      });
      open.append(toggle);
    }
    li.append(swatch, name, state, open);
    if (watchable && openFish.has(key)) li.append(activityBlock(key));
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

  /**
   * « More room » for the Elephant's questions: the Elephant, Goldfish and journal blocks fold
   * into their titles while a question is shown (CSS: body.roomy), the office stays in view. Kept
   * for the next questions (and the next openings of the panel) until unfolded.
   */
  // Height of the enlarged question's answer box (0: automatic), see applyAnswerH().
  const ANSWER_MIN = 80;
  let answerH = Number(vscode?.getState()?.answerH) || 0;
  /** The frame « More room » enlarges: the Elephant's question, or the text an action asks for. */
  function roomyFrame() {
    return !$('gate').hidden ? $('gate') : !$('ask').hidden ? $('ask') : null;
  }
  function setRoomy(on) {
    document.body.classList.toggle('roomy', on);
    for (const [id, onTitle] of [['gate-room', 'html.roomyOnTitle'], ['ask-room', 'html.roomyAskOnTitle']]) {
      const button = $(id);
      button.setAttribute('aria-pressed', String(on));
      // An icon (enlarge / reduce, CSS on aria-pressed): the words go to the tooltip and screen readers.
      button.dataset.i18nAriaLabel = on ? 'html.roomyOff' : 'html.roomyOn';
      button.dataset.i18nTitle = on ? 'html.roomyOffTitle' : onTitle;
      button.setAttribute('aria-label', t(button.dataset.i18nAriaLabel));
      button.title = t(button.dataset.i18nTitle);
    }
    vscode?.setState({ ...(vscode.getState() || {}), roomy: on });
    fitRoom();
  }
  for (const id of ['gate-room', 'ask-room']) $(id).addEventListener('click', () => setRoomy(!document.body.classList.contains('roomy')));
  setRoomy(vscode?.getState()?.roomy === true);
  // A folded block's title unfolds them all.
  for (const card of document.querySelectorAll('.columns .card')) {
    card.addEventListener('click', () => {
      if (document.body.classList.contains('roomy') && roomyFrame()) setRoomy(false);
    });
  }

  function hideGate() {
    closeHelper();
    resetOpinion();
    $('gate').hidden = true;
    $('gate-options').replaceChildren();
    $('gate-form').hidden = true;
    renderReportQuestion();
  }

  /** The Elephant's question waiting for an answer, or null. */
  function pendingQuestion() {
    return !$('gate').hidden && help.question ? { question: help.question, options: help.options } : null;
  }

  /**
   * Over one of the Elephant's documents in the viewer, the question it is waiting on: the person
   * reads the document with what the Elephant asks in mind (comments, answer). « Answer » closes
   * the viewer and goes to the question.
   */
  function renderReportQuestion() {
    fitAnswers();
    const box = $('report-question');
    const pending = shownReport?.deliverable ? pendingQuestion() : null;
    box.hidden = !pending;
    if (!pending) return;
    renderMarkdown($('report-question-text'), pending.question);
    const list = $('report-question-options');
    list.replaceChildren(...(pending.options || []).map((option) => {
      const li = document.createElement('li');
      li.textContent = option;
      return li;
    }));
    list.hidden = !pending.options?.length;
  }

  /** The option a click sends (blue, focused); the others say a click selects them. */
  function selectOption(button) {
    if (!button) return;
    for (const other of button.parentElement.children) {
      const chosen = other === button;
      other.classList.toggle('primary', chosen);
      other.dataset.i18nTitle = chosen ? 'html.optionSend' : 'html.optionSelect';
      other.title = t(other.dataset.i18nTitle);
    }
    button.focus();
  }
  /**
   * A button that acts on a press and release at the same place on the screen, not only on the
   * browser's click: in VS Code, the first press in the panel can move the page under the pointer
   * (the panel becoming active), and the browser then drops the click. Keyboard (Enter, Space)
   * still goes through the click; a press taken on its release is not taken again by its click.
   */
  let pressed = null;
  function pressable(button, act) {
    let takenAt = -Infinity;
    const take = (at) => {
      if (!button.isConnected) return;
      takenAt = at;
      act();
    };
    button.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && e.isPrimary) pressed = { take, x: e.screenX, y: e.screenY, at: e.timeStamp };
    });
    button.addEventListener('click', (e) => {
      if (e.detail > 0 && e.timeStamp - takenAt < 1000) return; // the same press, already taken
      take(e.timeStamp);
    });
  }
  // On the screen, not in the page: a page that moved between press and release still counts.
  window.addEventListener('pointerup', (e) => {
    const press = pressed;
    pressed = null;
    if (!press || e.button !== 0) return;
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) > 8 || e.timeStamp - press.at > 2000) return;
    press.take(e.timeStamp);
  }, true);

  function answer(text, shown) {
    // The help's conversation stays in the journal and can be resumed at the next question.
    if (help.entries.some((e) => e.who === 'dunce')) {
      help.previous = help.entries.slice();
      const logged = t.n('p.helperLogged', help.entries.filter((e) => e.who === 'you').length);
      log('dunce-help', help.file ? `${logged} · ${help.file}` : logged);
    }
    hideGate();
    setStatus('p.state.working', 'run');
    log('ask', t('p.yourAnswer', { text: shown }));
    send({ type: 'answer', text });
  }

  /**
   * The Elephant's question. With options, each is a button; the text box below stays for a free
   * answer (EGM's « write-in »), or for a precision sent along with the option clicked.
   */
  /**
   * `question`: what the Elephant asks (Willy's help and the document viewer recall it);
   * `message`: its whole message when it has one (open questions), shown in full in the box.
   */
  function showGate(question, options, message) {
    closeHelper();
    resetOpinion();
    Object.assign(help, { entries: [], resume: false, question, options, asked: help.asked + 1, file: '' });
    $('gate-helper').hidden = !helpAvailable();
    $('gate-opinion').hidden = !helpAvailable();
    $('gate').hidden = false;
    setLogRoomy(false);
    renderMarkdown($('gate-question'), message || question);
    $('gate-question').scrollTop = 0;
    const box = $('gate-options');
    box.replaceChildren();
    $('gate-form').hidden = false;
    $('gate-text').value = '';
    fitSend();
    $('gate-text').dataset.i18nPlaceholder = options ? 'html.freeAnswer' : 'html.yourAnswer';
    $('gate-text').placeholder = t($('gate-text').dataset.i18nPlaceholder);
    if (options) {
      options.forEach((option, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = index === 0 ? 'primary' : '';
        button.textContent = option;
        // Shown once text is typed: the click sends the option with that text.
        const plus = document.createElement('span');
        plus.className = 'gate-plus';
        plus.dataset.i18n = 'html.plusText';
        plus.textContent = t('html.plusText');
        button.append(plus);
        // Two steps, so that no answer leaves by mistake: a click on another option selects it
        // (blue), a click on the selected one sends it.
        pressable(button, () => {
          if (!button.classList.contains('primary')) {
            selectOption(button);
            return;
          }
          const extra = $('gate-text').value.trim();
          if (extra) answer(`option ${index}: ${option}\n${extra}`, `${option} — ${extra}`);
          else answer(`option ${index}: ${option}`, option);
        });
        box.append(button);
      });
      selectOption(box.querySelector('button'));
    } else {
      $('gate-text').focus();
    }
    fitSend();
    keepLogEnd(fitGate);
    fitRoom();
    setStatus('p.state.waiting', 'ask');
    renderReportQuestion();
  }

  /**
   * Applies one engine event. With `replay` (history of a resumed run) the event only
   * fills the journal and the roster: no animation, no gate, no status change.
   */
  function onEvent(event, replay = false, restoring = false) {
    replayTs = replay || restoring ? event.ts : undefined;
    // A reopened panel (restoring) replays the end of an action without its party.
    if (!replay) scene.handle(event, undefined, { restoring });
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
        lastOutput = '';
        setRunning(true);
        setStatus('p.state.working', 'run');
        log('lead', t(event.resumed ? 'p.resumedSession' : 'p.launched', { models: models(event.model, event.goldfishModel) }));
        break;
      case 'lead.turn.start': {
        // Not for the turns of an earlier part (history): their activity was never kept.
        if (replay) log('lead', t('p.thinking', { turn: event.turn }));
        else {
          liveKeys.add(leadKey(event.turn));
          logTurn(event.turn);
        }
        break;
      }
      case 'lead.turn.end':
        lastOutput = String(event.output ?? '');
        liveKeys.delete(leadKey(event.turn));
        refreshActivityStates();
        log('lead', t('p.turnDone', { turn: event.turn, time: seconds(event.ms) }), event.output);
        break;
      case 'goldfish.start':
        // A new wave (no Goldfish still at work, not a retry): the list shows only the new ones.
        // Earlier reports stay readable from the desks' envelopes and the journal.
        if (!(event.attempt > 1) && ![...roster.values()].some((item) => !item.kind)) roster.clear();
        if (event.mode === 'brainstorm') brainstormLenses.add(event.key);
        else brainstormLenses.delete(event.key);
        roster.set(event.id, { id: event.id, key: event.key, title: event.title, attempt: event.attempt });
        if (!replay) liveKeys.add(fishKey(event.id, event.attempt));
        renderRoster();
        break;
      case 'goldfish.end': {
        const item = roster.get(event.id) || { key: event.key };
        item.id = event.id;
        liveKeys.delete(fishKey(event.id, event.attempt));
        refreshActivityStates();
        const ok = event.status === 'completed';
        Object.assign(item, { kind: ok ? 'ok' : 'bad', ms: event.ms, report: ok ? event.report : undefined, summary: event.summary });
        roster.set(event.id, item);
        if (ok && event.report) reports.set(event.report, item);
        renderRoster();
        if (!ok && event.attempt === 0) {
          // Its dispatch file could not be read (the Elephant left the JSON broken): the Elephant is told and fixes it.
          log('bad', t('p.unreadableDispatch', { lens: lensName(event.key) || event.key }), event.detail);
        } else if (!ok) {
          const cause = event.detail === 'timeout' ? t('p.timeout') : /\b(503|429)\b|high demand|overloaded|rate limit/i.test(event.detail || '') ? t('p.modelBusy') : '';
          const next = event.attempt === 1 ? t('p.retrying') : '';
          log('bad', t('p.failure', { lens: lensName(event.key) || event.key, attempt: event.attempt, cause: cause ? `, ${cause}` : '', next }), event.detail);
        }
        if (ok && !replay && !restoring) showNote(event);
        break;
      }
      case 'gate':
        log('ask', event.gate.question);
        // What the Elephant wrote before its choice (why it asks), above the question.
        showGate(event.gate.question, event.gate.options, event.gate.context ? `${event.gate.context}\n\n**${event.gate.question}**` : undefined);
        break;
      case 'question':
        log('ask', event.question);
        showGate(event.question, null, event.message);
        break;
      case 'lead.session.new':
        log('lead', t('p.newSession'));
        break;
      case 'lead.error':
        log('bad', t('p.leadError'), event.detail || t('p.unknown'));
        setStatus('status.failed', 'bad');
        break;
      case 'approval':
        // Allowed for the whole action: the command runs at once, the journal says which.
        if (event.auto) {
          logCommand('lead', 'p.approvalAuto', event);
          break;
        }
        logCommand('ask', 'p.approvalAsked', event);
        // The history of a resumed action: nobody waits for that answer any more.
        if (replay) break;
        if (!approvals.some((item) => item.id === event.id)) approvals.push(event);
        renderApproval();
        break;
      case 'approval.done':
        dropApproval(event.id);
        if (event.auto) break;
        log(event.allow ? 'lead' : 'bad', t(event.stopped ? 'p.approvalDropped' : event.always ? 'p.approvalAlways' : event.allow ? 'p.approvalAllowed' : 'p.approvalRefused'));
        break;
      case 'run.end': {
        approvals.length = 0;
        renderApproval();
        hideGate();
        // Nothing works any more: the activity windows say so.
        liveKeys.clear();
        refreshActivityStates();
        setRunning(false);
        const labels = {
          done: ['status.done', 'done'], stopped: ['status.stopped', 'bad'], failed: ['status.failed', 'bad'],
          'max-turns': ['p.state.tooManyTurns', 'bad'], running: ['status.running', 'bad'],
        };
        const paused = event.status === 'done' && (PAUSE_ANSWER.test(lastAnswer) || PAUSE_SAID.test(lastOutput.trim()));
        endedPaused = paused;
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
      case 'model':
        // The model behind the alias (or auto), once the CLI says it; again if it changes.
        if (resolved[event.who] === event.model) break;
        resolved[event.who] = event.model;
        log('lead', t(event.who === 'goldfish' ? 'p.modelGoldfish' : 'p.modelLead', {
          model: event.model, asked: event.requested && event.requested !== event.model ? t('p.modelAsked', { requested: event.requested }) : '',
        }));
        if (meta) $('meta').textContent = metaText(meta);
        break;
      case 'usage':
        onUsage(event, replay);
        break;
      case 'source': {
        const doc = { report: event.path, title: event.path.split('/').pop(), source: true, ...(event.role === 'target' ? { target: true } : {}) };
        if (doc.target) targetDoc = doc;
        else sourceDoc = doc;
        renderLeadFiles();
        break;
      }
        break;
      case 'answer':
        lastAnswer = String(event.answer ?? '');
        break;
      case 'stage':
        setStage(event);
        log('lead', t(`stage.${event.stage}`));
        break;
      default:
        break;
    }
    replayTs = undefined;
  }


  /**
   * The Éléphant card: first the document the action works on (a review's target), then the
   * documents it wrote, newest first, then the one the action starts from (a draft's brief); the
   * first and the last read-only. A target the Elephant wrote shows as its document.
   */
  function renderLeadFiles() {
    const items = [...deliverables].reverse();
    const written = (doc) => deliverables.some((item) => item.report === doc.report);
    if (targetDoc && !written(targetDoc)) items.unshift(targetDoc);
    if (sourceDoc && !written(sourceDoc)) items.push(sourceDoc);
    $('lead-files').replaceChildren(...items.map(leadItem));
    // The same list under the icon that stands for the office while a question is enlarged.
    $('now-files').replaceChildren(...items.map(leadItem));
    $('now-files').hidden = items.length === 0;
    $('lead-empty').hidden = items.length > 0;
    renderEarlierDocs(items);
    // « My answer is in comments » names the latest document the Elephant wrote: none, no link.
    $('gate-comments').hidden = deliverables.length === 0;
  }

  /** One line of the Elephant's documents: its name (read it here), its state, « file » (open it). */
  function leadItem(item) {
    const li = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = window.EGMSprites.P.gold;
    const name = document.createElement('a');
    name.className = 'name';
    name.textContent = item.title;
    name.title = t(item.target ? 'p.readTarget' : item.source ? 'p.readSource' : 'p.readDeliverable', { name: item.report });
    name.addEventListener('click', () => showReport(item));
    const state = document.createElement('span');
    state.className = 'state';
    state.textContent = item.target ? t('p.target') : item.source ? t('p.source') : item.turn ? t('p.turn', { n: item.turn }) : '';
    if (item.source) {
      li.className = 'source';
      swatch.style.background = 'transparent';
      swatch.style.border = `1px solid ${window.EGMSprites.P.gold}`;
    }
    const open = document.createElement('span');
    open.className = 'open';
    const a = document.createElement('a');
    a.textContent = t('p.file');
    a.title = t('p.openInEditorFile', { path: item.report });
    a.addEventListener('click', () => send({ type: 'open', path: item.report }));
    open.append(a);
    li.append(swatch, name, state, open);
    return li;
  }

  /** Under the action's own documents, folded: those of earlier actions, not listed above. */
  function renderEarlierDocs(shownItems) {
    const mine = new Set(shownItems.map((item) => item.report));
    const items = earlierDocs.filter((item) => !mine.has(item.report));
    const day = (ms) => (ms ? new Date(ms).toLocaleDateString(t.locale, { day: 'numeric', month: 'short' }) : '');
    $('lead-earlier-list').replaceChildren(...items.map((item) => {
      const li = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = window.EGMSprites.P.gold;
      swatch.style.opacity = '0.5';
      const name = document.createElement('a');
      name.className = 'name';
      name.textContent = item.title;
      name.title = t('p.readDeliverable', { name: item.report });
      name.addEventListener('click', () => showReport({ report: item.report, title: item.title, earlier: true }));
      const state = document.createElement('span');
      state.className = 'state';
      state.textContent = [item.action, day(item.mtime)].filter(Boolean).join(' · ');
      state.title = item.report;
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
    $('lead-earlier-title').textContent = t('p.earlierDocs', { n: items.length });
    $('lead-earlier').hidden = items.length === 0;
  }

  /** Under the Goldfish: the documents prepared for someone's opinion, named by their question. */
  function renderOpinionDocs() {
    const today = new Date().toDateString();
    const when = (ms) => {
      const date = new Date(ms);
      const time = date.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
      return date.toDateString() === today ? time : `${date.toLocaleDateString(t.locale, { day: 'numeric', month: 'short' })} ${time}`;
    };
    $('opinions-list').replaceChildren(...opinionDocs.map((item) => {
      const li = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = 'var(--link)';
      const name = document.createElement('a');
      name.className = 'name';
      // What the person asked for first: several documents can be about the same question.
      name.textContent = [item.note, item.question].filter(Boolean).join(' — ') || item.title || fileName(item.report);
      if (item.received) name.textContent = `${item.name ? t('p.opinionFrom', { name: item.name }) : t('p.opinionReceived')} — ${name.textContent}`;
      name.title = [item.question, item.note, item.report].filter(Boolean).join('\n');
      name.addEventListener('click', () => showReport({ report: item.report, title: fileName(item.report), earlier: true }));
      const state = document.createElement('span');
      state.className = 'state';
      state.textContent = item.mtime ? when(item.mtime) : '';
      const open = document.createElement('span');
      open.className = 'open';
      const a = document.createElement('a');
      a.textContent = t('p.file');
      a.title = t('p.openInEditorFile', { path: item.report });
      a.addEventListener('click', () => send({ type: 'open', path: item.report }));
      const remove = document.createElement('a');
      remove.textContent = '✕';
      remove.title = t('p.opinionDelete');
      remove.setAttribute('role', 'button');
      remove.setAttribute('aria-label', `${t('p.opinionDelete')} — ${name.textContent}`);
      remove.addEventListener('click', () => {
        if (shownReport?.report === item.report) closeReport();
        send({ type: 'opinion.delete', path: item.report });
      });
      open.append(a, ' ', remove);
      li.append(swatch, name, state, open);
      return li;
    }));
    $('opinions-card').hidden = !opinionsOpen && opinionDocs.length === 0;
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
    appendLog(li);
  }

  /** Report viewer: asks the extension for a Goldfish report and renders it as Markdown (textContent only). */
  let shownReport = null;

  function spans(parent, list) {
    for (const span of list) {
      if (span.t === 'br') {
        parent.append(document.createElement('br'));
        continue;
      }
      const tag = { b: 'strong', i: 'em', code: 'code', comment: 'span' }[span.t];
      const node = tag ? document.createElement(tag) : document.createTextNode(span.v);
      if (tag) node.textContent = span.v;
      if (span.t === 'comment') node.className = 'md-comment-inline';
      if (span.t === 'b') {
        const [level] = SEVERITY_STARTS.find(([, pattern]) => pattern.test(span.v)) ?? [];
        if (level) node.className = `sev-${level[0]}`;
      }
      parent.append(node);
    }
  }

  /**
   * Markdown into `container`. With `editable` (the viewer), every block and list item keeps its
   * source lines (data-start, data-end) so a comment can be added under it, and the comments left
   * in the file get Edit and Delete buttons.
   */
  function renderMarkdown(container, text, editable = false) {
    container.replaceChildren();
    if (editable) container.egmLines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
    for (const block of window.EGMMarkdown.parse(text)) {
      let node;
      if (block.type === 'comment') {
        node = document.createElement('div');
        node.className = 'md-comment';
        const body = document.createElement('span');
        body.className = 'md-comment-text';
        body.textContent = block.text;
        node.append(body);
        if (editable) node.append(commentTools(container, block));
      } else if (block.type === 'h') {
        node = document.createElement(`h${Math.min(5, block.level + 2)}`);
        spans(node, block.spans);
      } else if (block.type === 'ul' || block.type === 'ol') {
        node = document.createElement(block.type);
        if (block.type === 'ol' && block.first > 1) node.start = block.first;
        block.items.forEach((item, index) => {
          const li = document.createElement('li');
          spans(li, item);
          if (editable) Object.assign(li.dataset, { start: block.lines[index].start, end: block.lines[index].end });
          node.append(li);
        });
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
      if (editable) Object.assign(node.dataset, { start: block.start, end: block.end });
      container.append(node);
    }
  }

  /** Edit and Delete for a comment shown in the viewer (Delete asks once more before acting). */
  function commentTools(container, block) {
    const tools = document.createElement('span');
    tools.className = 'md-comment-tools';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = t('p.commentEdit');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = t('p.commentDelete');
    const expect = () => container.egmLines.slice(block.start, block.end + 1).join('\n');
    edit.addEventListener('click', () => {
      const node = tools.parentElement;
      openCommentEditor(node, block.text, (text) => sendComment({ action: 'edit', start: block.start, end: block.end, expect: expect(), text }), true);
    });
    remove.addEventListener('click', () => {
      if (remove.dataset.confirm !== '1') {
        remove.dataset.confirm = '1';
        remove.textContent = t('p.commentDeleteConfirm');
        remove.classList.add('danger');
        setTimeout(() => { remove.dataset.confirm = ''; remove.textContent = t('p.commentDelete'); remove.classList.remove('danger'); }, 4000);
        return;
      }
      sendComment({ action: 'delete', start: block.start, end: block.end, expect: expect() });
    });
    tools.append(edit, remove);
    return tools;
  }

  /**
   * A small form to write a comment: under `anchor` (a new comment), or in place of the comment
   * `anchor` (`replace`). Ctrl+Enter saves, Esc cancels.
   */
  function openCommentEditor(anchor, initial, save, replace = false) {
    closeCommentEditor();
    hideCommentBubble();
    const form = document.createElement('form');
    form.className = 'comment-editor';
    const area = document.createElement('textarea');
    area.rows = 3;
    area.placeholder = t('p.commentPlaceholder');
    area.value = initial || '';
    const row = document.createElement('div');
    row.className = 'comment-editor-buttons';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = 'primary';
    ok.textContent = t('p.commentSave');
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = t('p.commentCancel');
    row.append(ok, cancel);
    form.append(area, row);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!area.value.trim()) return;
      ok.disabled = true;
      ok.textContent = t('p.commentSaving');
      save(area.value);
    });
    cancel.addEventListener('click', closeCommentEditor);
    area.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeCommentEditor(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit();
    });
    if (replace) {
      anchor.hidden = true;
      form.egmReplaced = anchor;
    }
    if (anchor.tagName === 'LI') anchor.append(form);
    else anchor.after(form);
    area.focus();
  }

  function closeCommentEditor() {
    const form = $('report-body').querySelector('.comment-editor');
    if (!form) return;
    if (form.egmReplaced) form.egmReplaced.hidden = false;
    form.remove();
  }

  /** Sends a comment change for the file shown; the extension writes it and sends the file back. */
  function sendComment(op) {
    if (!shownReport) return;
    send({ type: 'comment', path: shownReport.report, title: $('report-title').textContent, summary: shownReport.summary, ...op });
  }

  /** The block (or list item) of the viewer where the selection ends: the comment goes under it. */
  function selectedBlock() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
    const range = selection.getRangeAt(0);
    const body = $('report-body');
    if (!body.contains(range.commonAncestorContainer)) return null;
    let node = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
    // A selection ending at the very start of a block really ends in the block before it.
    if (range.endOffset === 0 && node !== body && node.closest('[data-end]') && range.startContainer !== range.endContainer) {
      const block = node.closest('[data-end]');
      node = block.previousElementSibling || block;
    }
    const block = node?.closest?.('li[data-end], [data-end]');
    return block && body.contains(block) ? { block, rect: range.getBoundingClientRect() } : null;
  }

  function hideCommentBubble() {
    $('comment-add').hidden = true;
  }

  /** The « Comment » bubble beside a selection in the viewer. */
  function placeCommentBubble() {
    const bubble = $('comment-add');
    const found = !$('report').hidden && !$('report-body').querySelector('.comment-editor') && selectedBlock();
    if (!found) { hideCommentBubble(); return; }
    bubble.hidden = false;
    const { rect } = found;
    const width = bubble.offsetWidth;
    bubble.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width / 2))}px`;
    bubble.style.top = `${Math.min(window.innerHeight - 36, rect.bottom + 6)}px`;
  }

  /** A document prepared for someone's opinion: named after the question, so its name says nothing. */
  const isOpinion = (item) => /(^|[\\/])runs[\\/][^\\/]+[\\/]opinions[\\/][^\\/]+$/.test(String(item?.report ?? ''));
  /**
   * Findings are counted in reports only: a Goldfish's, or a document named as one (« …_report.md »).
   * A design or a brief only mentions the words (« version majeure »): no counts.
   */
  function countable(item) {
    if (!item || isOpinion(item)) return false;
    const elephant = item.deliverable || item.earlier || item.source || item.target;
    return !elephant || REPORT_NAME.test(String(item.report ?? '').split('/').pop());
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

  /**
   * The answer part of an opinion document, as a form: { path, fields } or null. Each field is one
   * of EGMMarkdown.readAnswers with its `area`, `was` (what the file holds, as far as known) and
   * `touched` (typed here, not known to be in the file yet).
   */
  let answers = null;
  /** The form last closed: shown again, as typed, when its save turns out to have failed. */
  let closedAnswers = null;

  /** An opinion document: its text, with the lines to fill in as text boxes. False without any. */
  function renderOpinionFile(container, text, drafts) {
    const form = window.EGMMarkdown.readAnswers(text);
    if (!form) {
      answers = null;
      renderMarkdown(container, text);
      addContextButton(container, text);
      container.append(questionAdd());
      return false;
    }
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const part = (from, to) => {
      const box = document.createElement('div');
      renderMarkdown(box, lines.slice(from, to + 1).join('\n'));
      return [...box.childNodes];
    };
    const box = document.createElement('div');
    box.className = 'answers';
    // In the order of the file: the points' titles, what is no field, the fields.
    let at = form.heading + 1;
    const fields = form.fields.map((field, index) => {
      box.append(...part(at, field.start - 1));
      at = field.end + 1;
      const label = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = field.label;
      const area = document.createElement('textarea');
      area.rows = 1;
      area.value = field.value;
      if (field.point) area.setAttribute('aria-label', `${field.label} — ${field.point}`);
      label.append(name, area);
      box.append(label);
      const own = { ...field, index, area, was: field.value, touched: false };
      const draft = drafts?.find((d) => d.touched && (d.index === index || drafts.length !== form.fields.length) && d.kind === field.kind && d.point === field.point);
      if (draft) Object.assign(own, { touched: true }), area.value = draft.area.value;
      area.addEventListener('input', () => {
        own.touched = true;
        $('answers-state').textContent = '';
        growAnswer(area);
        fitAnswers();
      });
      area.addEventListener('change', saveAnswers);
      return own;
    });
    box.append(...part(at, form.end));
    // Every title of the answer part is a question: changed or removed from there.
    const { questions } = window.EGMMarkdown.readQuestions(text);
    [...box.querySelectorAll(':scope > h3, :scope > h4, :scope > h5')].forEach((heading, i) => {
      if (questions[i]) heading.append(questionTools(heading, { ...questions[i], index: i }));
    });
    box.append(questionAdd());
    const row = document.createElement('div');
    row.className = 'answers-buttons';
    const use = document.createElement('button');
    use.type = 'button';
    use.id = 'answers-use';
    use.className = 'primary';
    use.textContent = t('html.opinionUse');
    use.addEventListener('click', useAnswers);
    const state = document.createElement('span');
    state.id = 'answers-state';
    state.setAttribute('role', 'status');
    const todo = document.createElement('p');
    todo.id = 'answers-todo';
    todo.className = 'muted';
    row.append(use, state);
    box.append(row, todo);
    container.replaceChildren(...part(0, form.heading), box, ...part(form.end + 1, lines.length - 1));
    addContextButton(container, text);
    answers = { path: shownReport.report, fields };
    fields.forEach((field) => growAnswer(field.area));
    fitAnswers();
    return true;
  }
  /** What was last typed about a question and sent, typed again when the file could not take it. */
  let questionSent = null;
  function sendQuestion(op) {
    if (!shownReport) return;
    saveAnswers(); // what is typed in the fields first: the file is read again after this
    questionSent = { path: shownReport.report, op };
    send({ type: 'opinion.question', path: shownReport.report, op });
  }
  /** Change and Delete beside a question's title (Delete asks once more before acting). */
  function questionTools(heading, question) {
    const tools = document.createElement('span');
    tools.className = 'md-comment-tools question-tools';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = t('p.commentEdit');
    edit.title = t('p.questionEditTitle');
    edit.addEventListener('click', () => openQuestionEditor(heading, question));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = t('p.commentDelete');
    remove.title = t('p.questionDeleteTitle');
    remove.addEventListener('click', () => {
      if (remove.dataset.confirm === '1') {
        sendQuestion({ action: 'delete', index: question.index, source: question.source });
        return;
      }
      remove.dataset.confirm = '1';
      remove.textContent = t('p.commentDeleteConfirm');
      remove.classList.add('danger');
      setTimeout(() => { remove.dataset.confirm = ''; remove.textContent = t('p.commentDelete'); remove.classList.remove('danger'); }, 4000);
    });
    tools.append(edit, remove);
    return tools;
  }
  /**
   * « Add a context » or « Edit the context » under the title of a questionnaire. A document
   * prepared for a question of the Elephant was checked word for word: what the person adds to it
   * goes in a section of its own, just before the answers (« Add information »).
   */
  function addContextButton(container, text) {
    const doc = opinionDocs.find((item) => item.report === shownReport.report);
    if (!doc) return;
    if (!doc.title) {
      if (!doc.received) addNoteButton(container, text);
      return;
    }
    const context = window.EGMMarkdown.readContext(text).text;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'context-edit';
    button.textContent = t(context ? 'p.contextEdit' : 'p.contextAdd');
    button.addEventListener('click', () => openQuestionEditor(button, { context: true, detail: context, source: context }));
    const title = container.firstElementChild;
    if (window.EGMMarkdown.readContext(text).from && title) title.after(button);
    else container.prepend(button);
  }
  function addNoteButton(container, text) {
    const note = window.EGMMarkdown.readNote(text);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'context-edit';
    button.textContent = t(note.title ? 'p.noteEdit' : 'p.noteAdd');
    button.title = t('p.noteTitle');
    button.addEventListener('click', () => openQuestionEditor(button, { note: true, detail: note.text, source: note.text }));
    const sections = [...container.children].filter((el) => /^H\d$/.test(el.tagName)).slice(1);
    const own = note.title && sections.find((el) => el.textContent.trim() === note.title);
    if (own) own.after(button);
    else {
      // Just before the answers' heading; at the end when the file has none.
      const form = container.querySelector(':scope > .answers');
      if (form?.previousElementSibling) form.previousElementSibling.before(button);
      else container.append(button);
    }
  }
  function questionAdd() {
    const add = document.createElement('button');
    add.type = 'button';
    add.id = 'question-add';
    add.textContent = t('p.questionAdd');
    add.addEventListener('click', () => openQuestionEditor(add));
    return add;
  }
  /**
   * The form of a question under its title (`question`), or a new one's under « Add a question »:
   * its title, and the text that helps to answer it. `question.context`: the text before all the
   * questions, and `question.note`: what is added to a prepared document, both without a title. Ctrl+Enter saves, Esc cancels.
   */
  function openQuestionEditor(anchor, question, typed) {
    closeCommentEditor();
    const free = question?.context ? 'context' : question?.note ? 'note' : '';
    const form = document.createElement('form');
    form.className = 'comment-editor question-editor';
    const title = document.createElement('input');
    title.type = 'text';
    title.placeholder = t('p.questionTitle');
    title.setAttribute('aria-label', t('p.questionTitle'));
    title.value = typed?.title ?? question?.name ?? '';
    const area = document.createElement('textarea');
    const hint = t(free ? `p.${free}Text` : 'p.questionDetail');
    area.placeholder = hint;
    area.setAttribute('aria-label', hint);
    area.value = typed?.detail ?? question?.detail ?? '';
    area.rows = Math.min(free ? 20 : 12, Math.max(free ? 6 : 3, area.value.split('\n').length + 1));
    const row = document.createElement('div');
    row.className = 'comment-editor-buttons';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = 'primary';
    ok.textContent = t(question ? 'p.commentSave' : 'p.questionAdd');
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = t('p.commentCancel');
    cancel.addEventListener('click', closeCommentEditor);
    row.append(ok, cancel);
    form.append(...(free ? [] : [title]), area, row);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!free && !title.value.trim()) return title.focus();
      ok.disabled = true;
      ok.textContent = t('p.commentSaving');
      if (free) return sendQuestion({ action: free, source: question.source, detail: area.value });
      sendQuestion({ ...(question ? { action: 'edit', index: question.index, source: question.source } : { action: 'add' }), title: title.value, detail: area.value });
    });
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeCommentEditor(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit();
    });
    anchor.after(form);
    (free ? area : title).focus();
    form.scrollIntoView({ block: 'nearest' });
  }
  /** After the file was read again: a question refused (`notice`) opens again as it was typed. */
  function questionAnswered(data) {
    const sent = questionSent?.path === data.path ? questionSent.op : null;
    // The answer to the fields' own save comes before, and says nothing of the question.
    if (!sent || data.filled) return;
    questionSent = null;
    const add = $('question-add');
    if (sent.action === 'context') {
      const { text } = window.EGMMarkdown.readContext(data.text);
      if (data.notice) return $('context-edit') && openQuestionEditor($('context-edit'), { context: true, detail: text, source: text }, sent);
      // The context of a new questionnaire is written: on to its first question.
      if (add && !window.EGMMarkdown.readQuestions(data.text).questions.length) openQuestionEditor(add);
      return;
    }
    if (sent.action === 'note') {
      const { text } = window.EGMMarkdown.readNote(data.text);
      if (data.notice && $('context-edit')) openQuestionEditor($('context-edit'), { note: true, detail: text, source: text }, sent);
      return;
    }
    if (!data.notice || sent.action === 'delete') return;
    if (sent.action === 'add') return add && openQuestionEditor(add, undefined, sent);
    const { questions } = window.EGMMarkdown.readQuestions(data.text);
    // The same question, wherever it is now; else the one of that title. Never another at its place.
    const title = String(sent.source).split('\n')[0];
    let index = questions.findIndex((q) => q.source === sent.source);
    if (index < 0) index = questions.findIndex((q) => q.title === title);
    const heading = $('report-body').querySelectorAll('.question-tools')[index]?.parentElement;
    if (heading) openQuestionEditor(heading, { ...questions[index], index }, sent);
    else if (add) openQuestionEditor(add, undefined, sent); // gone: what was typed is not lost
  }
  function growAnswer(area) {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  }
  /** What the person wrote in a field, « - » standing for nothing. */
  const answered = (field) => (/^[-–—.\s]*$/.test(field.area.value) ? '' : field.area.value.trim());
  const openPoints = () => answers.fields.filter((field) => field.kind === 'answer' && !answered(field));

  /** « Use in my answer » needs a question waiting and something decided; the points left open are said. */
  function fitAnswers() {
    if (!answers || !$('answers-use')) return;
    const some = answers.fields.some((field) => field.kind !== 'name' && answered(field));
    const pending = !!pendingQuestion();
    $('answers-use').disabled = !some || !pending;
    $('answers-use').title = pending ? t('html.opinionUseTitle') : t('p.answersNoQuestion');
    const open = openPoints().length;
    const points = answers.fields.some((field) => field.kind === 'answer' && field.point);
    $('answers-todo').textContent = [
      points && open ? t.n('p.answersOpen', open) : '',
      pending ? '' : t('p.answersNoQuestion'),
    ].filter(Boolean).join(' ');
  }

  /** What is typed in a field, as the file gives it back once saved. */
  const typedAnswer = (field) => window.EGMMarkdown.answerText(field.area.value);

  /** Writes what was typed in the file; the extension answers with the file (`filled`). */
  function saveAnswers() {
    if (!answers) return;
    const changed = answers.fields.filter((field) => field.touched && typedAnswer(field) !== field.was);
    if (!changed.length) return;
    const changes = changed.map((field) => ({ index: field.index, was: field.was, value: field.area.value }));
    for (const field of changed) field.was = typedAnswer(field);
    send({ type: 'opinion.fill', path: answers.path, changes });
  }

  /** The file after a save. True when the form shown is still right, so nothing is drawn again. */
  function answersSaved(data) {
    if (!answers || answers.path !== data.path) return false;
    const form = data.found && data.text ? window.EGMMarkdown.readAnswers(data.text) : null;
    if (data.notice === 'missing') {
      // Nothing was written: what was typed stays in the boxes.
      for (const field of answers.fields) if (field.touched) field.was = form?.fields[field.index]?.value ?? '';
      return true;
    }
    if (data.notice || form?.fields.length !== answers.fields.length) return false;
    for (const field of answers.fields) if (typedAnswer(field) === form.fields[field.index].value) field.touched = false;
    $('answers-state').textContent = t('p.answersSaved');
    return true;
  }

  /** The answers go into the answer box, under their points, with their author; unsent. */
  function useAnswers() {
    saveAnswers();
    const name = answers.fields.filter((field) => field.kind === 'name').map(answered).filter(Boolean).join(', ').replace(/\s*\n\s*/g, ', ');
    const lines = [];
    let point = '';
    for (const field of answers.fields) {
      const value = field.kind === 'name' ? '' : answered(field);
      if (!value) continue;
      if (field.point && field.point !== point) lines.push(field.point);
      point = field.point;
      lines.push(`${field.label.replace(/\s*$/, '')} : ${value}`);
    }
    const open = openPoints().filter((field) => field.point).map((field) => field.point);
    if (open.length) lines.push(t('p.answersOpenList', { points: open.join(' ; ') }));
    const doc = opinionDocs.find((item) => item.report === answers.path);
    const asked = doc?.question?.trim() ?? '';
    // An opinion can arrive after its question: the Elephant is told which one it answers.
    const key = !asked ? 'p.opinionAnswerFile' : asked === String(pendingQuestion()?.question ?? '').trim() ? 'p.opinionAnswer' : 'p.opinionAnswerPast';
    const text = t(key, { name: name || t('p.opinionNoName'), text: lines.join('\n'), question: asked, file: answers.path });
    closeReport();
    addToAnswer(text);
  }

  function showReport(item) {
    if (!item || !item.report) return;
    saveAnswers();
    answers = null;
    shownReport = item;
    if (item.deliverable) scene.markLeadRead();
    else if (!item.source && !item.earlier) scene.markRead(item.key);
    renderFiles(item);
    const title = isOpinion(item) ? t('p.opinionHeading', { title: item.title })
      : item.target ? t('p.targetHeading', { title: item.title })
      : item.source ? t('p.sourceHeading', { title: item.title })
      : item.deliverable || item.earlier ? t('p.deliverableHeading', { title: item.title }) : t('p.findingsHeading', { lens: lensName(item.key) || item.title || item.key });
    $('report-title').textContent = title;
    countChips($('report-counts'), countable(item) ? item.summary : null);
    $('report-body').textContent = t('p.loading');
    buildToc();
    delete $('report-body').dataset.path;
    $('report-notice').hidden = true;
    renderReportQuestion();
    if ($('report').hidden) reportReturn = document.activeElement;
    $('report').hidden = false;
    $('report').scrollTop = 0;
    $('report-close').focus();
    send({ type: 'read', path: item.report, title, summary: item.summary });
  }

  /**
   * « Contents »: the document's # and ## titles (h3 and h4 in the viewer), to jump to one.
   * Shown from two titles on; built again with each rendering of the document. On a wide panel it
   * stays open on the right and follows the reading; on a narrow one it folds into its button.
   */
  const tocSide = window.matchMedia('(min-width: 820px)');
  let tocOpen = false; // narrow panel: unfolded from the button
  function tocTitles() {
    return [...$('report-body').querySelectorAll(':scope > h3, :scope > h4')].filter((h) => h.textContent.trim());
  }
  const sideMode = () => !$('report').hidden && $('report').classList.contains('toc-side');
  function buildToc() {
    const titles = tocTitles();
    $('report-toc-list').replaceChildren(...titles.map((heading, index) => {
      const li = document.createElement('li');
      li.className = heading.tagName === 'H4' ? 'toc-2' : 'toc-1';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = heading.textContent.trim();
      button.title = button.textContent;
      button.addEventListener('click', () => {
        const target = tocTitles()[index];
        if (!sideMode()) closeToc();
        if (target) jumpTo(target);
        if (sideMode()) markCurrent();
      });
      li.append(button);
      return li;
    }));
    placeToc();
  }
  /** On the right (wide panel), folded in its button (narrow), or nothing under two titles. */
  function placeToc() {
    const has = $('report-toc-list').children.length >= 2;
    const side = has && tocSide.matches;
    $('report').classList.toggle('toc-side', side);
    $('report-toc-toggle').hidden = !has || side;
    $('report-toc').hidden = !(side || (has && tocOpen));
    $('report-toc-toggle').setAttribute('aria-expanded', String(!side && has && tocOpen));
    markCurrent();
  }
  /** Scrolls the viewer so that `heading` sits just under what stays on top (title bar, question). */
  function jumpTo(heading) {
    const report = $('report');
    const head = document.querySelector('.report-head').offsetHeight;
    const question = $('report-question');
    const above = head + (question.hidden ? 0 : question.offsetHeight) + 8;
    report.scrollTop += heading.getBoundingClientRect().top - report.getBoundingClientRect().top - above;
  }
  /** The title being read (the last one above the top of the text), highlighted; its index. */
  function markCurrent() {
    const line = $('report').getBoundingClientRect().top + document.querySelector('.report-head').offsetHeight + 12;
    const titles = tocTitles();
    // Above the first title, the first one is the next to read.
    let current = titles.length ? 0 : -1;
    titles.forEach((h, i) => { if (h.getBoundingClientRect().top <= line) current = i; });
    const items = [...$('report-toc-list').children];
    items.forEach((li, i) => li.classList.toggle('current', i === current));
    // Open on the side: the highlighted title stays in view in a long contents.
    if (sideMode() && current >= 0) {
      const nav = $('report-toc');
      const item = items[current];
      if (item.offsetTop < nav.scrollTop || item.offsetTop + item.offsetHeight > nav.scrollTop + nav.clientHeight) {
        nav.scrollTop = item.offsetTop - nav.clientHeight / 2;
      }
    }
    return current;
  }
  function openToc() {
    tocOpen = true;
    placeToc();
    const focus = $('report-toc-list').children[Math.max(0, markCurrent())]?.querySelector('button');
    focus?.focus();
    focus?.scrollIntoView({ block: 'nearest' });
  }
  function closeToc() {
    tocOpen = false;
    placeToc();
  }
  $('report-toc-toggle').addEventListener('click', () => (tocOpen ? closeToc() : openToc()));
  $('report-toc').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !sideMode()) {
      event.stopPropagation();
      closeToc();
      $('report-toc-toggle').focus();
    }
  });
  tocSide.addEventListener('change', placeToc);
  let tocFrame = 0;
  $('report').addEventListener('scroll', () => {
    if (!sideMode() || tocFrame) return;
    tocFrame = requestAnimationFrame(() => { tocFrame = 0; markCurrent(); });
  });

  /** Element focused before the viewer opened, focused again when it closes. */
  let reportReturn = null;

  function closeReport() {
    saveAnswers();
    if (answers) closedAnswers = answers;
    answers = null;
    hideCommentBubble();
    closeToc();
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
  /** Reads the file shown again (changed in the editor, say), at the same place in the text. */
  let refreshing = '';
  $('report-refresh').addEventListener('click', () => {
    if (!shownReport) return;
    const draft = [...$('report-body').querySelectorAll('.comment-editor textarea, .comment-editor input')].find((box) => box.value.trim());
    if (draft) {
      // A comment being written would be lost: said, and left to the person.
      $('report-notice').textContent = t('p.comment.writing');
      $('report-notice').hidden = false;
      draft.focus();
      return;
    }
    saveAnswers();
    refreshing = shownReport.report;
    send({ type: 'read', path: shownReport.report, title: $('report-title').textContent, summary: shownReport.summary });
  });
  // The pending question sticks under the viewer's title bar, whose height changes with the width.
  new ResizeObserver(() => {
    $('report').style.setProperty('--report-head-h', `${document.querySelector('.report-head').offsetHeight}px`);
  }).observe(document.querySelector('.report-head'));
  $('report-answer').addEventListener('click', (event) => {
    event.preventDefault(); // in the summary: would fold the box
    closeReport();
    ($('gate-options').querySelector('button') || $('gate-text')).focus();
  });
  document.addEventListener('selectionchange', () => requestAnimationFrame(placeCommentBubble));
  $('report').addEventListener('scroll', hideCommentBubble);
  // mousedown would clear the selection before the click reads it.
  $('comment-add').addEventListener('mousedown', (e) => e.preventDefault());
  $('comment-add').addEventListener('click', () => {
    const found = selectedBlock();
    if (!found) return hideCommentBubble();
    const end = Number(found.block.dataset.end);
    const lines = $('report-body').egmLines;
    window.getSelection().removeAllRanges();
    openCommentEditor(found.block, '', (text) => sendComment({ action: 'add', after: end, expect: lines[end], text }));
  });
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
      if (scene.helper()) {
        foldQuestion(true);
        $('helper-text').focus();
      } else {
        scene.pokeDunce();
      }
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
    const read = !item ? '' : item.deliverable ? t('p.readDeliverable', { name: item.title }) : t('p.readReport', { name: lensName(item.key) || item.key });
    // Over the Elephant in its turn: what it is doing (its live activity), then its document.
    const { x, y } = pointOf(e);
    const doing = !dunce && scene.leadAtPoint(x, y) ? scene.leadDoing() : null;
    // Over a Goldfish at work: what it is doing.
    const desk = !dunce && !doing ? scene.stationAtPoint(x, y) : null;
    const fishDoing = desk ? scene.fishDoing(desk) : null;
    const now = doing ? t(`p.doing.${doing.what}`, { text: doing.text })
      : fishDoing ? t(`p.fishDoing.${fishDoing.what}`, { name: lensName(desk) || desk, text: fishDoing.text }) : '';
    canvas.title = dunce ? t(scene.helper() ? 'p.dunceHelping' : 'p.dunce') : [now, read].filter(Boolean).join('\n');
  });

  /** Where the help and the floating settings start: just below the header bar (whose height changes with its wrapping). */
  function placeHelp() {
    const bar = document.querySelector('header.bar');
    document.documentElement.style.setProperty('--bar-bottom', `${Math.ceil(bar.getBoundingClientRect().bottom)}px`);
  }
  new ResizeObserver(placeHelp).observe(document.querySelector('header.bar'));
  /** Help page, over the whole panel below the header bar: commands, characters, lights and settings. */
  function toggleHelp(open) {
    const help = $('help');
    const show = open ?? help.hidden;
    help.hidden = !show;
    $('help-open').setAttribute('aria-expanded', String(show));
    document.documentElement.classList.toggle('help-open', show);
    if (show) {
      window.scrollTo(0, 0);
      placeHelp();
      help.scrollTop = 0;
      $('help-close').focus();
    } else {
      $('help-open').focus();
    }
  }
  /** The header line of the action shown, kept to be written again in another language. */
  let meta = null;
  /** The model the agent CLI said it uses, for the Elephant and the Goldfish (event `model`). */
  let resolved = {};
  /** `alias → model` once the CLI said which model the alias (or auto) stands for. */
  const shownModel = (alias, who) => (resolved[who] && resolved[who] !== alias ? `${alias} → ${resolved[who]}` : alias);
  const shownModels = (data) => {
    const lead = shownModel(data.model, 'lead');
    const asked = data.goldfishModel ?? data.model;
    // Goldfish not started yet, on the Elephant's model: shown as the Elephant's.
    const goldfish = !resolved.goldfish && asked === data.model ? lead : shownModel(asked, 'goldfish');
    return models(lead, goldfish);
  };
  /** The stage shown, kept for the same reason. */
  let stage = null;
  /** The EGM skill's icon before the action's name (media/skills/<workflow>.svg); hidden if none. */
  const showActionIcon = (workflow) => {
    const icon = $('action-icon');
    const base = document.body.dataset.skills;
    icon.hidden = true;
    if (!base || !/^egm-[a-z-]+$/.test(workflow || '')) return icon.removeAttribute('src');
    icon.onload = () => { icon.hidden = false; };
    icon.onerror = () => { icon.hidden = true; };
    icon.src = `${base}/${workflow}.svg`;
  };
  // The workflow is on the title line (actionTitle): this line keeps the project, engine, models and language.
  const metaText = (data) => `${data.project}${data.engine ? ` · ${data.engine}` : ''} · ${shownModels(data)}${data.language ? ` · ${t('p.language', { language: data.language })}` : ''}`;

  /** The room drawn for « random »: picked the first time, then kept while the panel stays open. */
  let randomRoom = null;
  /** The room drawn before a new draw (« Change the office theme » › Random), left out of it. */
  let lastRoom = null;
  function randomTheme() {
    const all = Object.keys(window.EGMSprites.THEMES);
    const rooms = all.length > 1 ? all.filter((room) => room !== lastRoom) : all;
    randomRoom ??= rooms[Math.floor(Math.random() * rooms.length)];
    return randomRoom;
  }
  // The dice in the scene's corner: another room than the one shown, for this panel only (the
  // setting stays; a change of it, or the next opening, draws the room from it again).
  $('reroll').addEventListener('click', () => {
    lastRoom = window.EGMSprites.theme();
    randomRoom = null;
    window.EGMSprites.setTheme(randomTheme());
  });

  /** Static text of the page (data-i18n attributes) and the help, in the interface language. */
  function applyLanguage() {
    document.documentElement.lang = t.lang;
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    for (const node of document.querySelectorAll('[data-i18n-title]')) node.title = t(node.dataset.i18nTitle);
    for (const node of document.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
    for (const node of document.querySelectorAll('[data-i18n-aria-label]')) node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
    // Our own static help (no outside text): headings, lists and tables.
    for (const node of document.querySelectorAll('[data-i18n-html]')) node.innerHTML = t(node.dataset.i18nHtml);
    renderVersion();
    renderNext();
    renderWelcome();
    renderSettings();
    for (const view of activityViews.values()) if (document.contains(view.box)) fillActivity(view);
    for (const key of LENSES) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = window.EGMSprites.LENS_COLORS[key];
      const other = brainstormName(key);
      li.append(dot, t(`lens.${key}`), other ? ` ${t('help.inBrainstorm', { name: other })}` : '');
      $('help-lenses').append(li);
    }
    setStatus(status.key, status.kind);
    renderFlow();
    if (meta) $('meta').textContent = metaText(meta);
    renderRoster();
    renderLeadFiles();
    renderUsage();
  }
  $('help-open').addEventListener('click', () => toggleHelp());
  $('help-close').addEventListener('click', () => toggleHelp(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('report').hidden) closeReport();
    else if (settingsOpen) toggleSettings(false);
    else if (!$('help').hidden) toggleHelp(false);
    else if (document.body.classList.contains('log-roomy')) setLogRoomy(false);
  });
  /**
   * The journal enlarged, over the whole panel (#log-room); it keeps following the action. Back
   * to its place by the same button or Escape, and by itself when something waits for the person
   * (a question, a command to allow, the text of a new action).
   */
  function setLogRoomy(on) {
    const was = document.body.classList.contains('log-roomy');
    document.body.classList.toggle('log-roomy', on);
    const button = $('log-room');
    button.setAttribute('aria-pressed', String(on));
    button.dataset.i18nAriaLabel = on ? 'html.logRoomOff' : 'html.logRoomOn';
    button.dataset.i18nTitle = on ? 'html.logRoomOffTitle' : 'html.logRoomOnTitle';
    button.setAttribute('aria-label', t(button.dataset.i18nAriaLabel));
    button.title = t(button.dataset.i18nTitle);
    if (on !== was) {
      // The same lines in view: at the end when it was there, else where the reader was.
      const list = $('log');
      const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 8;
      requestAnimationFrame(() => {
        if (atEnd) list.scrollTop = list.scrollHeight;
        if (!on) fitLog();
      });
    }
  }
  $('log-room').addEventListener('click', (e) => {
    e.stopPropagation(); // the journal's card would unfold the blocks folded around a question
    setLogRoomy(!document.body.classList.contains('log-roomy'));
  });

  $('start').addEventListener('click', () => send({ type: 'start' }));
  $('resume').addEventListener('click', () => send({ type: 'resume' }));
  $('export-log').addEventListener('click', () => send({ type: 'export' }));
  $('stop').addEventListener('click', () => { send({ type: 'stop' }); setStatus('p.state.stopping', 'bad'); });
  /**
   * The text an action needs (a brainstorm's idea, a draft's instructions…), asked by the extension
   * after the action, models and language were picked: typed here, on as many lines as needed.
   * Its answer goes back with the request's id; « Cancel » gives up the action.
   */
  let askId = null;
  /** The action may start without any text (a draft's instructions). */
  let askOptional = false;
  function showAsk(data) {
    askId = data.id;
    askOptional = !!data.optional;
    $('ask-title').textContent = String(data.title ?? '');
    $('ask-prompt').textContent = String(data.prompt ?? '');
    $('ask-text').value = String(data.text ?? '');
    fitAsk();
    // The action they prepare is being set up.
    $('next').hidden = true;
    showWelcomeParts(false);
    $('ask').hidden = false;
    document.body.classList.add('asking');
    setLogRoomy(false);
    scene.pondering = true;
    $('ask-text').focus();
    fitRoom();
  }
  /** `starting`: the text was given, the previous action stays put aside until the new one's reset. */
  function hideAsk(starting = false) {
    askId = null;
    $('ask').hidden = true;
    if (!starting) document.body.classList.remove('asking');
    scene.pondering = false;
    $('next').hidden = !nextCard;
    showWelcomeParts(welcoming);
  }
  /** Sends the text typed (or, without one, that the action is cancelled) and closes the form. */
  function closeAsk(text) {
    if (askId === null) return;
    send(text === undefined ? { type: 'asked', id: askId, cancel: true } : { type: 'asked', id: askId, text });
    hideAsk(text !== undefined);
  }
  function fitAsk() {
    $('ask-send').disabled = !askOptional && !$('ask-text').value.trim();
  }
  $('ask-text').addEventListener('input', fitAsk);
  $('ask-text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('ask-form').requestSubmit();
  });
  $('ask-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('ask-text').value.trim();
    if (text || askOptional) closeAsk(text);
  });
  $('ask-cancel').addEventListener('click', () => closeAsk());

  /**
   * « What next? »: once an action has finished, what to read and the step EGM suggests next
   * (computed by the extension, see next.cjs). An action button only prepares that action: the
   * extension still asks for the engine's models and language, and nothing starts on its own.
   */
  function showNext(data) {
    if (endedPaused || !Array.isArray(data.steps) || data.steps.length === 0) return;
    nextCard = data;
    renderNext();
  }
  function hideNext() {
    nextCard = null;
    $('next').hidden = true;
    $('next-steps').replaceChildren();
  }
  /**
   * The card's buttons, as the Elephant's options: a click on another one selects it (blue), a
   * click on the selected one does what it says, so that nothing is prepared by mistake.
   * Each is { button, title, act }; the links (read, see the prompt) act at once.
   */
  let nextChoices = [];
  let nextChosen = null;
  function selectNext(button) {
    nextChosen = button;
    for (const choice of nextChoices) {
      const chosen = choice.button === button;
      choice.button.classList.toggle('primary', chosen);
      choice.button.title = [choice.title, t(chosen ? 'next.confirm' : 'next.select')].filter(Boolean).join('\n');
    }
  }
  function pressNext(button) {
    if (button === nextChosen) nextChoices.find((choice) => choice.button === button)?.act?.();
    else selectNext(button);
  }
  function nextChoice(button, title, act) {
    nextChoices.push({ button, title, act });
    pressable(button, () => pressNext(button));
  }
  function renderNext() {
    if (!nextCard) return;
    nextChoices = [];
    const box = $('next-steps');
    box.replaceChildren();
    const name = (rel) => String(rel).split('/').pop();
    let suggested = null;
    for (const step of nextCard.steps) {
      if (step.kind === 'note') {
        const p = document.createElement('p');
        p.className = 'next-note muted';
        p.textContent = t(step.key);
        box.append(p);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      if (step.kind === 'read') {
        button.className = 'link-button';
        button.textContent = t('next.read', { file: name(step.path) });
        button.title = step.path;
        button.addEventListener('click', () => {
          const own = deliverables.find((item) => item.report === step.path);
          showReport(own ?? { report: step.path, title: name(step.path), earlier: true });
        });
      } else if (step.kind === 'resume') {
        button.textContent = t('next.resume');
        if (nextCard.demo) nextChoice(button, t('next.demoTitle'));
        else nextChoice(button, '', () => send({ type: 'resume', shown: true }));
      } else if (step.kind === 'prompt') {
        // The prompt for the coding agent that implements the design: copied (by the extension),
        // then pasted in the agent's chat. Copying is harmless: the demo copies too.
        const label = t('next.copyPrompt', { file: name(step.document) });
        button.textContent = label;
        const prompt = t('next.implementPrompt', { file: step.document });
        nextChoice(button, t('next.copyPromptTitle'), () => {
          send({ type: 'copy', text: prompt });
          button.textContent = t('next.promptCopied');
          setTimeout(() => { button.textContent = label; }, 4000);
        });
        // « See the prompt »: the text shown under the buttons, to read (or select) before copying.
        const row = document.createElement('div');
        row.className = 'next-prompt-row';
        const see = document.createElement('button');
        see.type = 'button';
        see.className = 'link-button';
        see.setAttribute('aria-expanded', 'false');
        see.textContent = t('next.showPrompt');
        const text = document.createElement('pre');
        text.className = 'next-prompt';
        text.hidden = true;
        text.textContent = prompt;
        see.addEventListener('click', () => {
          text.hidden = !text.hidden;
          see.setAttribute('aria-expanded', String(!text.hidden));
          see.textContent = t(text.hidden ? 'next.showPrompt' : 'next.hidePrompt');
        });
        row.append(button, see);
        box.append(row, text);
        continue;
      } else if (step.kind === 'action') {
        // `again`: a reading already done once, possible but not put forward.
        if (!step.again) suggested ??= button;
        const file = step.target ?? step.report ?? step.source ?? step.document;
        button.textContent = t(step.exec ? 'next.do.liteExec' : step.reread ? 'next.do.reread' : `next.do.${step.workflow}`, { file: file ? name(file) : t('next.theDocument') });
        // The action it prepares (« Draft — egm-draft »), then what the button does; in the demo,
        // nothing: it shows the step without starting a real action in the project.
        const title = `${t(`action.${step.workflow}.label`)} — ${step.workflow}\n${t(nextCard.demo ? 'next.demoTitle' : 'next.prepareTitle')}`;
        nextChoice(button, title, nextCard.demo ? undefined : () => send({
          type: 'next.start', workflow: step.workflow, target: step.target, report: step.report, document: step.document, source: step.source,
          ...(step.exec ? { exec: true } : {}),
          ...(step.reread ? { reread: true } : {}),
        }));
      } else continue;
      box.append(button);
    }
    // The step suggested is selected at first; « Later » is a choice like the others.
    const first = suggested ?? nextChoices[0]?.button ?? null;
    nextChoices.push({ button: $('next-later'), title: '', act: hideNext });
    selectNext(first);
    $('next').hidden = askId !== null;
  }
  pressable($('next-later'), () => pressNext($('next-later')));

  /**
   * The welcome of a project where no action has run yet (sent by the extension): EGM's usual
   * path, from the brainstorm to the drift report, and how to start. Its buttons prepare an action
   * as « What next? » does; the demo needs no model.
   */
  function showWelcome() {
    welcoming = true;
    renderWelcome();
    showWelcomeParts(askId === null);
  }
  function hideWelcome() {
    welcoming = false;
    showWelcomeParts(false);
  }
  /** The welcome, and under it a few settings in place of the lists and the journal, still empty. */
  function showWelcomeParts(on) {
    $('welcome').hidden = !on;
    document.body.classList.toggle('welcoming', on && !!settings);
    placeSettings();
    fitLog();
  }
  /** The settings opened by the gear of the header bar, over the office (settings-open). */
  let settingsOpen = false;
  /** The settings card: in the page beside the welcome, floating under the gear otherwise. */
  function placeSettings() {
    const inPage = document.body.classList.contains('welcoming');
    if (inPage) settingsOpen = false;
    $('settings').hidden = !settings || !(inPage || settingsOpen);
    $('settings').classList.toggle('floating', settingsOpen);
    $('settings-open').setAttribute('aria-expanded', String(settingsOpen));
  }
  function toggleSettings(open = !settingsOpen) {
    if (!settings) return;
    // Beside the welcome they already show: go to them.
    if (document.body.classList.contains('welcoming')) {
      if (!$('help').hidden) toggleHelp(false);
      $('settings').scrollIntoView({ block: 'nearest' });
      $('set-uiLanguage').focus();
      return;
    }
    settingsOpen = open;
    // The project's git rules may have changed since, or another project be shown.
    if (open) send({ type: 'settings.read' });
    placeHelp();
    placeSettings();
    $(open ? 'set-uiLanguage' : 'settings-open').focus();
  }
  $('settings-open').addEventListener('click', () => toggleSettings());
  $('settings-close').addEventListener('click', () => toggleSettings(false));
  // A click elsewhere closes them, and does what it was meant to.
  document.addEventListener('pointerdown', (e) => {
    if (!settingsOpen || $('settings').contains(e.target) || $('settings-open').contains(e.target)) return;
    settingsOpen = false;
    placeSettings();
  });
  function renderWelcome() {
    for (const button of document.querySelectorAll('#welcome [data-workflow]')) {
      const { workflow } = button.dataset;
      button.title = `${t(`action.${workflow}.label`)} — ${workflow}\n${t('next.prepareTitle')}`;
    }
  }
  for (const button of document.querySelectorAll('#welcome [data-workflow]')) {
    button.addEventListener('click', () => send({ type: 'next.start', workflow: button.dataset.workflow }));
  }
  $('welcome-demo').addEventListener('click', () => playDemo('brainstorm'));
  $('welcome-later').addEventListener('click', hideWelcome);

  /**
   * The settings, beside the welcome or under the gear (sent by the extension, settingsMessage): each choice is sent at
   * once, saved in VS Code's settings, and comes back as `config` and `settings`. `force`: saving
   * failed, the values in force replace what was typed.
   */
  function renderSettings(force = false) {
    if (!settings) return;
    const option = ({ id, label }) => {
      const node = document.createElement('option');
      node.value = id;
      node.textContent = label;
      return node;
    };
    const fill = (select, value, ...nodes) => {
      select.replaceChildren(...nodes);
      select.value = value;
      // A value typed by hand in settings.json that is no choice of the list: shown as it is.
      if (select.selectedIndex < 0) { select.append(option({ id: value, label: value })); select.value = value; }
    };
    fill($('set-uiLanguage'), settings.uiLanguage, option({ id: 'auto', label: t('settings.auto') }),
      ...window.EGMI18n.LANGUAGES.map((id) => option({ id, label: new Intl.DisplayNames([id], { type: 'language' }).of(id).replace(/^./, (c) => c.toLocaleUpperCase(id)) })));
    fill($('set-language'), settings.language, option({ id: 'ask', label: t('settings.ask') }), ...settings.languages.map(option));
    const brought = document.createElement('optgroup');
    brought.label = t('theme.extensions');
    brought.append(...settings.extensionThemes.map(option));
    fill($('set-theme'), settings.theme, ...settings.themes.map((id) => option({ id, label: t(`theme.${id}`) })), ...(settings.extensionThemes.length ? [brought] : []));
    $('settings-themes').hidden = !settings.moreThemes;
    fill($('set-renderer'), settings.renderer, ...settings.renderers.map((id) => option({ id, label: t(`renderer.${id}`) })));
    $('set-notifications').checked = !!settings.notifications;
    $('settings-share').hidden = typeof settings.share !== 'boolean';
    $('set-share').checked = !!settings.share;
    // Not under the person's fingers: the answer to an earlier step would undo the next one.
    if (force || document.activeElement !== $('set-fontSize')) $('set-fontSize').value = settings.fontSize;
  }
  for (const key of ['uiLanguage', 'language', 'theme', 'renderer']) {
    $(`set-${key}`).addEventListener('change', (e) => send({ type: 'setting', key, value: e.target.value }));
  }
  $('set-fontSize').addEventListener('change', (e) => {
    const size = e.target.valueAsNumber;
    const value = Number.isFinite(size) ? Math.min(24, Math.max(9, Math.round(size))) : settings.fontSize;
    e.target.value = value;
    send({ type: 'setting', key: 'fontSize', value });
  });
  $('set-notifications').addEventListener('change', (e) => send({ type: 'setting', key: 'notifications.system', value: e.target.checked }));
  $('set-share').addEventListener('change', (e) => send({ type: 'settings.share', value: e.target.checked }));
  $('settings-themes').addEventListener('click', () => send({ type: 'settings.themes' }));
  $('settings-all').addEventListener('click', () => send({ type: 'settings.all' }));

  /** « Answer » sends the free text: there is nothing to send while the box is empty. */
  /**
   * The answer's buttons follow the text box. With options and text typed, clicking an option sends
   * both, which the options say (« + your text ») and the hint recalls; « Answer » then sends the
   * text alone, so it becomes « Send my text only », no longer the blue button.
   */
  function fitSend() {
    const text = !!$('gate-text').value.trim();
    const withChoices = text && choicesShown();
    const send = $('gate-send');
    send.disabled = !text;
    send.classList.toggle('primary', !withChoices);
    send.dataset.i18n = withChoices ? 'html.answerTextOnly' : 'html.answer';
    send.textContent = t(send.dataset.i18n);
    $('gate').classList.toggle('with-text', withChoices);
    $('gate-hint').hidden = !withChoices;
  }
  function choicesShown() {
    return !$('gate').hidden && $('gate-options').childElementCount > 0;
  }
  $('gate-text').addEventListener('input', fitSend);
  $('gate-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('gate-text').value.trim();
    if (text) answer(text, text);
  });
  // « My answer is in comments »: says so to the Elephant, naming the latest document it wrote.
  $('gate-comments').addEventListener('click', () => {
    const file = deliverables.at(-1)?.report;
    const text = t('p.answerInComments', { file: file || t('p.theDocument') });
    const area = $('gate-text');
    area.value = area.value.trim() ? `${area.value.trim()}\n${text}` : text;
    fitSend();
    area.focus();
  });
  // Ctrl+Enter sends the text, unless the question has options: then the options and the hint
  // flash, the text going alone only through « Send my text only ».
  $('gate-text').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    if (!choicesShown()) {
      $('gate-form').requestSubmit();
      return;
    }
    const gate = $('gate');
    gate.classList.remove('nudge');
    void gate.offsetWidth; // restarts the flash
    gate.classList.add('nudge');
  });
  $('gate').addEventListener('animationend', () => $('gate').classList.remove('nudge'));

  /** The dunce's help is offered while the demo plays, or once the extension answers it. */
  function helpAvailable() {
    return !!demoRun || help.extension;
  }

  /**
   * Folds the Elephant's question into one line while the help is shown (or unfolds it). One part
   * is unfolded at a time: unfolding the question folds the help, and the other way round.
   */
  function foldQuestion(folded) {
    const toggle = $('gate-toggle');
    if (!folded) opinion.open = false;
    toggle.hidden = !help.open && !opinion.open;
    toggle.setAttribute('aria-expanded', String(!folded));
    $('gate-body').hidden = folded;
    const first = String(help.question).split('\n').find((line) => line.trim()) || '';
    toggle.textContent = help.options ? t.n('p.gateFolded', help.options.length, { question: first }) : first;
    toggle.title = first;
    foldHelper(help.open && !folded);
    $('opinion').hidden = !opinion.open;
    $('gate').classList.toggle('helping', help.open || opinion.open);
  }

  /** The help folded into one line (exchanges so far, last reply) under its title, or unfolded. */
  function foldHelper(folded) {
    $('helper').classList.toggle('folded', folded);
    $('helper-body').hidden = folded;
    const toggle = $('helper-toggle');
    toggle.hidden = !folded;
    toggle.setAttribute('aria-expanded', String(!folded));
    renderHelperToggle();
  }

  function renderHelperToggle() {
    const asked = help.entries.filter((e) => e.who === 'you').length;
    const reply = [...help.entries].reverse().find((e) => e.who !== 'you');
    const last = String(reply?.text ?? '').split('\n').map((line) => line.replace(/[*_`#>]/g, '').trim()).find(Boolean) ?? '';
    const text = help.busy ? t('p.helperThinking') : asked ? t.n('p.helperFolded', asked, { last }) : t('p.helperFoldedEmpty');
    $('helper-toggle').textContent = text;
    $('helper-toggle').title = text;
  }

  function openHelper() {
    if (help.open || !helpAvailable()) return;
    help.open = true;
    $('gate').classList.add('helping');
    $('helper').hidden = false;
    $('gate-helper').hidden = true;
    foldQuestion(true);
    renderHelper();
    scene.setHelper('open');
    send({ type: 'help.open' });
    $('helper-text').focus();
  }

  /** Closes the help (answer sent, question gone, or « Close the help »); its conversation stays. */
  function closeHelper() {
    if (!help.open) return;
    if (help.busy) send({ type: 'help.stop', id: help.id });
    help.open = false;
    help.busy = false;
    $('gate').classList.remove('helping');
    $('helper').hidden = true;
    $('gate-helper').hidden = !helpAvailable() || $('gate').hidden;
    foldQuestion(false);
    scene.setHelper(null);
    send({ type: 'help.close' });
  }

  function helperEntry(entry, earlier = false) {
    const li = document.createElement('li');
    li.className = `${entry.who}${earlier ? ' earlier' : ''}`;
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = entry.who === 'you' ? t('p.helperYou') : t('p.helperDunce');
    const reply = entry.who === 'dunce' ? splitReply(entry.text) : { advice: entry.text, answer: '' };
    const body = document.createElement('div');
    body.className = 'helper-md';
    renderMarkdown(body, reply.advice);
    li.append(who, body);
    if (reply.answer) {
      // The reply Willy suggests sending, set apart: « Use in my answer » takes it alone.
      const box = document.createElement('div');
      box.className = 'helper-answer';
      const label = document.createElement('span');
      label.className = 'helper-answer-label';
      label.textContent = t('p.helperProposed');
      const text = document.createElement('div');
      text.className = 'helper-md';
      renderMarkdown(text, reply.answer);
      box.append(label, text);
      li.append(box);
    }
    if (entry.who === 'dunce' && !earlier) {
      const use = document.createElement('button');
      use.type = 'button';
      use.className = 'use link-button';
      use.textContent = t('p.helperUse');
      use.addEventListener('click', () => useInAnswer(entry.text, reply.answer));
      li.append(use);
    }
    return li;
  }

  /**
   * Willy's reply split in two: his advice, and the reply he suggests sending (his last
   * ```answer block, see helper.ts), empty when he suggests none.
   */
  function splitReply(text) {
    const value = String(text ?? '');
    const last = [...value.matchAll(/^[ \t]*```answer[^\n]*\n([\s\S]*?)\n?[ \t]*```[ \t]*$/gm)].at(-1);
    if (!last) return { advice: value, answer: '' };
    return { advice: `${value.slice(0, last.index)}${value.slice(last.index + last[0].length)}`.trim(), answer: last[1].trim() };
  }

  /**
   * Under the question just sent, while Willy works on it: « Willy is thinking… » and for how long
   * (a reply can take minutes), until his reply, an error or « Stop » takes its place.
   */
  let thinkingTimer = null;
  function thinkingEntry() {
    const li = document.createElement('li');
    li.className = 'dunce thinking';
    li.setAttribute('role', 'status');
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = t('p.helperDunce');
    const body = document.createElement('div');
    body.className = 'helper-thinking';
    const text = document.createElement('span');
    text.dataset.i18n = 'p.helperWorking';
    text.textContent = t('p.helperWorking');
    const dots = document.createElement('span');
    dots.className = 'thinking-dots';
    dots.setAttribute('aria-hidden', 'true');
    dots.append(...[0, 1, 2].map(() => document.createElement('i')));
    const elapsed = document.createElement('span');
    elapsed.className = 'thinking-time';
    const tick = () => {
      const s = Math.floor((Date.now() - help.since) / 1000);
      elapsed.textContent = s < 1 ? '' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
    };
    tick();
    clearInterval(thinkingTimer);
    thinkingTimer = setInterval(() => (li.isConnected ? tick() : clearInterval(thinkingTimer)), 1000);
    body.append(text, dots, elapsed);
    li.append(who, body);
    return li;
  }

  function renderHelper() {
    const list = $('helper-log');
    const earlier = help.resume && help.previous ? help.previous.map((e) => helperEntry(e, true)) : [];
    list.replaceChildren(...earlier, ...help.entries.map((e) => helperEntry(e)), ...(help.busy ? [thinkingEntry()] : []));
    list.lastElementChild?.scrollIntoView({ block: 'nearest' });
    $('helper-resume').hidden = !help.previous || help.resume || help.entries.length > 0;
    // Resumed by mistake: undone as long as nothing was sent on the earlier conversation.
    $('helper-fresh').hidden = !help.resume || help.entries.length > 0;
    $('helper-send').hidden = help.busy;
    $('helper-stop').hidden = !help.busy;
    renderHelperToggle();
    fitHelper();
  }

  function fitHelper() {
    $('helper-send').disabled = help.busy || !$('helper-text').value.trim();
  }

  /**
   * « Use in my answer »: the part selected in the dunce's reply, otherwise the reply he suggests
   * sending (`answer`), otherwise his whole reply, goes into the answer box, unsent.
   */
  function useInAnswer(text, answer = '') {
    const selected = String(window.getSelection?.() ?? '').trim();
    const area = $('gate-text');
    const add = selected && text.includes(selected) ? selected : answer || text;
    area.value = area.value.trim() ? `${area.value.trim()}\n${add}` : add;
    fitSend();
    foldQuestion(false);
    area.focus();
  }

  function sendToHelper() {
    const text = $('helper-text').value.trim();
    if (!text || help.busy) return;
    const first = help.entries.length === 0;
    help.entries.push({ who: 'you', text });
    help.busy = true;
    help.since = Date.now();
    help.id += 1;
    $('helper-text').value = '';
    renderHelper();
    scene.setHelper('thinking');
    send({ type: 'help.send', id: help.id, text, model: $('helper-model').value, first, resume: first && help.resume, question: help.asked - 1 });
  }

  /** A model list with its cost, for Willy's help and for the opinion's document. */
  function fillModels(select, cost, data) {
    const models = Array.isArray(data.models) ? data.models : [];
    select.replaceChildren(...models.map((m) => {
      const option = document.createElement('option');
      option.value = m.id;
      option.textContent = m.label || m.id;
      return option;
    }));
    if (data.selected) select.value = data.selected;
    cost.textContent = data.cost || '';
  }

  /** The extension's (or the demo's) side of the help: the models, then each reply. */
  function onHelper(data) {
    if (data.type === 'help.models') {
      fillModels($('helper-model'), $('helper-cost'), data);
      return;
    }
    if (data.type !== 'help.reply' || data.id !== help.id || !help.open) return;
    help.busy = false;
    if (data.file) help.file = String(data.file);
    if (data.stopped) help.entries.push({ who: 'bad', text: t('p.helperStopped') });
    else if (data.error) help.entries.push({ who: 'bad', text: t('p.helperError', { error: data.error }) });
    else help.entries.push({ who: 'dunce', text: String(data.text ?? '') });
    renderHelper();
    scene.setHelper(data.error || data.stopped ? 'error' : 'answered');
  }

  /**
   * « Ask someone's opinion »: the question folds and gives its place to the document's block. The
   * document is written by an agent (extension: onOpinion), read over and sent by the person, who
   * pastes the reply below, now or after the action was stopped and resumed.
   */
  function openOpinion() {
    if (opinion.open || !helpAvailable()) return;
    closeHelper();
    opinion.open = true;
    foldQuestion(true);
    renderOpinion();
    send({ type: 'opinion.open' });
    $('opinion-note').focus({ preventScroll: true });
  }

  /** Another question, or none: what was prepared for the last one is put away. */
  function resetOpinion() {
    if (opinion.busy) send({ type: 'opinion.stop', id: opinion.id });
    if (opinion.busy) scene.setHelper(null);
    Object.assign(opinion, { open: false, busy: false, file: '', checks: null, error: '' });
    for (const id of ['opinion-note', 'opinion-name', 'opinion-text']) $(id).value = '';
    $('gate-opinion').hidden = true;
    $('opinion').hidden = true;
    $('gate').classList.remove('helping');
    foldQuestion(false);
    renderOpinion();
  }

  let opinionTimer = null;
  function renderOpinion() {
    clearInterval(opinionTimer);
    const status = $('opinion-status');
    status.classList.toggle('bad', !opinion.busy && !!opinion.error);
    const tick = () => { status.textContent = t('p.opinionWorking', { time: `${Math.floor((Date.now() - opinion.since) / 1000)} s` }); };
    if (opinion.busy) {
      tick();
      opinionTimer = setInterval(tick, 1000);
    } else status.textContent = opinion.error;
    // What was asked stays as sent while the document is prepared: still readable, not editable.
    $('opinion-note').readOnly = opinion.busy;
    $('opinion-model').disabled = opinion.busy;
    $('opinion-make').hidden = opinion.busy;
    $('opinion-make').dataset.i18n = opinion.file ? 'html.opinionAgain' : 'html.opinionMake';
    $('opinion-make').textContent = t($('opinion-make').dataset.i18n);
    $('opinion-make').classList.toggle('primary', !opinion.file);
    $('opinion-stop').hidden = !opinion.busy;
    $('opinion-ready').hidden = !opinion.file || opinion.busy;
    // What it is for, until there is a document; where the reply goes, from then on.
    $('opinion-intro').hidden = !!opinion.file;
    $('opinion-form').hidden = !opinion.file;
    $('opinion-file').textContent = opinion.file ? t('p.opinionReady', { file: opinion.file }) : '';
    const { removed = 0, missing = [] } = opinion.checks || {};
    $('opinion-checks').replaceChildren(...[
      ...(removed ? [t.n('p.opinionRemoved', removed)] : []),
      ...missing.map((source) => t('p.opinionMissing', { source })),
    ].map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    fitOpinion();
  }
  function fitOpinion() {
    $('opinion-use').disabled = !$('opinion-name').value.trim() || !$('opinion-text').value.trim();
  }

  function makeOpinion() {
    if (opinion.busy) return;
    Object.assign(opinion, { busy: true, since: Date.now(), id: opinion.id + 1, error: '' });
    renderOpinion();
    if (!help.open) scene.setHelper('thinking');
    send({ type: 'opinion.send', id: opinion.id, note: $('opinion-note').value.trim(), model: $('opinion-model').value });
  }

  /** The extension's (or the demo's) side: the models and an earlier document, then the new one. */
  function onOpinion(data) {
    if (data.type === 'opinion.state') {
      fillModels($('opinion-model'), $('opinion-cost'), data);
      opinion.heading = String(data.heading ?? '');
      if (data.file && !opinion.file) Object.assign(opinion, { file: String(data.file), checks: data.checks });
      renderOpinion();
      return;
    }
    if (data.type === 'opinion.copied') {
      $('opinion-copy').textContent = t('p.opinionCopied');
      setTimeout(() => { $('opinion-copy').textContent = t('html.opinionCopy'); }, 2000);
      return;
    }
    if (data.type !== 'opinion.reply' || data.id !== opinion.id || !opinion.busy) return;
    opinion.busy = false;
    if (data.error) opinion.error = t('p.opinionError', { error: data.error });
    else if (data.file) {
      Object.assign(opinion, { file: String(data.file), checks: data.checks });
      log('dunce-help', t('p.opinionReady', { file: opinion.file }));
    }
    renderOpinion();
    if (!help.open) scene.setHelper(null);
  }

  /** The reply received goes into the answer box, with its author, unsent; of a whole document returned, the answer only. */
  function useOpinion() {
    const name = $('opinion-name').value.trim();
    let text = $('opinion-text').value.trim();
    const lines = text.split('\n');
    const at = lines.findLastIndex((line) => opinion.heading && line.replace(/^[#\s]+/, '').trim() === opinion.heading);
    if (at >= 0) text = lines.slice(at + 1).join('\n').trim() || text;
    if (!name || !text) return;
    addToAnswer(t('p.opinionAnswer', { name, text }));
  }
  /** Adds a text to the answer box, unsent, and shows it. */
  function addToAnswer(add) {
    const area = $('gate-text');
    area.value = area.value.trim() ? `${area.value.trim()}\n${add}` : add;
    fitSend();
    foldQuestion(false);
    area.focus();
  }

  $('gate-opinion').addEventListener('click', openOpinion);
  $('opinion-close').addEventListener('click', () => { foldQuestion(false); $('gate-opinion').focus(); });
  $('opinion-make').addEventListener('click', makeOpinion);
  $('opinion-stop').addEventListener('click', () => {
    send({ type: 'opinion.stop', id: opinion.id });
    onOpinion({ type: 'opinion.reply', id: opinion.id });
  });
  $('opinion-read').addEventListener('click', () => showReport({ report: opinion.file, title: opinion.file.split('/').pop(), earlier: true }));
  $('opinion-copy').addEventListener('click', () => send({ type: 'opinion.copy', path: opinion.file }));
  for (const id of ['opinion-name', 'opinion-text']) $(id).addEventListener('input', fitOpinion);
  $('opinions-new').addEventListener('click', () => send({ type: 'opinion.new' }));
  $('opinions-import').addEventListener('click', () => send({ type: 'opinion.import' }));
  $('opinion-form').addEventListener('submit', (e) => { e.preventDefault(); useOpinion(); });

  $('gate-helper').addEventListener('click', openHelper);
  $('gate-toggle').addEventListener('click', () => foldQuestion(!$('gate-body').hidden));
  $('helper-toggle').addEventListener('click', () => { foldQuestion(true); $('helper-text').focus(); });
  $('helper-close').addEventListener('click', () => { closeHelper(); $('gate-helper').focus(); });
  $('helper-resume').addEventListener('click', () => { help.resume = true; renderHelper(); $('helper-text').focus(); });
  $('helper-fresh').addEventListener('click', () => { help.resume = false; renderHelper(); $('helper-text').focus(); });
  $('helper-stop').addEventListener('click', () => {
    send({ type: 'help.stop', id: help.id });
    onHelper({ type: 'help.reply', id: help.id, stopped: true });
  });
  $('helper-text').addEventListener('input', fitHelper);
  $('helper-text').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('helper-form').requestSubmit();
  });
  $('helper-form').addEventListener('submit', (e) => {
    e.preventDefault();
    sendToHelper();
  });

  /**
   * Plays a demo (window.EGMDemo): the same events as a real action, timed here, with made-up
   * reports. Nothing reaches the extension, so no model runs and no token is spent.
   */
  /** Id of the demo's own text request (a brainstorm's idea), told apart from the extension's. */
  const DEMO_ASK = 'demo';
  function playDemo(name) {
    stopDemo();
    const demo = window.EGMDemo.demo(name, t.lang);
    const me = { cancelled: false, answer: null, name, helpTimer: null };
    demoRun = me;
    // Like a real action, the demo starts once its text (a brainstorm's idea) is given: cancelling
    // it leaves the panel as it was.
    let started = false;
    const start = () => {
      if (!started) {
        demoFiles = demo.files; // not before: a demo cancelled at its idea leaves the real action's documents
        receive(demo.reset);
        receive({ ...demo.flow, demo: true });
        receive({ type: 'opinions', items: [] }); // as for a real action: a questionnaire can be written at once
      }
      // The demo's turns are short: the dunce brings the Elephant its coffee sooner.
      if (!started) scene.demo = true;
      started = true;
    };
    (async () => {
      for (const step of demo.steps) {
        if (step.ask !== undefined) {
          // The idea, filled in the office's text box: the demo goes on when the person starts it.
          showAsk({ id: DEMO_ASK, title: t('action.egm-brainstorm.label'), prompt: t('action.egm-brainstorm.prompt'), text: step.ask });
          await new Promise((resolve) => { me.answer = resolve; });
          me.answer = null;
          if (me.cancelled) return;
          continue;
        }
        start();
        if (step.waitAnswer) {
          await new Promise((resolve) => { me.answer = resolve; });
          me.answer = null;
        } else {
          await new Promise((resolve) => setTimeout(resolve, step[0]));
        }
        if (me.cancelled) return;
        if (!step.waitAnswer) {
          receive({ type: 'event', event: { ts: Date.now(), ...step[1] } });
          // Its questions and its end notify like a real action's (the extension sends them).
          if (['gate', 'question', 'run.end'].includes(step[1].type)) post({ type: 'demo.notify', event: step[1], label: demo.reset.action });
          playDemoActivity(step[1], me);
        }
      }
      // Its « What next? » card: a demo one, whose buttons start nothing (see renderNext).
      if (demo.flowEnd) receive({ ...demo.flowEnd, demo: true });
      if (demo.next) receive({ ...demo.next, demo: true });
      if (demoRun === me) demoRun = null;
    })();
  }

  /** The demo's made-up activity of a turn or a review, one line at a time. */
  async function playDemoActivity(event, me) {
    const who = event.type === 'lead.turn.start' ? { who: 'lead', turn: event.turn }
      : event.type === 'goldfish.start' ? { who: 'goldfish', id: event.id, attempt: event.attempt } : null;
    if (!who) return;
    // The Elephant's turn after a question shows what the answer asked for (see demo.js).
    for (const { wait, ...item } of window.EGMDemo.activity(event, t.lang, me.name, me.lastAnswer)) {
      // Lines come at their pace (the postures in the office), or quickly without one.
      await new Promise((resolve) => setTimeout(resolve, wait ?? 300 + Math.random() * 500));
      if (me.cancelled) return;
      addActivity([{ ...item, ...who }]);
    }
  }

  /** Ends the demo being played; `status` (stopped) shows it ended like a real action would. */
  function stopDemo(status) {
    if (!demoRun) return;
    demoRun.cancelled = true;
    demoRun.answer?.();
    demoRun = null;
    if (askId === DEMO_ASK) hideAsk();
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
    if (message.type === 'comment' && own) {
      const done = window.EGMMarkdown.editComment(demoFiles[message.path], message);
      if (done.text !== undefined) demoFiles[message.path] = done.text;
      setTimeout(() => receive({ type: 'report', path: message.path, found: true, text: demoFiles[message.path], summary: message.summary, notice: done.error }), 50);
      return true;
    }
    if (message.type === 'opinion.fill' && own) {
      const done = window.EGMMarkdown.fillAnswers(demoFiles[message.path], message.changes);
      if (done.text !== undefined) demoFiles[message.path] = done.text;
      setTimeout(() => receive({ type: 'report', path: message.path, found: true, text: demoFiles[message.path], notice: done.error, filled: true }), 50);
      return true;
    }
    if (message.type === 'opinion.question' && own) {
      const done = window.EGMMarkdown.editQuestion(demoFiles[message.path], message.op);
      if (done.text !== undefined) demoFiles[message.path] = done.text;
      setTimeout(() => receive({ type: 'report', path: message.path, found: true, text: demoFiles[message.path], notice: done.error }), 50);
      return true;
    }
    if (message.type === 'opinion.delete' && own) {
      delete demoFiles[message.path];
      receive({ type: 'opinions', items: opinionDocs.filter((item) => item.report !== message.path) });
      return true;
    }
    // Nothing to answer yet in the demo: « Add a document » brings a questionnaire too.
    const toAnswer = opinionDocs.some((item) => !item.received && !item.title);
    if (demoFiles && (message.type === 'opinion.new' || (message.type === 'opinion.import' && !toAnswer))) {
      const n = opinionDocs.filter((item) => item.title).length + 1;
      const file = `.egm-office/runs/demo/opinions/1${n}-questionnaire.md`;
      const title = `${t('opinion.newDefault')} ${n}`;
      demoFiles[file] = window.EGMMarkdown.newQuestions(title, window.EGMI18n.documentLanguage(t.lang));
      receive({ type: 'opinions', items: [{ report: file, question: '', note: '', title, mtime: Date.now() }, ...opinionDocs] });
      receive({ type: 'opinions.show', path: file, created: true });
      return true;
    }
    if (message.type === 'opinion.import' && demoFiles) {
      // No file to pick in the demo: a colleague's made-up reply arrives.
      const asked = opinionDocs.find((item) => !item.received && !item.title);
      const made = window.EGMDemo.opinionReply(t.lang, demoFiles[asked.report], window.EGMMarkdown.fillAnswers, window.EGMMarkdown.readAnswers);
      demoFiles[made.file] = made.text;
      receive({ type: 'opinions', items: [{ ...asked, report: made.file, received: true, name: made.name, mtime: Date.now() }, ...opinionDocs.filter((item) => item.report !== made.file)] });
      receive({ type: 'opinions.show', path: made.file });
      return true;
    }
    if (!demoRun) return false;
    if (message.type === 'asked' && message.id === DEMO_ASK) {
      if (message.cancel) stopDemo();
      else demoRun.answer?.();
      return true;
    }
    if (!demoFiles) return false; // its idea is still asked: the panel is the real action's
    if (String(message.type).startsWith('opinion.')) {
      const run = demoRun;
      clearTimeout(run.opinionTimer);
      const made = window.EGMDemo.opinion(t.lang, help.question, help.options);
      if (message.type === 'opinion.open') setTimeout(() => receive({ type: 'opinion.state', ...window.EGMDemo.helpModels(t.lang), heading: made.heading }), 50);
      if (message.type === 'opinion.send') {
        run.opinionTimer = setTimeout(() => {
          demoFiles[made.file] = made.text;
          receive({ type: 'opinions', items: [{ report: made.file, question: help.question, note: message.note, mtime: Date.now() }, ...opinionDocs.filter((item) => item.report !== made.file)] });
          receive({ type: 'opinion.reply', id: message.id, file: made.file, checks: { removed: 0, missing: [] } });
        }, 1800);
      }
      if (message.type === 'opinion.copy') {
        send({ type: 'copy', text: demoFiles[message.path] ?? '' });
        receive({ type: 'opinion.copied' });
      }
      return true;
    }
    if (String(message.type).startsWith('help.')) {
      // The demo plays the extension's part: made-up replies, after a short think.
      const run = demoRun;
      clearTimeout(run.helpTimer);
      if (message.type === 'help.open') setTimeout(() => receive({ type: 'help.models', ...window.EGMDemo.helpModels(t.lang) }), 50);
      if (message.type === 'help.send') {
        const text = window.EGMDemo.helpReply(run.name, t.lang, { question: message.question, first: message.first, resumed: message.resume });
        run.helpTimer = setTimeout(() => receive({ type: 'help.reply', id: message.id, text }), 1800);
      }
      return true;
    }
    if (message.type === 'answer') {
      demoRun.lastAnswer = message.text;
      receive({ type: 'event', event: { type: 'answer', answer: message.text } });
      demoRun.answer?.();
      return true;
    }
    if (message.type === 'stop') {
      stopDemo('stopped');
      return true;
    }
    return false;
  }

  /** Applies one message from the extension; `restoring` replays a panel closed and opened again. */
  /**
   * Little room: the panel is low (most often VS Code's bottom panel is open, see the screenshot
   * in the guide), so the office gets small. Offers to hide that panel (Ctrl+J), once per opening
   * of the office, unless the person said « Don't offer again » (kept by the extension).
   */
  const ROOM_HINT_BELOW = 640;
  const roomHint = {
    enabled: false,
    dismissed: false,
    el: document.getElementById('room-hint'),
    update() {
      if (!this.el) return;
      const small = window.innerHeight < ROOM_HINT_BELOW;
      if (small && this.enabled && !this.dismissed) {
        const key = /Mac/i.test(navigator.platform || navigator.userAgent) ? '⌘J' : 'Ctrl+J';
        document.getElementById('room-hint-text').textContent = t('p.roomHint', { key });
      }
      this.el.hidden = !(small && this.enabled && !this.dismissed);
    },
  };
  window.addEventListener('resize', () => roomHint.update());
  document.getElementById('room-hint-close-panel')?.addEventListener('click', () => {
    post({ type: 'closePanel' });
    // Still low (a small screen, not the panel): not offered again in this opening.
    setTimeout(() => { if (window.innerHeight < ROOM_HINT_BELOW) { roomHint.dismissed = true; roomHint.update(); } }, 600);
  });
  document.getElementById('room-hint-never')?.addEventListener('click', () => {
    post({ type: 'panelHint.never' });
    roomHint.enabled = false;
    roomHint.update();
  });
  document.getElementById('room-hint-dismiss')?.addEventListener('click', () => {
    roomHint.dismissed = true;
    roomHint.update();
  });

  function receive(data, restoring = false) {
    if (data.type === 'reset') {
      document.body.classList.remove('asking');
      scene.demo = false; // a real action (the demo sets it again just after)
      help.extension = !!data.help;
      endedPaused = false;
      hideNext();
      hideWelcome();
      Object.assign(help, { previous: null, asked: 0 });
      roster.clear();
      brainstormLenses.clear();
      reports.clear();
      activity.clear();
      liveKeys.clear();
      activityViews.clear();
      openFish.clear();
      deliverables.length = 0;
      sourceDoc = null;
      targetDoc = null;
      earlierDocs = [];
      opinionDocs = [];
      opinionsOpen = false;
      renderOpinionDocs();
      Object.assign(usage, { lead: null, goldfish: null, limit: null });
      renderUsage();
      renderLeadFiles();
      renderRoster();
      hideGate();
      approvals.length = 0;
      renderApproval();
      $('log').replaceChildren();
      $('notes').replaceChildren();
      closeReport();
      flow = null;
      setStage(null);
      scene.reset();
      $('action').textContent = `EGM Office — ${data.action}${data.workflow && !String(data.action).includes(data.workflow) ? ` (${data.workflow})` : ''}`;
      showActionIcon(data.workflow);
      meta = data;
      resolved = {};
      $('meta').removeAttribute('data-i18n');
      $('meta').textContent = metaText(data);
      // Export: a real action only (the demo and the chat's Goldfish keep no run files).
      $('export-log').hidden = !!demoRun;
      setStatus('p.state.starting', 'run');
      setRunning(true);
    } else if (data.type === 'flow') {
      flow = Array.isArray(data.steps) ? data : null;
      renderFlow();
    } else if (data.type === 'history' && Array.isArray(data.events)) {
      for (const event of data.events) onEvent(event, true);
      log('lead', t('p.resumeSeparator'));
    } else if (data.type === 'report') {
      if (data.filled && data.notice && !shownReport && closedAnswers?.path === data.path) {
        showReport({ report: data.path, title: fileName(data.path), earlier: true });
        answers = closedAnswers;
      }
      if (shownReport && shownReport.report === data.path) {
        // Counted again from the file: a report from an older version may have been miscounted.
        if (data.summary && countable(shownReport)) countChips($('report-counts'), data.summary);
        // The same file again (a comment was added): stay where the person was.
        const again = $('report-body').dataset.path === data.path;
        const scroll = $('report').scrollTop;
        // Comments for the Elephant go in its own documents only, not in the Goldfish's reports.
        const keep = data.filled && answersSaved(data);
        const form = !keep && isOpinion(shownReport) && data.found && data.text ? renderOpinionFile($('report-body'), data.text, answers?.fields) : false;
        if (keep || form || (isOpinion(shownReport) && data.found && data.text)) { /* shown by renderOpinionFile */ }
        else if (data.found && data.text) renderMarkdown($('report-body'), data.text, !!shownReport.deliverable);
        else $('report-body').textContent = t('p.notFound');
        buildToc();
        $('report-body').dataset.path = data.path;
        if (again) $('report').scrollTop = scroll;
        if (refreshing === data.path) {
          // Said even when nothing changed.
          $('report-refresh').textContent = t('p.refreshed');
          setTimeout(() => { $('report-refresh').textContent = t('html.refresh'); }, 1500);
        }
        refreshing = '';
        $('report-notice').hidden = !data.notice;
        $('report-notice').textContent = data.notice ? t(`p.comment.${data.notice}`) : '';
        if (!data.notice && !keep && !form && isOpinion(shownReport) && data.found && data.text) {
          answers = null;
          $('report-notice').textContent = t('p.answersNone');
          $('report-notice').hidden = false;
        }
        if (isOpinion(shownReport)) questionAnswered(data);
        // A questionnaire just created: straight to its context, then its first question.
        if (firstQuestion === data.path && $('context-edit')) {
          firstQuestion = '';
          $('context-edit').click();
        }
      }
    } else if (data.type === 'seen' && typeof data.path === 'string') {
      // A report read before the panel was closed: its envelope is open again. Order matters:
      // a report that arrived after this reading comes later in the replay and seals it again.
      const goldfish = reports.get(data.path);
      if (goldfish) scene.markRead(goldfish.key);
      else if (deliverables.some((item) => item.report === data.path)) scene.markLeadRead();
    } else if (data.type === 'version') {
      versionInfo.version = String(data.version ?? '');
      versionInfo.update = data.update ? String(data.update) : undefined;
      renderVersion();
    } else if (data.type === 'panelHint') {
      roomHint.enabled = !!data.enabled;
      roomHint.update();
    } else if (data.type === 'config') {
      // egmOffice.fontSize: base text size of the panel, every other size follows it.
      const size = Number(data.fontSize);
      if (Number.isFinite(size) && size >= 8 && size <= 32) document.documentElement.style.setProperty('--fs', `${size}px`);
      // egmOffice.theme: decor of the room (unknown names keep the classic office); « none »
      // removes the room: lists and question at the top, journal over the bottom half.
      // « random » draws one of the rooms (never « none ») once per opening of the panel.
      // « Change the office theme » › Random again: another room than the one shown.
      if (data.reroll) { lastRoom = randomRoom; randomRoom = null; }
      if (data.theme) {
        const none = data.theme === 'none';
        document.body.classList.toggle('no-scene', none);
        window.EGMSprites.setTheme(none ? 'classic' : data.theme === 'random' ? randomTheme() : data.theme);
        fitLog();
      }
      // egmOffice.renderer: « vector » (the default) or pixel art.
      if (data.renderer) vector.use(data.renderer === 'vector');
      if (data.lang && data.lang !== t.lang) {
        t = window.EGMI18n.translator(data.lang);
        applyLanguage();
      }
    } else if (data.type === 'answered') {
      // Answered while the gate shows here (from another view of the panel): close it.
      if (!$('gate').hidden) {
        hideGate();
        setStatus('p.state.working', 'run');
        log('ask', t('p.yourAnswer', { text: String(data.text ?? '').replace(/^option \d+: /, '') }));
      }
    } else if (typeof data.type === 'string' && data.type.startsWith('opinion.')) {
      onOpinion(data);
    } else if (data.type === 'help.models' || data.type === 'help.reply') {
      onHelper(data);
    } else if (data.type === 'help.previous' && Array.isArray(data.entries)) {
      // The latest conversation of a resumed action, offered again at its next question.
      help.previous = data.entries.filter((e) => e && typeof e.text === 'string').map((e) => ({ who: ['you', 'dunce', 'bad'].includes(e.who) ? e.who : 'dunce', text: e.text }));
    } else if (data.type === 'event') {
      onEvent(data.event, false, restoring);
    } else if (data.type === 'next') {
      showNext(data);
    } else if (data.type === 'settings') {
      settings = data;
      renderSettings(!!data.force);
    } else if (data.type === 'welcome') {
      showWelcome();
    } else if (data.type === 'earlier' && Array.isArray(data.items)) {
      earlierDocs = data.items.filter((item) => item && typeof item.report === 'string');
      // At the start of an action (nothing of its own yet), unfolded: what to read before going on.
      $('lead-earlier').open = deliverables.length === 0 && !sourceDoc && !targetDoc;
      renderLeadFiles();
    } else if (data.type === 'opinions' && Array.isArray(data.items)) {
      opinionDocs = data.items.filter((item) => item && typeof item.report === 'string');
      opinionsOpen = true;
      // Deleted: the question's own panel no longer offers it.
      if (opinion.file && !opinionDocs.some((item) => item.report === opinion.file)) {
        Object.assign(opinion, { file: '', checks: undefined });
        renderOpinion();
      }
      renderOpinionDocs();
    } else if (data.type === 'opinions.show' && typeof data.path === 'string') {
      if (data.created) firstQuestion = data.path;
      showReport({ report: data.path, title: fileName(data.path), earlier: true });
    } else if (data.type === 'activity' && Array.isArray(data.items)) {
      addActivity(data.items);
    } else if (data.type === 'restore' && Array.isArray(data.messages)) {
      for (const item of data.messages) receive(item, true);
      // Lets the walks finish at once: Goldfish at their desks, or gone when their wave is over.
      scene.advance(10_000);
      if (!data.running) setRunning(false);
    }
  }

  /**
   * File paths for the text boxes (topic of the action, answer to the Elephant, helper), at the
   * cursor: from the explorer's or a tab's context menu « Add the path to EGM Office » (command
   * egmOffice.addPath, files or folders), or from the box's own context menu « Attach files… » or
   * « Attach folders… » (commands egmOffice.attachFiles, egmOffice.attachFolders, anywhere on the
   * disk). No drop: a drag from VS Code's explorer never
   * reaches the panel (VS Code blocks webviews during its drags), and one from the system's
   * explorer carries no path.
   */
  const PATH_BOXES = ['ask-text', 'gate-text', 'helper-text', 'opinion-note'];
  let lastBox = null;
  const visible = (area) => !!area && !area.disabled && area.getClientRects().length > 0;
  for (const kind of ['focusin', 'contextmenu']) {
    document.addEventListener(kind, (e) => { if (e.target instanceof HTMLTextAreaElement) lastBox = e.target; });
  }
  /** Puts `paths` in `area` at the cursor, apart from the words around them. */
  function insertPaths(area, paths) {
    if (!paths.length || !area.isConnected) return;
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const before = area.value.slice(0, start);
    const after = area.value.slice(end);
    const text = (before && !/\s$/.test(before) ? ' ' : '') + paths.join('\n') + (after && !/^\s/.test(after) ? ' ' : '');
    area.focus();
    area.setRangeText(text, start, end, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }

  window.addEventListener('message', (message) => {
    const data = message.data || {};
    if (data.type === 'insertPaths') {
      // From a context menu (the explorer's, a tab's, or the text box's « Attach files… »): at the
      // cursor of the box last used, or of the one shown.
      const free = (box) => visible(box) && !box.readOnly;
      const area = free(lastBox) ? lastBox : PATH_BOXES.map($).find(free);
      if (!area) return post({ type: 'pathsNoBox' });
      return insertPaths(area, Array.isArray(data.paths) ? data.paths.filter((item) => typeof item === 'string') : []);
    }
    if (data.type === 'demo') return playDemo(data.name);
    if (data.type === 'ask') return showAsk(data);
    if (data.type === 'askDone') return data.id === askId ? hideAsk() : undefined;
    // A real action (or the last one, restored) replaces the demo.
    if (['reset', 'restore', 'history'].includes(data.type)) { stopDemo(); demoFiles = null; }
    return receive(data);
  });

  // The journal goes down to the bottom of the panel (or of the column beside it, when that one
  // is taller) instead of a fixed height: it scrolls only once it has filled the room it has.
  function fitLog() {
    keepLogEnd(measureLog);
  }
  function measureLog() {
    const list = $('log');
    // Panel hidden (another tab in front, session locked): nothing is laid out, every size reads
    // 0, and the journal and the Goldfish column beside it would keep a height taller than the
    // panel once shown again, their end and the bottom of their scroll bar out of sight. Measured
    // again when the panel shows (fitObserver, visibilitychange).
    if (document.hidden || !list?.getClientRects().length) return;
    fitGate();
    fitRoom();
    const card = list?.closest('.card');
    if (!card) return;
    const top = list.getBoundingClientRect().top + window.scrollY;
    // The card's own bottom (padding, border), not the space between the list and the card's
    // bottom: the card stretches to the column beside it, and that space would cut the journal.
    const cardStyle = getComputedStyle(card);
    const below = (Number.parseFloat(cardStyle.paddingBottom) || 0) + (Number.parseFloat(cardStyle.borderBottomWidth) || 0);
    const padding = Number.parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const stack = document.querySelector('.columns .stack');
    // Beside the journal, the column of files stops at the bottom of the panel, as the journal
    // does (its own scroll bar); under it (one column), no limit: the page scrolls.
    if (stack) {
      const oneCol = card.getBoundingClientRect().top >= stack.getBoundingClientRect().top + 1 && card.getBoundingClientRect().left <= stack.getBoundingClientRect().left;
      const stackTop = stack.getBoundingClientRect().top + window.scrollY;
      stack.style.setProperty('--stack-max', oneCol ? 'none' : `${Math.max(200, Math.floor(window.innerHeight - padding - stackTop))}px`);
    }
    const stackBottom = stack ? stack.getBoundingClientRect().bottom + window.scrollY - below : 0;
    // In page coordinates: the bottom of the panel as it opens, or the bottom of the column beside.
    const room = Math.max(window.innerHeight - padding - below, stackBottom) - top;
    // On one column (narrow panel) the journal comes last and the page scrolls anyway: keep at
    // least the former height there.
    const oneColumn = stack && card.getBoundingClientRect().top >= stack.getBoundingClientRect().bottom;
    list.style.setProperty('--log-max', `${Math.max(oneColumn ? 360 : 160, Math.floor(room))}px`);
  }
  /**
   * A long question, not enlarged: its frame grows past the office's height, as tall as its text
   * needs and no more. Beside the office, down to the room the lists and the journal keep at
   * least; under it (narrow panel), up to the panel's height, so that the question and its
   * buttons still show together. Without a theme, the question's row takes from the journal's.
   */
  const LISTS_MIN = 210;
  /** Runs `fit`, which may shorten the journal: read down to its last line, it stays there. */
  function keepLogEnd(fit) {
    const list = $('log');
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 8;
    fit();
    if (atEnd) list.scrollTop = list.scrollHeight;
  }
  function fitGate() {
    const gate = $('gate');
    const root = document.documentElement.style;
    if (document.hidden || document.body.classList.contains('roomy') || !gate.getClientRects().length) return;
    const padding = Number.parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    if (document.body.classList.contains('no-scene')) {
      root.removeProperty('--gate-row');
      const question = $('gate-question');
      const need = gate.offsetHeight + Math.max(0, gate.scrollHeight - gate.clientHeight) + Math.max(0, question.scrollHeight - question.clientHeight);
      const most = document.querySelector('main').clientHeight - LISTS_MIN;
      if (need > gate.offsetHeight + 1 && most > gate.offsetHeight) root.setProperty('--gate-row', `${Math.floor(Math.min(need, most))}px`);
      return;
    }
    const box = gate.getBoundingClientRect();
    const stage = document.querySelector('.stage').getBoundingClientRect();
    const under = box.top >= stage.bottom - 1;
    const gap = Number.parseFloat(getComputedStyle(document.querySelector('.columns')).marginTop) || 0;
    const most = window.innerHeight - padding - (under ? 24 : box.top + window.scrollY + gap + LISTS_MIN);
    root.setProperty('--gate-max', `${Math.max(0, Math.floor(most))}px`);
  }

  /**
   * A frame beside the office taller than it (a long question) pushes the journal down, not the
   * files' column: it stays right under the office, no wider than what the frame leaves.
   */
  function liftStack() {
    const columns = document.querySelector('.columns');
    const stack = columns?.querySelector('.stack');
    if (!stack) return;
    // Worked out without putting the column back first: the page would overflow for an instant,
    // its scroll bar narrow the question, and the lines it then wraps would be counted. Each pass
    // would undo the previous one, and the journal's scroll event call the next, endlessly.
    let lift = 0;
    let width = 0;
    const stage = document.querySelector('.stage');
    const beside = [...document.querySelectorAll('.top > .gate')].filter((frame) => frame.getClientRects().length).map((frame) => frame.getBoundingClientRect());
    if (!document.body.classList.contains('no-scene') && stage.getClientRects().length && beside.length) {
      const office = stage.getBoundingClientRect();
      const left = columns.getBoundingClientRect().left;
      const journal = $('log-card').getBoundingClientRect().left;
      const room = Math.floor(Math.min(...beside.map((frame) => frame.left)) - 12 - left);
      // Not with the frame under the office, nor on one column.
      if (beside.every((frame) => frame.top < office.bottom - 1) && journal > left && room >= 260) {
        lift = Math.max(0, Math.floor(document.querySelector('.top').getBoundingClientRect().bottom - office.bottom));
        if (lift && journal - 12 - left > room) width = room;
      }
    }
    const set = (name, value) => { if (stack.style[name] !== value) stack.style[name] = value; };
    set('marginTop', lift ? `${-lift}px` : '');
    set('maxWidth', width ? `${width}px` : '');
  }

  /**
   * « More room » (setRoomy): the question goes down to the folded blocks, at the bottom of the
   * panel. Beside the office or under it (narrow panel), from wherever the question starts.
   */
  function fitRoom() {
    // First: enlarged, the journal is folded and fitLog stops short, yet the column must come down.
    liftStack();
    const gate = roomyFrame();
    const columns = document.querySelector('.columns');
    if (!document.body.classList.contains('roomy') || !gate || !columns) return;
    // Panel hidden: nothing to measure (see fitLog); measured again when it shows.
    if (document.hidden || !gate.getClientRects().length) return;
    const padding = Number.parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const gap = Number.parseFloat(getComputedStyle(columns).marginTop) || 0;
    const top = gate.getBoundingClientRect().top + window.scrollY;
    const room = window.innerHeight - padding - columns.offsetHeight - gap - top;
    document.documentElement.style.setProperty('--room-h', `${Math.floor(room)}px`);
    applyAnswerH();
  }

  /**
   * Enlarged question: the bar between the question and the answer sets the text box's height
   * (dragged, or the up and down arrows), kept for the next questions; a double click gives back
   * the automatic height (the room the question leaves). 0: automatic.
   */
  function applyAnswerH() {
    const gate = $('gate');
    gate.classList.toggle('sized', answerH > 0);
    if (!answerH) {
      gate.style.removeProperty('--answer-h');
      return;
    }
    gate.style.setProperty('--answer-h', `${answerH}px`);
    if (!document.body.classList.contains('roomy') || gate.hidden || document.hidden || !gate.getClientRects().length) return;
    // Never more than the room: the question keeps its smallest height, nothing overflows the frame.
    const most = answerRoom();
    if (answerH > most) gate.style.setProperty('--answer-h', `${Math.floor(most)}px`);
  }
  /**
   * The tallest the text box can be in the layout shown: its height, plus what the question has
   * above its smallest height, less what overflows the frame.
   */
  function answerRoom() {
    const gate = $('gate');
    const question = $('gate-question');
    const least = Number.parseFloat(getComputedStyle(question).minHeight) || 0;
    const spare = question.clientHeight - least - Math.max(0, gate.scrollHeight - gate.clientHeight);
    return Math.max(ANSWER_MIN, $('gate-text').offsetHeight + spare);
  }
  /**
   * Sets the text box's height (0: automatic), within the room; `keep` saves it for next time.
   * `most`: the room measured beforehand (a drag), not measured again on the new height.
   */
  function setAnswerH(px, keep, most) {
    answerH = px ? Math.max(ANSWER_MIN, Math.round(most ? Math.min(px, most) : px)) : 0;
    if (most) {
      const gate = $('gate');
      gate.classList.toggle('sized', answerH > 0);
      if (answerH) gate.style.setProperty('--answer-h', `${answerH}px`);
      else gate.style.removeProperty('--answer-h');
    } else applyAnswerH();
    if (answerH) answerH = Math.min(answerH, Number.parseFloat($('gate').style.getPropertyValue('--answer-h')) || answerH);
    if (keep) vscode?.setState({ ...(vscode.getState() || {}), answerH });
  }
  /** A drag starts only past this many pixels: a click (or the second one of a double click) changes nothing. */
  const DRAG_MIN = 4;
  const split = $('gate-split');
  split.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    split.setPointerCapture(e.pointerId);
    split.classList.add('dragging');
    const startY = e.clientY;
    // Measured once, in the layout shown when the drag starts: the room does not change while dragging.
    const start = $('gate-text').offsetHeight;
    const most = answerRoom();
    let moved = false;
    const move = (ev) => {
      const dy = startY - ev.clientY;
      if (!moved && Math.abs(dy) < DRAG_MIN) return;
      moved = true;
      setAnswerH(start + dy, false, most);
    };
    const end = () => {
      split.removeEventListener('pointermove', move);
      split.removeEventListener('pointerup', end);
      split.removeEventListener('pointercancel', end);
      split.classList.remove('dragging');
      if (moved) setAnswerH(answerH, true, most);
    };
    split.addEventListener('pointermove', move);
    split.addEventListener('pointerup', end);
    split.addEventListener('pointercancel', end);
  });
  split.addEventListener('dblclick', () => setAnswerH(0, true));
  split.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAnswerH($('gate-text').offsetHeight + step, true);
  });
  applyAnswerH();
  /**
   * Without a theme, an icon tells what is going on instead of the room: what the scene would
   * show (it keeps following the events, hidden), drawn with the same sprites, framed in the
   * colour of the action (the stage's), yellow for a question, green when done.
   */
  function nowState() {
    const lead = scene.lead;
    // The text an action asks for (the brainstorm's idea): the Elephant awake, a light bulb.
    if (!$('ask').hidden) return 'idea';
    if (scene.asleep) return 'idle';
    // Willy helping to answer the elephant's question takes the icon while his help is unfolded;
    // the question unfolded again gives it back to the Elephant.
    if (scene.helper() && $('gate-body').hidden) return 'helping';
    if (lead.bubble === 'question') return 'question';
    if (lead.mode === 'happy' && (lead.bubble === 'cup' || scene.party)) return 'done';
    if (lead.bubble === 'stop') return 'stopped';
    if (lead.mode === 'upset') return 'error';
    // At work, or on the way to their desk with no result yet (`pending` holds one that came early).
    if ([...scene.fish.values()].some((fish) => fish.state === 'working' || (fish.state === 'walk-in' && !fish.pending))) return 'goldfish';
    if (running || lead.mode === 'typing') return 'thinking';
    return 'idle';
  }
  // The brainstorm's idea in the blue of its frame (#ask).
  const NOW_COLORS = { question: '#f5b83d', idea: 'var(--accent)', helping: '#f5b83d', done: '#3fbf6f', error: '#e5484d', stopped: '#8a8f9c', idle: '#8a8f9c' };
  const NOW_DRAW = {
    idle: ['elephant', 'sleep', 'zzz'], thinking: ['elephant', 'typing', 'thinking'], question: ['elephant', 'waiting', 'question'],
    idea: ['elephant', 'happy', 'idea'],
    helping: ['dunce', null, 'question'],
    goldfish: ['goldfish', null, 'thinking'], done: ['elephant', 'happy', 'cup'], stopped: ['elephant', 'idle', 'stop'], error: ['elephant', 'upset', 'bad'],
  };
  let nowShown = '';
  let nowColor = '';
  /** The status icon stands for the office without a theme, and while an enlarged question hides it. */
  function nowInstead() {
    const body = document.body.classList;
    return body.contains('no-scene') || (body.contains('roomy') && !!roomyFrame());
  }
  function drawNow() {
    if (!nowInstead()) return;
    const state = nowState();
    const color = NOW_COLORS[state] || STAGE_COLORS[scene.light.stage] || scene.light.color || '#4f8fe8';
    const time = performance.now();
    const canvas = $('now-icon');
    const ctx = canvas.getContext('2d');
    canvas.classList.toggle('smooth', vector.drawsIcon());
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const S = window.EGMSprites;
    const [who, mode, bubble] = NOW_DRAW[state];
    if (who === 'goldfish') S.goldfish(ctx, 11, 19, color, 'down', false, true, time, 1);
    else if (who === 'dunce') S.dunce(ctx, 11, 18, 'down', false, false, time);
    else S.elephant(ctx, 11, 17, mode, time);
    S.bubble(ctx, 29, 13, who === 'dunce' && scene.helper() === 'thinking' ? 'thinking' : bubble, time);
    if (color !== nowColor) $('now').style.setProperty('--now-color', nowColor = color);
    // The label again when the state or the interface language changes.
    if (`${state}|${t.lang}` !== nowShown) {
      nowShown = `${state}|${t.lang}`;
      $('now-label').textContent = t(`p.now.${state}`);
    }
  }
  // At each frame, as the scene: smooth moves, and the right character as soon as the state changes.
  const nowLoop = () => { drawNow(); requestAnimationFrame(nowLoop); };
  requestAnimationFrame(nowLoop);

  // What sits above or beside the journal can change size (gate shown, wider panel, font size).
  const fitObserver = new ResizeObserver(() => fitLog());
  // The journal's own card too: it gets its size back when the panel shows again.
  for (const node of [document.querySelector('header.bar'), document.querySelector('main .top'), document.querySelector('.columns .stack'), $('log')?.closest('.card')]) {
    if (node) fitObserver.observe(node);
  }
  window.addEventListener('resize', fitLog);
  document.addEventListener('visibilitychange', fitLog);
  fitLog();
  // In VS Code's webview, the journal could be left unpainted, blank lines where the text should
  // be, the scroll bar moving over nothing, until the panel was resized or closed and opened again:
  // after a block unfolded (a turn, « see what it is doing »), after lines were added and scrolled
  // into view, or when the panel came back from the background. Each time, its layer is rebuilt
  // as a resize does, at most once per REPAINT_MS.
  const REPAINT_MS = 150;
  let repaintTimer = null;
  /** Rebuilds the layer of `node` and of the activity blocks in it, for one frame. */
  function repaintNode(node) {
    node.classList.add('repaint');
    setTimeout(() => node.classList.remove('repaint'), 50);
  }
  function repaintLog() {
    if (repaintTimer) return;
    repaintTimer = setTimeout(() => {
      const list = $('log');
      list.classList.add('repaint');
      setTimeout(() => {
        list.classList.remove('repaint');
        repaintTimer = null;
        fitLog();
      }, 50);
    }, REPAINT_MS);
  }
  $('log').addEventListener('toggle', repaintLog, true);
  $('log').addEventListener('scroll', repaintLog, { passive: true });
  new MutationObserver(repaintLog).observe($('log'), { childList: true, subtree: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) repaintLog(); });
  window.addEventListener('focus', repaintLog);

  applyLanguage();
  send({ type: 'ready' });
  window.EGMPanel = { onEvent, scene, vector };
}());
