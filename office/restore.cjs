// Rebuilds what the EGM Office panel showed for a run from the files the engine keeps
// (.egm-office/runs/<id>/run.json and events.jsonl): after VS Code is closed and opened again,
// the panel shows the project's last action as it was left, with its journal and its files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readAnswers, answerLine } = require('./media/markdown.js');
const { readEvents } = require('./history.cjs');

/** The run's events, oldest first ([] when the file is missing or unreadable). */
function readHistory(runDir) {
  return readEvents(runDir);
}

/**
 * The documents prepared to ask someone's opinion in this run (`opinions/`), newest first, for the
 * panel's own list: { report, question, note, mtime }.
 */
function opinionDocuments(runDir, folder) {
  const dir = path.join(runDir, 'opinions');
  let names = [];
  try { names = fs.readdirSync(dir).filter((name) => /^\d+\.json$/.test(name)); } catch { return []; }
  return names.sort((a, b) => parseInt(b, 10) - parseInt(a, 10)).flatMap((name) => {
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      const file = path.join(dir, path.basename(saved.file));
      // When it was prepared: the document itself may have been edited since.
      const { mtimeMs } = fs.statSync(path.join(dir, name));
      if (!fs.existsSync(file)) return [];
      const item = { report: path.relative(folder, file).split(path.sep).join('/'), question: String(saved.question ?? ''), note: String(saved.note ?? ''), mtime: mtimeMs };
      // Added by the person, about no question of the Elephant: named by its own title.
      const title = item.question || item.note ? '' : /^#\s+(.+?)\s*#*\s*$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
      if (title) item.title = title;
      if (!saved.received) return [item];
      const author = readAnswers(fs.readFileSync(file, 'utf8'))?.fields.find((field) => field.kind === 'name')?.value.split('\n')[0] ?? '';
      return [{ ...item, received: true, name: author }];
    } catch {
      return []; // unreadable, or removed by the person
    }
  });
}

/** Report paths are shown relative to the project when they are inside it. */
function relativize(event, folder) {
  const rel = (file) => path.relative(folder, file).split(path.sep).join('/');
  if (event.type === 'goldfish.end' && event.report) return { ...event, report: rel(event.report) };
  if ((event.type === 'deliverable' || event.type === 'source') && event.path) return { ...event, path: rel(event.path) };
  return event;
}

/**
 * The panel messages that show `record` (an entry of listRuns) as it was left: its reset, then
 * every event. A run cut short (VS Code closed while it ran) has no run.end: one is added, so
 * no question is left open in a panel that cannot answer it.
 */
function restoreMessages(record, events, folder, { label, engine }) {
  const messages = [{
    type: 'reset', action: label, workflow: record.workflow, model: record.model,
    goldfishModel: record.goldfishModel ?? record.model, language: record.language,
    engine, project: path.basename(folder), resumed: false,
  }];
  for (const event of events) messages.push({ type: 'event', event: relativize(event, folder) });
  const last = events.filter((e) => e.type === 'run.start' || e.type === 'run.end').at(-1);
  if (events.length && last?.type !== 'run.end') {
    messages.push({ type: 'event', event: { type: 'run.end', status: 'running', turns: record.turns ?? 0, ts: events.at(-1).ts } });
  }
  return messages;
}

/**
 * True when the run ended on its own (`done`) and was not paused: neither the person's last answer
 * asks for a pause, nor does the Elephant's last message open on one (« The review is paused… »,
 * after « I update the document first »; its first sentence only, since a design may speak of a
 * pause of its own). The panel reads both the same way (panel.js, run.end). Resuming a finished
 * run means adding to it, so the person is asked whether to complete it or only look at it.
 */
const PAUSE_ANSWER = /\b(pause|pausa)\b/i;
const PAUSE_SAID = /^[^.!?\n]*\b(?:en pause|paused|on hold|en pausa|pausad[oa]|pausiert)\b/i;
function isFinished(record, events) {
  if (record?.status !== 'done') return false;
  const last = events.filter((e) => e.type === 'answer').at(-1);
  const said = events.filter((e) => e.type === 'lead.turn.end').at(-1);
  return !PAUSE_ANSWER.test(String(last?.answer ?? '')) && !PAUSE_SAID.test(String(said?.output ?? '').trim());
}

/**
 * « Complete it » on a finished run: its folder as it was (journal, state, turns, reports), kept in
 * `.before-resume/` inside it, so « Undo the resume » can bring the finished run back. Only the
 * run's own files: the documents the Elephant changes in the project are not kept.
 */
const BEFORE_RESUME = '.before-resume';

/** Keeps a copy of the run's folder before « Complete it » (an earlier copy is replaced). */
function saveBeforeResume(runDir) {
  const target = path.join(runDir, BEFORE_RESUME);
  const temporary = `${target}.tmp`;
  fs.rmSync(temporary, { recursive: true, force: true });
  fs.mkdirSync(temporary);
  for (const name of fs.readdirSync(runDir)) {
    if (name === BEFORE_RESUME || name === `${BEFORE_RESUME}.tmp`) continue;
    fs.cpSync(path.join(runDir, name), path.join(temporary, name), { recursive: true });
  }
  fs.rmSync(target, { recursive: true, force: true });
  fs.renameSync(temporary, target);
}

/** True when the run was completed from a finished state and can go back to it. */
function canUndoResume(runDir) {
  return fs.existsSync(path.join(runDir, BEFORE_RESUME, 'run.json'));
}

/**
 * Which copy is kept (when it was made), to remove that one only: undefined without a copy.
 */
function beforeResumeStamp(runDir) {
  try {
    return fs.statSync(path.join(runDir, BEFORE_RESUME, 'run.json')).mtimeMs;
  } catch {
    return undefined;
  }
}

/**
 * The resume ended on its own (`done`): the copy is removed, and the run can no longer go back.
 * With `stamp`, only that copy: not a newer one made by another « Complete it » meanwhile.
 */
function dropBeforeResume(runDir, stamp) {
  if (stamp !== undefined && beforeResumeStamp(runDir) !== stamp) return;
  fs.rmSync(path.join(runDir, BEFORE_RESUME), { recursive: true, force: true });
}

/**
 * Brings the run's folder back to what it was before « Complete it »: what the resume added is
 * removed, the copy put back. The opinion documents stay as they are now: the person writes in them,
 * whatever the Elephant did meanwhile. The copy is only removed once every file is back, so a failure
 * part way can be tried again. False when there is no copy.
 */
function undoResume(runDir) {
  if (!canUndoResume(runDir)) return false;
  const saved = path.join(runDir, BEFORE_RESUME);
  for (const name of fs.readdirSync(runDir)) {
    if (name !== BEFORE_RESUME && name !== 'opinions') fs.rmSync(path.join(runDir, name), { recursive: true, force: true });
  }
  for (const name of fs.readdirSync(saved)) {
    if (name === 'opinions' && fs.existsSync(path.join(runDir, name))) continue;
    fs.renameSync(path.join(saved, name), path.join(runDir, name));
  }
  fs.rmSync(saved, { recursive: true, force: true });
  return true;
}

/**
 * Keeps a document added by the person (`file`, anywhere on the disk) beside those prepared in the
 * run, none of them replaced: several people can answer the same one. When it clearly comes from
 * one of them (the one it shares the most lines with), it is a reply to it and takes over its
 * question; filled in, it is a reply too; otherwise it is a questionnaire to answer or to send. Returns its path; a file
 * already in the run's `opinions/` is returned as it is.
 */
function saveReceivedOpinion(runDir, folder, file) {
  const dir = path.join(runDir, 'opinions');
  if (path.relative(dir, path.dirname(file)) === '') return file;
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const linesOf = (value) => new Set(value.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 3 && !answerLine(line)));
  const own = linesOf(text);
  let best = { share: 0 };
  for (const item of opinionDocuments(runDir, folder).filter((doc) => !doc.received)) {
    const theirs = [...linesOf(fs.readFileSync(path.resolve(folder, item.report), 'utf8'))];
    const share = theirs.filter((line) => own.has(line)).length / (theirs.length || 1);
    if (share > best.share) best = { share, item };
  }
  const from = best.share >= 0.3 ? best.item : undefined;
  const filled = readAnswers(text)?.fields.some((field) => field.value);
  const base = path.basename(file, path.extname(file)).replace(/^\d+-/, '');
  if (!from && !filled) return addOpinion(runDir, base, text);
  return addOpinion(runDir, `reply-${base}`, text, { question: from?.question ?? '', note: from?.note || undefined, received: true });
}

/** Writes a new document in the run's `opinions/`, with what is kept beside it. Returns its path. */
function addOpinion(runDir, name, text, saved = { question: '' }) {
  const dir = path.join(runDir, 'opinions');
  fs.mkdirSync(dir, { recursive: true });
  const number = String(Math.max(0, ...fs.readdirSync(dir).map((name) => (/^\d+\.json$/.test(name) ? parseInt(name, 10) : 0))) + 1).padStart(2, '0');
  const base = name.replace(/[^\p{L}\p{N}_.-]+/gu, '-').slice(0, 56).replace(/^[-.]+|[-.]+$/g, '') || 'document';
  const target = path.join(dir, `${number}-${base}.md`);
  fs.writeFileSync(target, text);
  fs.writeFileSync(path.join(dir, `${number}.json`), `${JSON.stringify({ file: path.basename(target), ...saved }, null, 2)}\n`);
  return target;
}

/**
 * Where a document named without its folder (« findings in critic_report.md ») may be, best first:
 * the documents of that name the run wrote or received, the latest first, then that name beside
 * each document of the run, then in EGM's own folder. Paths to check, absolute.
 */
function namedDocuments(name, events, folder) {
  const wanted = String(name).replace(/\\/g, '/').replace(/^\.\//, '');
  const known = events.map((e) => (e?.type === 'goldfish.end' ? e.report : e?.type === 'deliverable' || e?.type === 'source' ? e.path : undefined))
    .filter((file) => typeof file === 'string' && file).map((file) => path.resolve(folder, file)).reverse();
  const same = known.filter((file) => file.split(path.sep).join('/').toLowerCase().endsWith(`/${wanted.toLowerCase()}`));
  const beside = known.map((file) => path.resolve(path.dirname(file), wanted));
  return [...new Set([...same, ...beside, path.resolve(folder, 'docs', 'designs', wanted)])];
}

module.exports = { readHistory, namedDocuments, opinionDocuments, saveReceivedOpinion, addOpinion, relativize, restoreMessages, isFinished, saveBeforeResume, canUndoResume, undoResume, beforeResumeStamp, dropBeforeResume };
