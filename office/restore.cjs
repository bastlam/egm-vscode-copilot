// Rebuilds what the EGM Office panel showed for a run from the files the engine keeps
// (.egm-office/runs/<id>/run.json and events.jsonl): after VS Code is closed and opened again,
// the panel shows the project's last action as it was left, with its journal and its files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

/** The run's events, oldest first ([] when the file is missing or unreadable). */
function readHistory(runDir) {
  try {
    return fs.readFileSync(path.join(runDir, 'events.jsonl'), 'utf8').split('\n').filter(Boolean).flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return []; // a line cut short when VS Code closed
      }
    });
  } catch {
    return [];
  }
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
    askInChat: false, engine, project: path.basename(folder), resumed: false,
  }];
  for (const event of events) messages.push({ type: 'event', event: relativize(event, folder) });
  const last = events.filter((e) => e.type === 'run.start' || e.type === 'run.end').at(-1);
  if (events.length && last?.type !== 'run.end') {
    messages.push({ type: 'event', event: { type: 'run.end', status: 'running', turns: record.turns ?? 0, ts: events.at(-1).ts } });
  }
  return messages;
}

/**
 * True when the run ended on its own (`done`) and was not paused by the person (their last answer
 * asks for a pause, as the panel reads it): resuming it means adding to finished work, so the
 * person is asked whether to complete it or only look at it.
 */
function isFinished(record, events) {
  if (record?.status !== 'done') return false;
  const last = events.filter((e) => e.type === 'answer').at(-1);
  return !/\b(pause|pausa)\b/i.test(String(last?.answer ?? ''));
}

module.exports = { readHistory, relativize, restoreMessages, isFinished };
