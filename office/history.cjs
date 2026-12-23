// The events of a run, read so that it can be followed on another machine: an action shared in git,
// or whose project was moved, keeps in events.jsonl the absolute paths of where it was played.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const RUN_FOLDER = /[\\/]\.egm-office[\\/]runs[\\/][^\\/]+[\\/]?$/;
/** Fields that are a path and nothing else: their whole separator style follows this machine's. */
const PATHS = new Set(['path', 'report', 'runDir']);

/** The project a run folder belongs to, as written by any system; undefined for another path. */
function projectOf(runDir) {
  const text = String(runDir ?? '');
  return RUN_FOLDER.test(text) ? text.replace(RUN_FOLDER, '') : undefined;
}

/**
 * A function that moves the paths inside `from` (the project where it was played) to `to` (the
 * project here), in a value and everything it holds. Undefined when there is nothing to move.
 */
function mover(from, to, sep = path.sep) {
  const windows = /^[a-z]:|^\\\\/i.test(from ?? '');
  const key = (text) => (windows ? text.replace(/\//g, '\\').toLowerCase() : text);
  if (!from || !to || key(from) === key(to)) return undefined;
  const start = from.split(/[\\/]/).map((part) => part.replace(/[.*+?^${}()|[\]]/g, '\\$&')).join(windows ? '[\\\\/]' : '/');
  // The project's folder itself, or a path in it up to a space or a quote; never « <folder>-2 »,
  // nor the end of another path or address (« src/app » for a project in /app).
  const inText = new RegExp(`${windows ? '' : '(?<![\\p{L}\\p{N}_.~}])'}${start}(?:([\\\\/][^\\s"'\`<>()|*]*)|(?![\\w.-]))`, windows ? 'gi' : 'gu');
  const whole = new RegExp(`^${start}(?=[\\\\/]|$)`, windows ? 'i' : '');
  const seps = (text) => (windows || sep === '\\' ? text.replace(/[\\/]/g, sep) : text);
  const move = (value, name) => {
    if (typeof value === 'string') {
      return PATHS.has(name) && whole.test(value) ? to + seps(value.replace(whole, ''))
        : value.replace(inText, (_, rest = '') => to + seps(rest));
    }
    if (Array.isArray(value)) return value.map((item) => move(item));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [name === 'docs' ? move(k, 'path') : k, move(v, k)]));
    }
    return value;
  };
  return move;
}

/**
 * The events of `events.jsonl`, oldest first, unreadable lines skipped ([] without the file).
 * Each start or resume (`run.start`) says where the events after it were played: their paths in
 * that project are given as paths in this one. The file is left as it is.
 */
function readEvents(runDir) {
  let text = '';
  try { text = fs.readFileSync(path.join(runDir, 'events.jsonl'), 'utf8'); } catch { return []; }
  const here = projectOf(path.resolve(runDir));
  let move;
  return text.split('\n').filter(Boolean).flatMap((line) => {
    let event;
    try { event = JSON.parse(line); } catch { return []; } // cut short when VS Code closed
    if (event?.type === 'run.start') move = mover(projectOf(event.runDir), here);
    return [move ? move(event) : event];
  });
}

/** run.json as read on this machine: its folder, and the paths of its arguments, are the ones here. */
function localRecord(record, runDir) {
  const move = mover(projectOf(record.runDir), projectOf(path.resolve(runDir)));
  return { ...record, runDir, ...(move && record.args ? { args: move(record.args) } : {}) };
}

module.exports = { readEvents, localRecord, mover, projectOf };
