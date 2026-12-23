// Tests « What next? » (office/next.cjs): the steps suggested once an action has finished.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { nextSteps, planState, wroteSinceGoldfish, rereadArgs, argsTarget, resolveArgs } = require('../next.cjs');

const kinds = (result: { steps: { kind: string }[] }) => result.steps.map((s) => s.kind);

test('a brainstorm: read the brief, then draft from it', () => {
  const { steps } = nextSteps({ workflow: 'egm-brainstorm', wrote: ['notes.md', 'concepts_brief.md'] });
  assert.deepEqual(steps, [
    { kind: 'read', path: 'concepts_brief.md' },
    { kind: 'action', workflow: 'egm-draft', source: 'concepts_brief.md' },
  ]);
});

test('a draft saved in docs/designs: read it, then a Goldfish review of it', () => {
  const { steps } = nextSteps({ workflow: 'egm-draft', wrote: ['design_draft.md', 'docs/designs/cache.md'] });
  assert.deepEqual(steps, [
    { kind: 'read', path: 'docs/designs/cache.md' },
    { kind: 'action', workflow: 'egm-review', target: 'docs/designs/cache.md' },
  ]);
});

test('a draft not saved yet: read it, then resume to finish it', () => {
  const result = nextSteps({ workflow: 'egm-draft', wrote: ['design_draft.md'] });
  assert.deepEqual(kinds(result), ['read', 'note', 'resume']);
  assert.equal(result.steps[1].key, 'next.note.draftNotSaved');
});

test('a full review: read the final report, then resolve it on the reviewed document', () => {
  const { steps } = nextSteps({
    workflow: 'egm-review', args: 'docs/designs/cache.md',
    wrote: ['zoom_out_report.md', 'critic_report.md', 'consolidated_review_report.md', 'docs/designs/cache.md'],
  });
  assert.deepEqual(steps, [
    { kind: 'read', path: 'consolidated_review_report.md' },
    { kind: 'action', workflow: 'egm-resolve', report: 'consolidated_review_report.md', document: 'docs/designs/cache.md' },
  ]);
});

test('several rounds of review: the latest Goldfish review report, before the readiness report', () => {
  const { steps } = nextSteps({
    workflow: 'egm-review', args: 'docs/designs/game.md',
    wrote: ['docs/designs/goldfish_review_report.md', 'docs/designs/implementation_readiness_report.md', 'docs/designs/goldfish_review_report.md',
      'docs/designs/game.md', 'docs/designs/goldfish_review_report_round2.md', 'docs/designs/goldfish_review_cap.md', 'docs/designs/implementation_readiness_report.md'],
  });
  assert.deepEqual(steps[0], { kind: 'read', path: 'docs/designs/goldfish_review_cap.md' });
  assert.equal(steps[1].report, 'docs/designs/goldfish_review_cap.md');
});

test('a review stopped before its last stage says so, and offers both resuming and resolving', () => {
  const result = nextSteps({ workflow: 'egm-review', args: 'docs/designs/cache.md', wrote: ['zoom_out_report.md'] });
  assert.deepEqual(kinds(result), ['read', 'note', 'resume', 'action']);
  assert.equal(result.steps[1].key, 'next.note.reviewPartial');
});

test('a review that wrote nothing: resume it', () => {
  assert.deepEqual(kinds(nextSteps({ workflow: 'egm-review', wrote: [] })), ['note', 'resume']);
});

test('a resolved report: read the document, a person approves it, an implementation prompt, drift report after implementing', () => {
  const { steps } = nextSteps({
    workflow: 'egm-resolve', args: 'Report: goldfish_review_report.md — Document: docs/designs/cache.md',
    wrote: ['goldfish_review_report.md', 'docs/designs/cache.md'],
    read: (rel: string) => (rel === 'goldfish_review_report.md' ? '# Report\n**Status:** resolved\n' : null),
  });
  assert.deepEqual(steps, [
    { kind: 'read', path: 'docs/designs/cache.md' },
    { kind: 'note', key: 'next.note.approve' },
    { kind: 'prompt', document: 'docs/designs/cache.md' },
    { kind: 'action', workflow: 'egm-drift-report', target: 'docs/designs/cache.md' },
  ]);
});

const DOC = 'docs/designs/cache.md';
const corrected = () => ({ changed: true, reread: false });

test('a plan corrected since its last reading: read it again before implementing it, then only as a possibility', () => {
  const run = { workflow: 'egm-resolve', args: `Report: r.md — Document: ${DOC}`, read: () => 'Status: resolved' };
  assert.deepEqual(nextSteps({ ...run, plan: corrected }).steps.slice(1), [
    { kind: 'note', key: 'next.note.approve' },
    { kind: 'note', key: 'next.note.planChanged' },
    { kind: 'action', workflow: 'egm-review', target: DOC, reread: true },
    { kind: 'prompt', document: DOC },
    { kind: 'action', workflow: 'egm-drift-report', target: DOC },
  ]);
  const again = nextSteps({ ...run, plan: () => ({ changed: true, reread: true }) });
  assert.deepEqual(kinds(again), ['read', 'note', 'note', 'action', 'prompt', 'action']);
  assert.equal(again.steps[2].key, 'next.note.planChangedAgain');
  assert.deepEqual(again.steps[3], { kind: 'action', workflow: 'egm-review', target: DOC, reread: true, again: true });
});

test('a review whose findings were resolved on the way: no resolve, on to the implementation', () => {
  const run = { workflow: 'egm-review', args: DOC, wrote: ['goldfish_review_report.md', DOC] };
  for (const status of ['Status: resolved', '**Statut :** résolu', '* **Estado:** resuelto', '**Status:** gelöst']) {
    const { steps } = nextSteps({ ...run, read: () => `# Report\n\n${status}\n`, plan: corrected });
    assert.deepEqual(steps.map((s: { workflow?: string; kind: string }) => s.workflow ?? s.kind), ['read', 'note', 'note', 'egm-review', 'prompt', 'egm-drift-report'], status);
  }
  for (const status of ['Status: open', '**Statut :** à traiter', '']) {
    assert.deepEqual(nextSteps({ ...run, read: () => status, plan: corrected }).steps[1].workflow, 'egm-resolve', status);
  }
});

test('planState: what was written after the last Goldfish, back to the latest review', () => {
  const goldfish = { type: 'goldfish.end', status: 'completed' };
  const wrote = (path: string) => ({ type: 'deliverable', path });
  assert.deepEqual(wroteSinceGoldfish([wrote('a.md'), goldfish, wrote('b.md')]), ['b.md']);
  assert.deepEqual(wroteSinceGoldfish([wrote('a.md')]), ['a.md']);
  const run = (workflow: string, args: string, since: string[], read = workflow === 'egm-review') => ({ workflow, args, goldfish: read, sinceGoldfish: new Set(since) });
  const draft = run('egm-draft', '', [DOC]);
  const resolve = run('egm-resolve', '', [DOC]);
  // Reviewed without a change since; corrected in the review, or in a resolve after it.
  assert.deepEqual(planState(DOC, [run('egm-review', DOC, []), draft]), { changed: false, reread: false });
  assert.deepEqual(planState(DOC, [run('egm-review', DOC, [DOC]), draft]), { changed: true, reread: false });
  assert.deepEqual(planState(DOC, [resolve, run('egm-review', DOC, []), draft]), { changed: true, reread: false });
  // A second reading, then a correction; another document's review does not count.
  assert.deepEqual(planState(DOC, [resolve, run('egm-review', rereadArgs(DOC), []), draft]), { changed: true, reread: true });
  assert.deepEqual(planState(DOC, [run('egm-review', 'other.md', []), draft]), { changed: false, reread: false });
  // A review whose Goldfish never ran read nothing.
  assert.deepEqual(planState(DOC, [run('egm-review', rereadArgs(DOC), [], false), resolve, run('egm-review', DOC, [])]), { changed: true, reread: false });
  assert.equal(argsTarget(rereadArgs(DOC)), DOC);
});

test('the implementation prompt has the same seven rules in every language', () => {
  const i18n = require('../media/i18n.js');
  for (const lang of i18n.LANGUAGES) {
    const rules = i18n.STRINGS[lang]['next.implementPrompt'].split('\n').map((line: string) => /^(\d)\. /.exec(line)?.[1]).filter(Boolean);
    assert.deepEqual(rules, ['1', '2', '3', '4', '5', '6', '7'], lang);
  }
});

test('a report still marked open: resume the resolution, no approval suggested', () => {
  const result = nextSteps({
    workflow: 'egm-resolve', args: 'Report: goldfish_review_report.md',
    read: () => 'Status: open\n',
  });
  assert.deepEqual(kinds(result), ['note', 'resume']);
  assert.equal(result.steps[0].key, 'next.note.resolvePending');
});

test('EGM Lite: a design changed is offered a Goldfish review, other files only to read', () => {
  assert.deepEqual(kinds(nextSteps({ workflow: 'egm-lite', wrote: ['docs/designs/cache.md'] })), ['read', 'note', 'action']);
  assert.deepEqual(kinds(nextSteps({ workflow: 'egm-lite', wrote: ['NOTES.md'] })), ['read']);
});

test('a drift report: read it, then update the document with EGM Lite', () => {
  const { steps } = nextSteps({ workflow: 'egm-drift-report', args: 'docs/designs/cache.md', wrote: ['drift_report.md'] });
  assert.deepEqual(steps, [
    { kind: 'read', path: 'drift_report.md' },
    { kind: 'action', workflow: 'egm-lite', report: 'drift_report.md', document: 'docs/designs/cache.md' },
  ]);
});

test('arguments: a document path, a resolve report and document', () => {
  assert.equal(argsTarget('docs/designs/a.md\nfocus on errors'), 'docs/designs/a.md');
  assert.equal(argsTarget('docs/designs/a.md — check the figures of §1'), 'docs/designs/a.md');
  assert.equal(argsTarget('an idea about caching'), undefined);
  assert.equal(argsTarget('rewrite notes.md'), undefined);
  assert.deepEqual(resolveArgs('Report: r.md — Document: docs/designs/a.md'), { report: 'r.md', document: 'docs/designs/a.md' });
  assert.deepEqual(resolveArgs('Report: r.md'), { report: 'r.md', document: undefined });
});

test('every step the card can show has its text in every language', () => {
  const i18n = require('../media/i18n.js');
  const runs = [
    { workflow: 'egm-brainstorm', wrote: ['concepts_brief.md'] },
    { workflow: 'egm-draft', wrote: ['docs/designs/a.md'] },
    { workflow: 'egm-draft', wrote: [] },
    { workflow: 'egm-review', wrote: [] },
    { workflow: 'egm-review', wrote: ['zoom_out_report.md'] },
    { workflow: 'egm-resolve', args: 'Report: r.md — Document: docs/designs/a.md', read: () => 'Status: resolved' },
    { workflow: 'egm-resolve', args: 'Report: r.md', read: () => 'Status: open' },
    { workflow: 'egm-lite', wrote: ['docs/designs/a.md'] },
    { workflow: 'egm-drift-report', wrote: ['drift_report.md'] },
  ];
  const keys = new Set(['next.title', 'next.intro', 'next.later', 'next.read', 'next.resume', 'next.prepareTitle', 'next.theDocument', 'next.liteText',
    'next.do.reread', 'next.select', 'next.confirm', 'next.note.planChanged', 'next.note.planChangedAgain']);
  for (const run of runs) {
    for (const step of nextSteps(run).steps) {
      if (step.kind === 'note') keys.add(step.key);
      if (step.kind === 'action') keys.add(`next.do.${step.workflow}`);
    }
  }
  for (const lang of i18n.LANGUAGES) {
    for (const key of keys) assert.ok(key in i18n.STRINGS[lang], `${lang} ${key}`);
  }
});

test('EGM Lite with a checklist still to do: read it, then « exec » (not its alternatives)', () => {
  const checklist = '# Checklist\n\n- [ ] **C1.** Check the SDK.\n- [x] **D1.** Done.\n';
  const read = (rel: string) => (rel === 'egm_lite_checklist.md' ? checklist : '# Alternatives');
  const steps = nextSteps({ workflow: 'egm-lite', wrote: ['egm_lite_alternatives.md', 'egm_lite_checklist.md'], read }).steps;
  assert.deepEqual(steps, [
    { kind: 'read', path: 'egm_lite_checklist.md' },
    { kind: 'note', key: 'next.note.liteExec' },
    { kind: 'action', workflow: 'egm-lite', document: 'egm_lite_checklist.md', exec: true },
  ]);
  // Not written in this action (a later round): still found at the root.
  assert.equal(nextSteps({ workflow: 'egm-lite', wrote: [], read }).steps[0].path, 'egm_lite_checklist.md');
  // Every task done: the changed document, never Lite's own working files.
  const done = () => '- [x] **C1.** Done.';
  assert.deepEqual(nextSteps({ workflow: 'egm-lite', wrote: ['egm_lite_alternatives.md', 'src/App.cs', 'egm_lite_checklist.md'], read: done }).steps,
    [{ kind: 'read', path: 'src/App.cs' }]);
});
