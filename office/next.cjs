'use strict';
// « What next? »: the steps EGM Office suggests once an action has finished, after EGM's own
// « What to Run Next » table (getting_started.md): read what was written first, then the usual
// next workflow. Nothing starts on its own: each action step only prepares an action, which the
// person still sets up and confirms. Worked out from the action's workflow, its arguments and the
// documents it wrote: no request, the same answer every time.

const path = require('path');

/** Where EGM saves finished designs. */
const DESIGN = /^docs\/designs\/[^/]+\.md$/i;
/** Names that say a findings report, in the languages EGM writes (as in pickResolve). */
const REPORT = /report|rapport|review|relecture|revue|goldfish|findings|constats/i;
/**
 * Reports written once a review has gone through its stages, best first: the consolidated report,
 * the Goldfish review report (or a later round of it: goldfish_review_report_round2.md…), the
 * readiness report of the last stage.
 */
const FINAL_REPORTS = [/^consolidated_review_report/i, /^goldfish_review/i, /^implementation_readiness_report/i];
const BRIEF = /brief|discussion_summary/i;
/** EGM's mark of a resolved review report (« Status: resolved »), bold or not, in the languages EGM writes. */
const STATUS = /^[^\p{L}\n]*(status|statut|estado)[^\p{L}\n]*:[^\p{L}\n]*(\p{L}+)/imu;
const RESOLVED = /^(resolved|résolue?|resuelt[oa]|gelöst|geklärt|erledigt)$/iu;
/** EGM Lite's plan (its checklist) and its other working files, at the project's root. */
const LITE_CHECKLIST = 'egm_lite_checklist.md';
const LITE_FILE = /^egm_lite_/i;
/** A task of the checklist still to do: « - [ ] … ». */
const OPEN_TASK = /^\s*[-*]\s+\[ \]/m;

const base = (rel) => path.posix.basename(rel);
const isReport = (rel) => REPORT.test(base(rel));

/** The report a review wrote: its last stage's, otherwise the latest (undefined: none). */
function reportOf(files) {
  const reports = files.filter(isReport);
  return FINAL_REPORTS.map((name) => reports.findLast((rel) => name.test(base(rel)))).find(Boolean) ?? reports.at(-1);
}
const isFinal = (rel) => !!rel && FINAL_REPORTS.some((name) => name.test(base(rel)));

/** 'resolved', 'open', or undefined when the report does not say (in words known here). */
function reportStatus(text) {
  const [, label, word] = STATUS.exec(text ?? '') ?? [];
  if (!word) return undefined;
  if (RESOLVED.test(word)) return 'resolved';
  // EGM's own label is « Status »; a translated one with another word tells nothing sure.
  return /^status$/i.test(label) ? 'open' : undefined;
}

/**
 * The arguments of a second reading of a plan corrected after its review, for the Elephant (in
 * English, whatever the interface language): the last stage only, and what a correction forgets.
 */
const REREAD = 'Implementation plan only: re-read';
const rereadArgs = (document) => `${document} — ${REREAD} the plan, corrected since the Goldfish last read it. `
  + 'Have the reviewers also check that every goal, user journey and target file of the document belongs to a phase of the plan, and that each phase has an exit criterion.';

/** The documents an action wrote after its last Goldfish (all of them when it had none): `events`, its journal. */
function wroteSinceGoldfish(events) {
  const last = events.findLastIndex((e) => e?.type === 'goldfish.end');
  return events.slice(last + 1).filter((e) => e?.type === 'deliverable' && typeof e.path === 'string').map((e) => e.path);
}

/**
 * Whether `document` was corrected since the Goldfish last read it, from the project's actions,
 * newest first ({ workflow, args, goldfish, sinceGoldfish: Set }), back to its latest review:
 * { changed, reread }, with `reread` when that review was already a second reading. Never
 * reviewed in EGM Office: nothing to say.
 */
function planState(document, runs, norm = (rel) => rel) {
  let changed = false;
  for (const run of document ? runs : []) {
    if (run.sinceGoldfish?.has(document)) changed = true;
    const target = /^egm-review(-loop)?$/.test(run.workflow) && run.goldfish ? argsTarget(run.args) : undefined;
    if (target && norm(target) === document) return { changed, reread: String(run.args).includes(REREAD) };
  }
  return { changed: false, reread: false };
}

/**
 * The document an action was given: the start of its arguments, when it is a Markdown path
 * (« docs/a.md », « docs/a.md — focus on errors », « docs/a.md » then instructions below).
 */
function argsTarget(args) {
  const first = String(args ?? '').split('\n')[0].split(/\s—\s/)[0].trim();
  return /\.md$/i.test(first) && !/\s/.test(first) ? first : undefined;
}

/** A resolve's arguments: « Report: X — Document: Y » (see pickResolve). */
function resolveArgs(args) {
  const m = /Report:\s*(.+?)(?:\s+—\s+Document:\s*(.+))?$/m.exec(String(args ?? ''));
  return { report: m?.[1]?.trim(), document: m?.[2]?.trim() };
}

/**
 * `wrote`: the documents the action wrote, relative to the project with « / », in order.
 * `read(rel)`: a document's text, or null. `plan(document)`: its planState(). Returns { steps }, each step one of:
 *   { kind: 'read', path }                    open a document
 *   { kind: 'action', workflow, ...preset }   prepare an action (target, report, document, source, reread)
 *   { kind: 'resume' }                        resume an action
 *   { kind: 'note', key }                     a line of advice (i18n key next.note.*)
 */
function nextSteps({ workflow, args, wrote = [], read = () => null, plan = () => ({ changed: false, reread: false }) }) {
  // Each document once, where it was last written: the latest round of a review comes last.
  const files = [...new Set(wrote.filter((rel) => typeof rel === 'string' && rel).reverse())].reverse();
  const steps = [];
  const readStep = (rel) => { if (rel) steps.push({ kind: 'read', path: rel }); };
  const design = files.find((rel) => DESIGN.test(rel) && !isReport(rel));
  /** After the findings are resolved: approve the design, have a corrected plan read again, implement it. */
  const toImplement = (document) => {
    steps.push({ kind: 'note', key: 'next.note.approve' });
    if (!document) return;
    // Corrections are written by the Elephant alone: the Goldfish are offered to read them. After
    // a second reading it is only a possibility (`again`: not the button put forward), since a
    // reading nearly always finds something.
    const { changed, reread } = plan(document);
    if (changed) {
      steps.push({ kind: 'note', key: reread ? 'next.note.planChangedAgain' : 'next.note.planChanged' },
        { kind: 'action', workflow: 'egm-review', target: document, reread: true, ...(reread ? { again: true } : {}) });
    }
    // Implemented outside EGM Office, by a coding agent: a prompt that keeps it to the document
    // (environment checked first, no departure without the person's say), then the drift report.
    steps.push({ kind: 'prompt', document }, { kind: 'action', workflow: 'egm-drift-report', target: document });
  };
  switch (workflow) {
    case 'egm-brainstorm': {
      const brief = files.find((rel) => BRIEF.test(base(rel))) ?? files[0];
      readStep(brief);
      steps.push({ kind: 'action', workflow: 'egm-draft', ...(brief ? { source: brief } : {}) });
      break;
    }
    case 'egm-draft': {
      if (design) {
        readStep(design);
        steps.push({ kind: 'action', workflow: 'egm-review', target: design });
      } else {
        readStep(files.find((rel) => /design_draft/i.test(base(rel))) ?? files[0]);
        steps.push({ kind: 'note', key: 'next.note.draftNotSaved' }, { kind: 'resume' });
      }
      break;
    }
    case 'egm-review':
    case 'egm-review-loop': {
      const document = argsTarget(args);
      const report = reportOf(files);
      const final = isFinal(report);
      if (!report) {
        steps.push({ kind: 'note', key: 'next.note.nothingWritten' }, { kind: 'resume' });
        break;
      }
      readStep(report);
      // Its findings were resolved during the review itself: nothing left for a resolve.
      if (final && document && reportStatus(read(report)) === 'resolved') {
        toImplement(document);
        break;
      }
      if (!final) steps.push({ kind: 'note', key: 'next.note.reviewPartial' }, { kind: 'resume' });
      steps.push({ kind: 'action', workflow: 'egm-resolve', report, ...(document ? { document } : {}) });
      break;
    }
    case 'egm-resolve': {
      const given = resolveArgs(args);
      const document = given.document ?? design;
      // The report's own « Status: », where EGM marks it resolved; none at all: not known.
      const marked = [given.report, ...files.filter(isReport)].filter(Boolean)
        .map((rel) => reportStatus(read(rel))).find(Boolean);
      if (marked && marked !== 'resolved') {
        steps.push({ kind: 'note', key: 'next.note.resolvePending' }, { kind: 'resume' });
        break;
      }
      readStep(document);
      toImplement(document);
      break;
    }
    case 'egm-lite': {
      // Its checklist with tasks still open: planned and reviewed, not implemented yet. EGM Lite
      // implements it on « exec », in an action of its own.
      const checklist = files.find((rel) => base(rel).toLowerCase() === LITE_CHECKLIST) ?? LITE_CHECKLIST;
      if (OPEN_TASK.test(read(checklist) ?? '')) {
        readStep(checklist);
        steps.push({ kind: 'note', key: 'next.note.liteExec' }, { kind: 'action', workflow: 'egm-lite', document: checklist, exec: true });
        break;
      }
      // Otherwise the document it changed, before its own working files (alternatives, checklist).
      const document = design ?? files.find((rel) => !isReport(rel) && !LITE_FILE.test(base(rel))) ?? files[0];
      readStep(document);
      if (document && DESIGN.test(document)) {
        steps.push({ kind: 'note', key: 'next.note.liteReview' }, { kind: 'action', workflow: 'egm-review', target: document });
      }
      break;
    }
    case 'egm-drift-report': {
      const document = argsTarget(args);
      const report = files.find(isReport) ?? files[0];
      readStep(report);
      if (report) steps.push({ kind: 'action', workflow: 'egm-lite', report, ...(document ? { document } : {}) });
      break;
    }
    default:
      for (const rel of files.slice(0, 2)) readStep(rel);
  }
  return { steps };
}

module.exports = { nextSteps, planState, wroteSinceGoldfish, rereadArgs, argsTarget, resolveArgs, reportOf, isReport, BRIEF, DESIGN };
