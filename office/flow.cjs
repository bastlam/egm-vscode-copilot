'use strict';
// The frieze of EGM's usual path in the panel's bar: brainstorm, draft, review, resolve. It
// follows the documents of the action shown back through the project's earlier EGM Office
// actions (the brief its draft started from, the draft that wrote the design it reviews…), with
// the same rules as « What next? » (next.cjs). Nothing is guessed beyond those actions: a step
// done elsewhere (in the chat, by hand) shows as not done in EGM Office.

const path = require('path');
const { nextSteps, argsTarget, resolveArgs, BRIEF, DESIGN, isReport, reportOf } = require('./next.cjs');

const STEPS = ['brainstorm', 'draft', 'review', 'resolve'];
/** The workflows of the frieze, by step; the others (Lite, bootstrap, drift report…) have none. */
const STEP_OF = { 'egm-brainstorm': 'brainstorm', 'egm-draft': 'draft', 'egm-review': 'review', 'egm-review-loop': 'review', 'egm-resolve': 'resolve' };
/** The workflows that write each step's document. */
const WORKFLOWS = { brainstorm: ['egm-brainstorm'], draft: ['egm-draft'], review: ['egm-review', 'egm-review-loop'] };

const base = (rel) => path.posix.basename(rel);

/**
 * `workflow`, `args`, `status` ('done' once finished) and `wrote` (documents written, relative to
 * the project with « / ») of the action shown; `runs`: the project's other EGM Office actions,
 * newest first, as { workflow, args, wrote: Set }; `read(rel)`: a document's text or null;
 * `norm(rel)`: a path typed in an action's arguments, made like those of `wrote`.
 * Returns null for a workflow outside the frieze, otherwise { workflow, steps: [{ key, state, doc? }] }
 * with state done, skipped (not done in EGM Office), current, next (the one « What next? »
 * prepares) or todo.
 */
function flowSteps({ workflow, args, status, wrote = [], runs = [], read = () => null, norm = (rel) => rel }) {
  const at = STEP_OF[workflow];
  if (!at) return null;
  const index = STEPS.indexOf(at);
  const files = [...new Set(wrote.filter((rel) => typeof rel === 'string' && rel).reverse())].reverse();
  const typed = (rel) => (rel ? norm(rel) : undefined);
  const docs = {};
  if (at === 'brainstorm') docs.brainstorm = files.find((rel) => BRIEF.test(base(rel))) ?? files[0];
  if (at === 'draft') {
    docs.brainstorm = typed(argsTarget(args));
    docs.draft = files.find((rel) => DESIGN.test(rel) && !isReport(rel));
  }
  if (at === 'review') {
    docs.draft = typed(argsTarget(args));
    docs.review = reportOf(files);
  }
  if (at === 'resolve') {
    const given = resolveArgs(args);
    docs.review = typed(given.report);
    docs.draft = typed(given.document);
    docs.resolve = docs.draft;
  }
  // Back through the earlier actions: the one that wrote each document, and what it started from.
  const made = { [at]: true };
  const writer = (key) => docs[key] && runs.find((run) => WORKFLOWS[key].includes(run.workflow) && run.wrote?.has(docs[key]));
  if (index > 2) {
    const run = writer('review');
    if (run) {
      made.review = true;
      docs.draft ??= typed(argsTarget(run.args));
    }
  }
  if (index > 1) {
    const run = writer('draft');
    if (run) {
      made.draft = true;
      docs.brainstorm ??= typed(argsTarget(run.args));
    }
  }
  if (index > 0 && writer('brainstorm')) made.brainstorm = true;

  // The action shown: done once it finished and « What next? » does not offer to resume it (a
  // review without its final report, a draft not saved, a resolve left pending); then the next
  // step is the one « What next? » prepares. Otherwise still the current step.
  let state = 'current';
  let next = false;
  let resolvedInReview = false;
  if (status === 'done') {
    const { steps } = nextSteps({ workflow, args, wrote: files, read });
    if (!steps.some((step) => step.kind === 'resume')) {
      state = 'done';
      // The last step (resolve) has none: what « What next? » offers after it is outside the path.
      next = !!STEPS[index + 1] && steps.some((step) => step.kind === 'action' && STEP_OF[step.workflow] === STEPS[index + 1]);
      // A review whose findings were resolved on the way goes straight to the implementation.
      resolvedInReview = at === 'review' && steps.some((step) => step.kind === 'prompt');
    }
  }
  if (resolvedInReview) docs.resolve = docs.draft;
  const steps = STEPS.map((key, i) => {
    const step = { key, state: i < index ? (made[key] ? 'done' : 'skipped') : i === index ? state : next && i === index + 1 ? 'next' : resolvedInReview ? 'done' : 'todo' };
    if (docs[key]) step.doc = docs[key];
    return step;
  });
  return { workflow, steps };
}

module.exports = { flowSteps, STEPS, STEP_OF };
