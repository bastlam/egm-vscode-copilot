import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, mkdirSync, rmSync, readFileSync, existsSync, readdirSync, writeFileSync, utimesSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { OfficeRun, ignoreWorkFolder, interruptedAnswer, listRuns, pendingQuestion, sourceDocument, targetDocument, writeAtomic } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';

const fake = resolve(import.meta.dirname, 'fake-copilot.mjs');

function options(project: string, extra: Partial<RunOptions>): RunOptions {
  return {
    project, runtime: join(project, 'runtime'), workflow: 'egm-review', args: '', model: 'test-model',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }) => gate?.options[0] ?? 'ok',
    bin: process.execPath, binArgs: [fake], ...extra,
  };
}

function withProject(body: (project: string) => Promise<void>): Promise<void> {
  const project = mkdtempSync(join(tmpdir(), 'egm-office-run-'));
  return body(project).finally(() => rmSync(project, { recursive: true, force: true }));
}

test('a run dispatches, retries a failing Goldfish once, holds back an early question and ends on DONE', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const asked: string[] = [];
    const run = new OfficeRun(options(project, {
      answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[0] ?? ''; },
    }));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'done');
    const types = events.map((e) => e.type);
    assert.deepEqual(asked, ['Étape 7 terminée. Suite ?'], 'the question asked with the dispatch is never shown');
    const ends = events.filter((e) => e.type === 'goldfish.end');
    assert.equal(ends.filter((e) => e.key === 'zoom_out').length, 2, 'failed reviewer retried once');
    assert.ok(ends.some((e) => e.key === 'style' && e.status === 'completed'));
    assert.equal(types.at(-1), 'run.end');
    assert.match(readFileSync(join(run.runDir, 'results', '01-style.md'), 'utf8'), /constat du relecteur \(test-model\)/);
    const styleEnd = ends.find((e) => e.key === 'style' && e.status === 'completed');
    assert.ok(styleEnd && styleEnd.type === 'goldfish.end');
    assert.deepEqual(styleEnd.summary, { blocker: 0, major: 1, nit: 0, excerpt: 'constat du relecteur (test-model).' });
    const stages = events.filter((e) => e.type === 'stage').map((e) => (e.type === 'stage' ? e.label : ''));
    // The gate (options ignored) sets stage 7; the next turn, after « Passer à l’étape 8 », moves to stage 8.
    assert.deepEqual(stages, ['Étape 7 — Revue critique', 'Étape 8 — Vue d’ensemble intermédiaire']);
    assert.ok(existsSync(join(run.runDir, 'events.jsonl')));
    // The synthesis the lead wrote is a deliverable of that turn; Goldfish reports are not.
    const deliverables = events.filter((e) => e.type === 'deliverable');
    assert.deepEqual(deliverables.map((e) => (e.type === 'deliverable' ? [e.path, e.turn] : [])), [[join(project, 'synthesis_report.md'), 2]]);
  }));

test('before any reviewer runs, only the question of the lead sets the stage', () =>
  withProject(async (project) => {
    for (const [question, expected] of [['Comment poursuivre ?', []], ['Étape 5 : commencer ?', ['5']]] as const) {
      const stages: string[] = [];
      const run = new OfficeRun(options(project, { args: `EXPLAINS ASK ${question}` }));
      run.on('event', (event: OfficeEvent) => { if (event.type === 'stage') stages.push(event.stage); });
      assert.equal(await run.start(), 'done');
      assert.deepEqual(stages, expected);
    }
  }));

test('each lead turn and each Goldfish attempt records what it consumed', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, {}));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'done');
    const usages = events.filter((e) => e.type === 'usage');
    const lead = usages.filter((e) => e.type === 'usage' && e.who === 'lead');
    assert.equal(lead.length, events.filter((e) => e.type === 'lead.turn.end').length, 'one per lead turn');
    assert.ok(usages.some((e) => e.type === 'usage' && e.who === 'goldfish' && e.key === 'style'));
    assert.deepEqual(lead[0].type === 'usage' ? lead[0].usage : undefined,
      { inputTokens: 1200, outputTokens: 80, cachedTokens: 900, premiumRequests: 1, aiCredits: 2.5 });
    const recorded = readFileSync(join(run.runDir, 'events.jsonl'), 'utf8');
    assert.match(recorded, /"type":"usage"/, 'kept in the journal, so a reopened office shows it again');
  }));

test('an unknown model fails the run on the first lead turn with Copilot\'s message', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { model: 'missing-model' }));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'failed');
    const error = events.find((e) => e.type === 'lead.error');
    assert.ok(error && error.type === 'lead.error' && error.detail.includes('is not available'));
  }));

test('stop kills running Goldfish and ends the run as stopped', () =>
  withProject(async (project) => {
    const run = new OfficeRun(options(project, { args: 'slow' }));
    run.on('event', (event: OfficeEvent) => { if (event.type === 'goldfish.start' && event.key === 'style') run.stop(); });
    const started = Date.now();
    assert.equal(await run.start(), 'stopped');
    assert.ok(Date.now() - started < 4000, 'did not wait for the slow reviewer');
  }));

test('stop while waiting for the person ends the run as stopped', () =>
  withProject(async (project) => {
    let release: (value: string) => void = () => {};
    const run = new OfficeRun(options(project, { answer: () => new Promise((r) => { release = r; }) }));
    run.on('event', (event: OfficeEvent) => { if (event.type === 'gate') setTimeout(() => run.stop(), 10); });
    assert.equal(await run.start(), 'stopped');
    release('trop tard');
  }));

test('a run stopped on a question resumes on that question, with no lead turn before the answer', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, { answer: () => new Promise(() => {}) }));
    first.on('event', (event: OfficeEvent) => { if (event.type === 'gate') setTimeout(() => first.stop(), 10); });
    assert.equal(await first.start(), 'stopped');
    const record = listRuns(project)[0];
    const pending = pendingQuestion(record.runDir, project);
    assert.equal(pending?.gate?.question, 'Étape 7 terminée. Suite ?');
    const events: OfficeEvent[] = [];
    const asked: string[] = [];
    const resumed = new OfficeRun(options(project, {
      resume: { runDir: record.runDir, sessionId: record.sessionId, message: '', pending },
      answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[1] ?? ''; },
    }));
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    assert.deepEqual(asked, ['Étape 7 terminée. Suite ?'], 'the same question, asked at once');
    const types = events.map((e) => e.type);
    assert.deepEqual(types.slice(0, 4), ['run.start', 'gate', 'answer', 'lead.turn.start'], 'the answer is the first lead turn');
    const turn = events.find((e) => e.type === 'lead.turn.end');
    assert.match(turn?.type === 'lead.turn.end' ? turn.output : '', /The person answered: Arrêter/, 'sent on the same session, as an answer');
    assert.equal(pendingQuestion(record.runDir, project), undefined, 'answered: nothing pending any more');
  }));

test('no question is pending once a project document changed since it was asked', () =>
  withProject(async (project) => {
    const run = new OfficeRun(options(project, { answer: () => new Promise(() => {}) }));
    run.on('event', (event: OfficeEvent) => { if (event.type === 'gate') setTimeout(() => run.stop(), 10); });
    assert.equal(await run.start(), 'stopped');
    assert.ok(pendingQuestion(run.runDir, project));
    writeFileSync(join(project, 'docs.md'), '# Modifié pendant la pause\n');
    const later = (Date.now() + 5000) / 1000;
    utimesSync(join(project, 'docs.md'), later, later);
    assert.equal(pendingQuestion(run.runDir, project), undefined, 'the usual resume turn re-reads the documents');
  }));

test('an answer the Elephant was still working on when the run stopped is given again on resume', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    assert.equal(interruptedAnswer(first.runDir), undefined, 'every answer was handled');
    const [record] = listRuns(project);
    const append = (...events: object[]) => appendFileSync(join(first.runDir, 'events.jsonl'),
      events.map((e) => JSON.stringify({ ts: Date.now(), ...e }) + '\n').join(''));
    // Stopped while the lead worked on the answer, then interrupted again on the resume turn.
    append({ type: 'answer', answer: 'Option B, sans les documents' }, { type: 'lead.turn.start', turn: 3 },
      { type: 'run.end', status: 'stopped', turns: 3 }, { type: 'run.start', resumed: true }, { type: 'lead.turn.start', turn: 3 });
    assert.equal(interruptedAnswer(first.runDir), 'Option B, sans les documents');
    assert.equal(pendingQuestion(first.runDir, project), undefined, 'no question pending: the Elephant had the turn');
    const asked: string[] = [];
    const resumed = new OfficeRun(options(project, {
      resume: { runDir: record.runDir, sessionId: record.sessionId, message: '' },
      answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[0] ?? ''; },
    }));
    assert.equal(await resumed.start(), 'done');
    assert.match(asked[0], /\(réponse redonnée : Option B, sans les documents\)$/);
    assert.equal(interruptedAnswer(first.runDir), undefined, 'handled once the resume turn ended');
  }));

test('a draft starts from the document named in its arguments, else the brief egm-draft finds', () =>
  withProject(async (project) => {
    assert.equal(sourceDocument(project, 'egm-draft', ''), undefined, 'nothing to start from: the Elephant asks');
    mkdirSync(join(project, 'scratch'));
    writeFileSync(join(project, 'scratch', 'discussion_summary.md'), '# Notes\n');
    assert.equal(sourceDocument(project, 'egm-draft', ''), join(project, 'scratch', 'discussion_summary.md'));
    writeFileSync(join(project, 'concepts_brief.md'), '# Brief\n');
    assert.equal(sourceDocument(project, 'egm-draft', 'Rédige le design.'), join(project, 'concepts_brief.md'), 'the brief comes first');
    mkdirSync(join(project, 'docs'));
    writeFileSync(join(project, 'docs', 'rfc.md'), '# RFC\n');
    assert.equal(sourceDocument(project, 'egm-draft', 'docs/rfc.md\nRédige le design.'), join(project, 'docs', 'rfc.md'), 'a named document wins');
    assert.equal(sourceDocument(project, 'egm-draft', 'docs/absent.md'), join(project, 'concepts_brief.md'), 'a missing one is skipped');
    assert.equal(sourceDocument(project, 'egm-review', 'docs/rfc.md'), undefined, 'drafts only');
  }));

test('comments added to the Elephant\'s document keep its question pending; another edit does not', () =>
  withProject(async (project) => {
    const run = new OfficeRun(options(project, { answer: () => new Promise(() => {}) }));
    run.on('event', (event: OfficeEvent) => { if (event.type === 'gate') setTimeout(() => run.stop(), 10); });
    assert.equal(await run.start(), 'stopped');
    const doc = join(project, 'synthesis_report.md');
    const touch = (text: string) => {
      writeFileSync(doc, text);
      const later = (Date.now() + 5000) / 1000;
      utimesSync(doc, later, later);
    };
    const original = readFileSync(doc, 'utf8');
    touch(`${original}\n<!-- Réponse : oui, garder le filtre JSON -->\n`);
    assert.equal(pendingQuestion(run.runDir, project)?.gate?.question, 'Étape 7 terminée. Suite ?', 'comments: same question, no lead turn');
    touch(`${original}\nUne ligne ajoutée.\n`);
    assert.equal(pendingQuestion(run.runDir, project), undefined, 'text changed: the Elephant re-reads');
  }));

test('the Goldfish run on their own model when one is given, and the run records it', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { goldfishModel: 'fish-model' }));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'done');
    assert.match(readFileSync(join(run.runDir, 'results', '01-style.md'), 'utf8'), /constat du relecteur \(fish-model\)/);
    const start = events.find((e) => e.type === 'run.start');
    assert.ok(start && start.type === 'run.start');
    assert.deepEqual([start.model, start.goldfishModel], ['test-model', 'fish-model']);
    const [record] = listRuns(project);
    assert.deepEqual([record.model, record.goldfishModel], ['test-model', 'fish-model']);
  }));

test('a finished run is listed and resumes on the same lead session without re-running its reviewers', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    assert.equal(record.runId, first.runId);
    assert.equal(record.sessionId, first.sessionId);
    assert.equal(record.status, 'done');
    assert.equal(record.model, 'test-model');
    const turnsBefore = readdirSync(first.runDir).filter((n) => n.startsWith('lead-turn-')).length;

    const events: OfficeEvent[] = [];
    const asked: string[] = [];
    const resumed = new OfficeRun(options(project, {
      resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Le document est corrigé.' },
      answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[0] ?? ''; },
    }));
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    assert.equal(resumed.runDir, first.runDir);
    assert.deepEqual(asked, ['Reprise : Le document est corrigé.']);
    assert.ok(!events.some((e) => e.type === 'goldfish.start'), 'earlier reviewers are not started again');
    const turns = events.filter((e) => e.type === 'lead.turn.start').map((e) => (e.type === 'lead.turn.start' ? e.turn : 0));
    assert.deepEqual(turns, [turnsBefore + 1, turnsBefore + 2], 'turn numbers continue');
    const after = listRuns(project);
    assert.equal(after.length, 1);
    assert.equal(after[0].created, record.created);
    assert.equal(after[0].turns, turnsBefore + 2);
  }));

test('a run whose lead session was deleted resumes in a new session, from its history', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    const previous = process.env.EGM_FAKE_LOST;
    process.env.EGM_FAKE_LOST = record.sessionId;
    try {
      const events: OfficeEvent[] = [];
      const asked: string[] = [];
      const resumed = new OfficeRun(options(project, {
        resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Enregistre dans docs/designs.' },
        answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[0] ?? ''; },
      }));
      resumed.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await resumed.start(), 'done');
      const recovered = events.find((e) => e.type === 'lead.session.new');
      assert.ok(recovered && recovered.type === 'lead.session.new' && recovered.lost === record.sessionId);
      assert.notEqual(resumed.sessionId, record.sessionId);
      assert.ok(!events.some((e) => e.type === 'lead.error'), 'a lost session is not a failure');
      // The new session got the message meant for the lost one; later turns resume the new session.
      assert.match(asked[0], /^Nouvelle session : The person resumes this EGM Office run/);
      assert.equal(listRuns(project)[0].sessionId, resumed.sessionId, 'run.json keeps the new session');
    } finally {
      if (previous === undefined) delete process.env.EGM_FAKE_LOST; else process.env.EGM_FAKE_LOST = previous;
    }
  }));

test('any other lead failure on resume still fails the run, on the same session', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    const events: OfficeEvent[] = [];
    const resumed = new OfficeRun(options(project, {
      model: 'missing-model', resume: { runDir: record.runDir, sessionId: record.sessionId, message: '' },
    }));
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'failed');
    assert.ok(!events.some((e) => e.type === 'lead.session.new'));
    assert.equal(resumed.sessionId, record.sessionId);
  }));

test('the history given to a new lead session keeps questions, answers, reports and the last turn', async () => {
  const { runHistory, recoveryPrompt } = await import('./protocol.ts');
  const history = runHistory([
    { type: 'run.start', resumed: false },
    { type: 'lead.turn.end', turn: 1, output: 'x'.repeat(5000) + ' début' },
    { type: 'goldfish.end', key: 'style', status: 'completed', report: '/r/01-style.md' },
    { type: 'gate', gate: { question: 'Où enregistrer ?', options: ['docs/designs/', 'Autre'] } },
    { type: 'deliverable', path: '/p/design_draft.md' },
    { type: 'lead.turn.end', turn: 2, output: 'Dernier tour complet.' },
    { type: 'run.end', status: 'failed' },
  ]);
  assert.match(history, /Lead turn 1:\n….{1200}$/m);
  assert.match(history, /Goldfish style: completed, report \/r\/01-style\.md/);
  assert.match(history, /Question to the person \(choice\): Où enregistrer \?\nOptions: docs\/designs\/ \| Autre/);
  assert.match(history, /File written: \/p\/design_draft\.md/);
  assert.match(history, /Lead turn 2:\nDernier tour complet\./);
  assert.match(history, /The run stopped here \(failed\)\.$/);
  const prompt = recoveryPrompt('GUIDE', 'egm-draft', '', 'Ada', history, 'Enregistre.');
  assert.match(prompt, /^GUIDE\n---\n\nContinue the EGM workflow `egm-draft`/);
  assert.match(prompt, /## Message for the lost session\n\nEnregistre\.$/);
});

test('each Copilot CLI Goldfish runs in a Copilot home of its own, its session deleted once its report is written', async () => {
  const { runGoldfishWave } = await import('./engine.ts');
  const { forgetCopilotSession } = await import('./copilot.ts');
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const root = mkdtempSync(join(tmpdir(), 'egm-copilot-home-'));
  const project = mkdtempSync(join(tmpdir(), 'egm-wave-'));
  process.env.EGM_FAKE_SEEN = '1';
  try {
    const outcomes = await runGoldfishWave([
      { id: '01-style', key: 'style', title: 'Style', task: 'Relire.' },
      { id: '01-structural', key: 'structural', title: 'Structure', task: 'Relire.' },
    ], {
      project, resultsDir: join(project, 'results'), model: 'test-model', language: 'French', maxParallel: 2, timeoutMs: 20_000,
      bin: process.execPath, binArgs: [fake], copilotHome: root, signal: new AbortController().signal, emit: () => {},
    });
    assert.deepEqual(outcomes.map((o) => o.status), ['completed', 'completed']);
    assert.equal(readdirSync(root).filter((name) => name.startsWith('seen-')).length, 2, 'each reviewer ran in that home with its own session id');
    assert.deepEqual(readdirSync(join(root, 'session-state')), [], 'and its session folder is gone');
    // Only a generated id (a UUID) is ever deleted.
    const sessions = join(root, 'session-state');
    mkdirSync(join(sessions, 'keep'));
    writeFileSync(join(sessions, 'keep', 'workspace.yaml'), '');
    forgetCopilotSession('keep', sessions);
    forgetCopilotSession('../keep', sessions);
    assert.ok(existsSync(join(sessions, 'keep', 'workspace.yaml')));
  } finally {
    delete process.env.EGM_FAKE_SEEN;
    rmSync(root, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  }
});

test('a Goldfish whose dispatch file is unreadable is not started, and the office and the lead are told why', async () => {
  const { runGoldfishWave } = await import('./engine.ts');
  const project = mkdtempSync(join(tmpdir(), 'egm-wave-'));
  try {
    const events: OfficeEvent[] = [];
    const [outcome] = await runGoldfishWave([
      { id: '04-design_critic', key: 'design_critic', title: 'design_critic', task: '', unreadable: 'Unexpected end of JSON input' },
    ], {
      project, resultsDir: join(project, 'results'), model: 'test-model', language: 'French', maxParallel: 1, timeoutMs: 1000,
      bin: '/nowhere/copilot', signal: new AbortController().signal, emit: (event) => events.push(event),
    });
    assert.deepEqual(events.map((e) => e.type === 'goldfish.end' && [e.key, e.attempt, e.detail]),
      [['design_critic', 0, '04-design_critic.json: Unexpected end of JSON input']]);
    assert.match(outcome.reason ?? '', /no task: Unexpected end of JSON input\); fix that file/);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});

test('a failed reviewer says why, in one line', async () => {
  const { failureDetail } = await import('./engine.ts');
  const busy = 'Execution failed: Failed to get response from the AI model; retried 5 times (Request-ID 5B3C) Last error: 503 Sorry, the upstream model provider is currently experiencing high demand.';
  assert.equal(failureDetail({ timedOut: false, stderr: busy, stdout: '', code: 1 }), '503 Sorry, the upstream model provider is currently experiencing high demand.');
  assert.equal(failureDetail({ timedOut: true, stderr: '', stdout: '', code: null }), 'timeout');
  assert.equal(failureDetail({ timedOut: false, stderr: 'line one\nreviewer crashed\n', stdout: '', code: 1 }), 'reviewer crashed');
  assert.equal(failureDetail({ timedOut: false, stderr: '', stdout: '', code: 0 }), 'empty answer');
});

test('the .egm-office work folder ignores itself in git, without touching a .gitignore already there', () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-ignore-'));
  try {
    ignoreWorkFolder(project);
    const file = join(project, '.egm-office', '.gitignore');
    assert.match(readFileSync(file, 'utf8'), /^\*$/m);
    writeFileSync(file, 'custom\n');
    ignoreWorkFolder(project);
    assert.equal(readFileSync(file, 'utf8'), 'custom\n');
    assert.equal(existsSync(join(project, '.gitignore')), false, 'the project .gitignore is left to the installer');
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});

test('writeAtomic replaces the file whole and leaves no temporary file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-atomic-'));
  try {
    const file = join(dir, 'run.json');
    writeAtomic(file, '{"status":"running"}\n');
    writeAtomic(file, '{"status":"done"}\n');
    assert.equal(readFileSync(file, 'utf8'), '{"status":"done"}\n');
    assert.deepEqual(readdirSync(dir), ['run.json']);
    // A stale run.json.tmp from a crash is overwritten, and listRuns never reads it.
    writeFileSync(`${file}.tmp`, '{"stat');
    writeAtomic(file, '{}\n');
    assert.deepEqual(readdirSync(dir), ['run.json']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the document an action works on: a review\'s first argument, a resolve\'s Document, only an existing file', () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-target-'));
  try {
    mkdirSync(join(project, 'docs', 'designs'), { recursive: true });
    writeFileSync(join(project, 'docs', 'designs', 'a.md'), '# A');
    const a = join(project, 'docs', 'designs', 'a.md');
    assert.equal(targetDocument(project, 'egm-review', 'docs/designs/a.md'), a);
    assert.equal(targetDocument(project, 'egm-review-loop', 'docs/designs/a.md — focus on errors'), a);
    assert.equal(targetDocument(project, 'egm-drift-report', 'docs/designs/a.md'), a);
    assert.equal(targetDocument(project, 'egm-resolve', 'Report: critic_report.md — Document: docs/designs/a.md'), a);
    assert.equal(targetDocument(project, 'egm-review', 'docs/absent.md'), undefined, 'not a file');
    assert.equal(targetDocument(project, 'egm-draft', 'docs/designs/a.md'), undefined, 'a draft has a start document instead');
    assert.equal(targetDocument(project, 'egm-lite', 'docs/designs/a.md'), undefined);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
