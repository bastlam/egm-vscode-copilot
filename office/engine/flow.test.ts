// Tests the frieze of EGM's path (office/flow.cjs): brainstorm, draft, review, resolve, followed
// back through the project's earlier EGM Office actions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { flowSteps } = require('../flow.cjs');

type Step = { key: string; state: string; doc?: string };
const states = (flow: { steps: Step[] }) => flow.steps.map((s) => `${s.key}:${s.state}`);

// The actions of a real project (egm-demo), newest first: a brief, a draft from it, a review of
// the design it wrote.
const RUNS = [
  { workflow: 'egm-review', args: 'docs/designs/smiley-flottant.md', wrote: new Set(['critic_report.md', 'implementation_readiness_report.md']) },
  { workflow: 'egm-draft', args: 'concepts_brief.md\nKeep it small', wrote: new Set(['design_draft.md', 'docs/designs/smiley-flottant.md']) },
  { workflow: 'egm-brainstorm', args: 'A small WPF window', wrote: new Set(['concepts_brief.md']) },
];

test('a workflow outside the path (Lite, bootstrap, drift report) has no frieze', () => {
  for (const workflow of ['egm-lite', 'egm-bootstrap', 'egm-drift-report']) assert.equal(flowSteps({ workflow }), null);
});

test('a brainstorm running: the first step is current, the others to do', () => {
  const flow = flowSteps({ workflow: 'egm-brainstorm', args: 'An idea', status: 'running' });
  assert.deepEqual(states(flow), ['brainstorm:current', 'draft:todo', 'review:todo', 'resolve:todo']);
});

test('a brainstorm done: its brief, then the draft comes next', () => {
  const flow = flowSteps({ workflow: 'egm-brainstorm', args: 'An idea', status: 'done', wrote: ['notes.md', 'concepts_brief.md'] });
  assert.deepEqual(states(flow), ['brainstorm:done', 'draft:next', 'review:todo', 'resolve:todo']);
  assert.equal(flow.steps[0].doc, 'concepts_brief.md');
});

test('a review: the draft that wrote the design and the brainstorm of its brief are done', () => {
  const flow = flowSteps({ workflow: 'egm-review', args: 'docs/designs/smiley-flottant.md', status: 'running', runs: RUNS.slice(1) });
  assert.deepEqual(states(flow), ['brainstorm:done', 'draft:done', 'review:current', 'resolve:todo']);
  assert.equal(flow.steps[0].doc, 'concepts_brief.md');
  assert.equal(flow.steps[1].doc, 'docs/designs/smiley-flottant.md');
});

test('a review of a design written elsewhere: the earlier steps are not done in EGM Office', () => {
  const flow = flowSteps({ workflow: 'egm-review', args: 'docs/designs/api.md — focus on errors', status: 'running', runs: RUNS });
  assert.deepEqual(states(flow), ['brainstorm:skipped', 'draft:skipped', 'review:current', 'resolve:todo']);
  assert.equal(flow.steps[1].doc, 'docs/designs/api.md');
  assert.equal(flow.steps[0].doc, undefined);
});

test('a review done with its final report: resolve comes next', () => {
  const flow = flowSteps({
    workflow: 'egm-review', args: 'docs/designs/smiley-flottant.md', status: 'done', runs: RUNS.slice(1),
    wrote: ['critic_report.md', 'implementation_readiness_report.md'],
  });
  assert.deepEqual(states(flow), ['brainstorm:done', 'draft:done', 'review:done', 'resolve:next']);
  assert.equal(flow.steps[2].doc, 'implementation_readiness_report.md');
});

test('a review whose findings were resolved on the way: the path is over', () => {
  const flow = flowSteps({
    workflow: 'egm-review', args: 'docs/designs/smiley-flottant.md', status: 'done', runs: RUNS.slice(1),
    wrote: ['goldfish_review_report.md', 'docs/designs/smiley-flottant.md'], read: () => '**Statut :** résolu',
  });
  assert.deepEqual(states(flow), ['brainstorm:done', 'draft:done', 'review:done', 'resolve:done']);
  assert.equal(flow.steps[3].doc, 'docs/designs/smiley-flottant.md');
});

test('a review stopped half-way, or done without a final report, is still the current step', () => {
  for (const status of ['stopped', 'done']) {
    const flow = flowSteps({ workflow: 'egm-review', args: 'docs/designs/smiley-flottant.md', status, runs: RUNS.slice(1), wrote: ['critic_report.md'] });
    assert.deepEqual(states(flow), ['brainstorm:done', 'draft:done', 'review:current', 'resolve:todo'], status);
  }
});

test('a resolve: the whole path back from its report, then done once the report is resolved', () => {
  const args = 'Report: implementation_readiness_report.md — Document: docs/designs/smiley-flottant.md';
  const running = flowSteps({ workflow: 'egm-resolve', args, status: 'running', runs: RUNS });
  assert.deepEqual(states(running), ['brainstorm:done', 'draft:done', 'review:done', 'resolve:current']);
  const read = (rel: string) => (rel === 'implementation_readiness_report.md' ? '**Status:** resolved\n' : null);
  const done = flowSteps({ workflow: 'egm-resolve', args, status: 'done', runs: RUNS, read });
  assert.deepEqual(states(done), ['brainstorm:done', 'draft:done', 'review:done', 'resolve:done']);
  assert.equal(done.steps[3].doc, 'docs/designs/smiley-flottant.md');
  const pending = flowSteps({ workflow: 'egm-resolve', args, status: 'done', runs: RUNS, read: () => 'Status: in progress' });
  assert.equal(pending.steps[3].state, 'current');
});

test('a resolve of a report alone finds the design through the review that wrote it', () => {
  const flow = flowSteps({ workflow: 'egm-resolve', args: 'Report: implementation_readiness_report.md', status: 'running', runs: RUNS });
  assert.equal(flow.steps[1].doc, 'docs/designs/smiley-flottant.md');
  assert.equal(flow.steps[1].state, 'done');
});

test('paths typed in the arguments are compared as the actions wrote them (norm)', () => {
  const norm = (rel: string) => rel.replace(/^\.\//, '');
  const flow = flowSteps({ workflow: 'egm-review', args: './docs/designs/smiley-flottant.md', status: 'running', runs: RUNS.slice(1), norm });
  assert.equal(flow.steps[1].state, 'done');
});

test('a draft from the source found automatically (no brief named) has its brainstorm not done here', () => {
  const flow = flowSteps({ workflow: 'egm-draft', args: '\nWrite it', status: 'running', runs: RUNS });
  assert.deepEqual(states(flow), ['brainstorm:skipped', 'draft:current', 'review:todo', 'resolve:todo']);
});
