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
/** EGM's mark of a resolved review report (« Status: resolved »), bold or not. */
const STATUS = /^\W*status\W*:\W*(\w+)/im;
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
 * `read(rel)`: a document's text, or null. Returns { steps }, each step one of:
 *   { kind: 'read', path }                    open a document
 *   { kind: 'action', workflow, ...preset }   prepare an action (target, report, document, source, text)
 *   { kind: 'resume' }                        resume an action
 *   { kind: 'note', key }                     a line of advice (i18n key next.note.*)
 */
function nextSteps({ workflow, args, wrote = [], read = () => null }) {
  // Each document once, where it was last written: the latest round of a review comes last.
  const files = [...new Set(wrote.filter((rel) => typeof rel === 'string' && rel).reverse())].reverse();
  const steps = [];
  const readStep = (rel) => { if (rel) steps.push({ kind: 'read', path: rel }); };
  const design = files.find((rel) => DESIGN.test(rel) && !isReport(rel));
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
      if (!final) steps.push({ kind: 'note', key: 'next.note.reviewPartial' }, { kind: 'resume' });
      steps.push({ kind: 'action', workflow: 'egm-resolve', report, ...(document ? { document } : {}) });
      break;
    }
    case 'egm-resolve': {
      const given = resolveArgs(args);
      const document = given.document ?? design;
      // The report's own « Status: », where EGM marks it resolved; none at all: not known.
      const marked = [given.report, ...files.filter(isReport)].filter(Boolean)
        .map((rel) => STATUS.exec(read(rel) ?? '')?.[1]?.toLowerCase()).find(Boolean);
      if (marked && marked !== 'resolved') {
        steps.push({ kind: 'note', key: 'next.note.resolvePending' }, { kind: 'resume' });
        break;
      }
      readStep(document);
      steps.push({ kind: 'note', key: 'next.note.approve' });
      // Implemented outside EGM Office, by a coding agent: a prompt that keeps it to the document
      // (environment checked first, no departure without the person's say), then the drift report.
      if (document) steps.push({ kind: 'prompt', document }, { kind: 'action', workflow: 'egm-drift-report', target: document });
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

module.exports = { nextSteps, argsTarget, resolveArgs, reportOf, isReport, BRIEF, DESIGN };
