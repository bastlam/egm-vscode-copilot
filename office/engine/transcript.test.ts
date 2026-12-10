// Tests the Markdown journal of an action (office/transcript.cjs, « Export » on the journal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { transcriptMarkdown, helpFiles, answerText } = require('../transcript.cjs');
const i18n = require('../media/i18n.js');

const folder = join(tmpdir(), 'projet');
const runDir = join(folder, '.egm-office', 'runs', 'egm-review-1');
const record = { workflow: 'egm-review', engine: 'claude', model: 'opus', goldfishModel: 'haiku', language: 'French', args: 'docs/rfc.md', created: '2026-12-08T10:00:00.000Z' };
const ts = Date.parse('2026-12-08T10:00:00Z');
const events = [
  { ts, type: 'run.start', model: 'opus', goldfishModel: 'haiku', resumed: false },
  { ts, type: 'source', path: join(folder, 'concepts_brief.md') },
  { ts, type: 'stage', stage: '5', label: 'Stage 5' },
  { ts, type: 'lead.turn.end', turn: 1, ms: 12_000, output: 'Dispatching the reviewers.\n\nEGM-OFFICE: WAIT', end: 'wait' },
  { ts, type: 'goldfish.start', id: '01-zoom_out', key: 'zoom_out', title: 'Zoom out', attempt: 1 },
  { ts, type: 'goldfish.end', id: '01-zoom_out', key: 'zoom_out', status: 'completed', ms: 30_000, report: join(runDir, 'results', '01-zoom_out.md'), attempt: 1, summary: { blocker: 1, major: 0, nit: 2, excerpt: '| Blocker | Scope too wide' } },
  { ts, type: 'goldfish.end', id: '02-style', key: 'style', status: 'not run', ms: 1_000, report: '', attempt: 1, detail: 'timeout' },
  { ts, type: 'lead.turn.end', turn: 2, ms: 5_000, output: '```egm-gate\n{"question":"Approve?","options":["Yes","No"]}\n```', end: 'gate' },
  { ts, type: 'gate', gate: { question: 'Approve the synthesis?', options: ['Yes', 'No'] } },
  { ts, type: 'answer', answer: 'option 0: Yes' },
  { ts, type: 'lead.turn.end', turn: 3, ms: 4_000, output: 'Which folder?\n\nEGM-OFFICE: WAIT', end: 'question' },
  { ts, type: 'question', question: 'Which folder?' },
  { ts, type: 'answer', answer: 'docs/' },
  { ts, type: 'deliverable', path: join(folder, 'docs', 'rfc_review.md'), turn: 3 },
  { ts, type: 'usage', who: 'lead', usage: { inputTokens: 1000, outputTokens: 50, cachedTokens: 800, costUsd: 0.25 } },
  { ts, type: 'usage', who: 'lead', usage: { inputTokens: 500, outputTokens: 10, cachedTokens: 0, costUsd: 0.05 } },
  { ts, type: 'run.end', status: 'done', turns: 3 },
];

function render(lang = 'en', extra = {}) {
  const t = i18n.translator(lang);
  return transcriptMarkdown({
    record, events, folder, target: join(folder, 'journal.md'), t, label: t('action.egm-review.label'), engine: 'Claude Code', now: new Date(ts), ...extra,
  });
}

test('the journal starts with the action, its engine, models, arguments and starting document', () => {
  const md = render();
  assert.match(md, /^# Review — EGM Office journal/);
  assert.match(md, /\| Engine \| Claude Code \|/);
  assert.match(md, /\| Models \| elephant opus · goldfish haiku \|/);
  assert.match(md, /\| Arguments \| docs\/rfc\.md \|/);
  assert.match(md, /\| Starting document \| \[concepts_brief\.md\]\(<concepts_brief\.md>\) \|/);
});

test('the lead\'s turns are quoted without the turn-end markers nor the validation block', () => {
  const md = render();
  assert.match(md, /Elephant, turn 1 \(12 s\)\n\n> Dispatching the reviewers\.\n\n/);
  assert.doesNotMatch(md, /EGM-OFFICE/);
  assert.doesNotMatch(md, /egm-gate/);
});

test('questions, their options and the person\'s answers are written once', () => {
  const md = render();
  assert.match(md, /\*\*Question from the elephant\*\*\n\n> Approve the synthesis\?\n\n1\. Yes\n2\. No/);
  assert.match(md, /\*\*Your answer\*\*\n\n> Yes\n/);
  assert.equal(md.split('Which folder?').length - 1, 1, 'a question already in the turn is not repeated');
  assert.match(md, /\*\*Your answer\*\*\n\n> docs\//);
  assert.equal(answerText('option 2: Pause the review'), 'Pause the review');
});

test('Goldfish reports, documents and help conversations are linked from where the file is written', () => {
  const md = render('en', { target: join(folder, 'notes', 'journal.md'), help: [join(runDir, 'help', '01.md')] });
  assert.match(md, /Big picture: report in 30 s \(1 blocker, 2 nits\) — \[01-zoom_out\.md\]\(<\.\.\/\.egm-office\/runs\/egm-review-1\/results\/01-zoom_out\.md>\)/);
  assert.match(md, /  > Blocker Scope too wide/);
  assert.match(md, /Style: failed \(attempt 1\)/);
  assert.match(md, /Document written: \[rfc_review\.md\]\(<\.\.\/docs\/rfc_review\.md>\)/);
  assert.match(md, /## Conversations with Willy\n\n- \[01\.md\]\(<\.\.\/\.egm-office\/runs\/egm-review-1\/help\/01\.md>\)/);
});

test('the end, the stages and the consumption are summed up', () => {
  const md = render();
  assert.match(md, /#### Stage 5 — Initial big picture/);
  assert.match(md, /Action finished \(3 turns\)\./);
  assert.match(md, /## Consumption\n\n- Elephant: 1,500 in \(800 cached\), 60 out · ≈ \$0\.30/);
});

test('a resumed action is set apart, and the texts follow the interface language', () => {
  const md = render('fr', { events: [...events, { ts, type: 'run.start', model: 'opus', resumed: true }] });
  assert.match(md, /^# Revue — journal EGM Office/);
  assert.match(md, /\*— Reprise —\*\n\n\*\*\d\d:\d\d\*\* · Reprise de l’action\./);
  assert.match(md, /\*\*Votre réponse\*\*/);
});

test('the help conversations are the run\'s help/NN.md files, oldest first', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-transcript-'));
  assert.deepEqual(helpFiles(dir), []);
  mkdirSync(join(dir, 'help'));
  for (const name of ['02.md', '01.md', 'notes.txt']) writeFileSync(join(dir, 'help', name), 'x');
  assert.deepEqual(helpFiles(dir), [join(dir, 'help', '01.md'), join(dir, 'help', '02.md')]);
});

test('a brainstorm Goldfish is named by its brainstorm angle, a review one by its persona', () => {
  const t = i18n.translator('fr');
  const fish = (mode?: string) => [
    { ts, type: 'goldfish.start', id: '01-codebase_details', key: 'codebase_details', title: 'Codebase', attempt: 1, ...(mode ? { mode } : {}) },
    { ts, type: 'goldfish.end', id: '01-codebase_details', key: 'codebase_details', status: 'completed', ms: 1_000, report: '', attempt: 1 },
  ];
  const md = (mode?: string) => transcriptMarkdown({
    record, events: fish(mode), folder, target: join(folder, 'journal.md'), t, label: 'x', engine: 'Claude Code', now: new Date(ts),
    activity: [{ who: 'goldfish', id: '01-codebase_details', attempt: 1, kind: 'thought', text: 'ok', ts }],
  });
  assert.match(md('brainstorm'), /Observabilité/);
  assert.ok(!md('brainstorm').includes(t('lens.codebase_details')), 'not its persona name');
  assert.ok(md().includes(t('lens.codebase_details')));
  assert.doesNotMatch(md(), /Observabilité/);
});

test('the agents\' live activity, when still in memory, closes the journal grouped by agent', () => {
  const start = events.find((e) => e.type === 'goldfish.start') as { id: string } | undefined;
  const fish = start?.id ?? 'g1';
  const activity = [
    { who: 'lead', turn: 1, kind: 'thought', text: 'Read the document first.', ts },
    { who: 'goldfish', id: fish, attempt: 1, kind: 'tool', tool: 'Grep', text: 'pattern: retry', ts },
    { who: 'lead', turn: 1, kind: 'output', text: 'line 1\n```js\nx\n```', ts },
    { who: 'lead', turn: 2, kind: 'output', error: true, text: 'not found', ts },
  ];
  const md = render('en', { activity });
  assert.match(md, /## Agents’ activity\n\n\*What the elephant/);
  assert.match(md, /### Elephant, turn 1\n\n- \*\*[\d:]+\*\* · \*Thought\* — Read the document first\.\n- \*\*[\d:]+\*\* · \*Result\*\n\n  ````text\n  line 1\n  ```js\n  x\n  ```\n  ````\n/);
  assert.match(md, /### Goldfish .+ \(attempt 1\)\n\n- \*\*[\d:]+\*\* · \*Grep\* — pattern: retry/);
  assert.match(md, /### Elephant, turn 2\n\n- \*\*[\d:]+\*\* · \*Error\*/);
  assert.ok(md.indexOf('## Agents’ activity') > md.indexOf('## Consumption'), 'after the journal and its consumption');
  assert.doesNotMatch(render('en'), /Agents’ activity/, 'nothing in memory: no section');
});
