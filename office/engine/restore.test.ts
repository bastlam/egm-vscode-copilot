// Tests how the EGM Office panel is rebuilt from a run's files after VS Code is reopened (office/restore.cjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { readHistory, restoreMessages, isFinished } = require('../restore.cjs');

const folder = join(tmpdir(), 'projet');
const record = { workflow: 'egm-review', model: 'auto', language: 'French', turns: 12 };

test('a paused run is shown as it was left: journal, reports and deliverables, nothing left open', () => {
  const events = [
    { ts: 1, type: 'run.start', model: 'auto', goldfishModel: 'auto', resumed: false },
    { ts: 2, type: 'goldfish.end', id: '01-style', key: 'style', status: 'completed', report: join(folder, '.egm-office', 'r.md'), attempt: 1, ms: 5 },
    { ts: 3, type: 'deliverable', path: join(folder, 'critic_report.md'), turn: 11 },
    { ts: 4, type: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Mettre la revue en pause'] } },
    { ts: 5, type: 'answer', answer: 'option 1: Mettre la revue en pause' },
    { ts: 6, type: 'run.end', status: 'done', turns: 12 },
  ];
  const messages = restoreMessages(record, events, folder, { label: 'Revue', engine: 'Copilot CLI' });
  assert.deepEqual(messages[0], {
    type: 'reset', action: 'Revue', workflow: 'egm-review', model: 'auto', goldfishModel: 'auto', language: 'French',
    askInChat: false, engine: 'Copilot CLI', project: 'projet', resumed: false,
  });
  assert.equal(messages.length, 1 + events.length, 'no run.end added: the run ended');
  assert.equal(messages[2].event.report, '.egm-office/r.md');
  assert.equal(messages[3].event.path, 'critic_report.md');
  assert.equal(messages[6].event.ts, 6, 'times are kept for the journal');
});

test('a run cut short by closing VS Code ends as interrupted, and a resumed one with its last part', () => {
  const cut = [
    { ts: 1, type: 'run.start' }, { ts: 2, type: 'run.end', status: 'stopped', turns: 3 },
    { ts: 3, type: 'run.start', resumed: true }, { ts: 4, type: 'question', question: 'Quel public ?' },
  ];
  const messages = restoreMessages(record, cut, folder, { label: 'Revue', engine: 'Copilot CLI' });
  assert.deepEqual(messages.at(-1), { type: 'event', event: { type: 'run.end', status: 'running', turns: 12, ts: 4 } });
  assert.deepEqual(restoreMessages(record, [], folder, { label: 'Revue' }).length, 1, 'no events: the reset only');
});

test('the history skips a line cut short and a missing file reads as empty', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-restore-'));
  writeFileSync(join(dir, 'events.jsonl'), '{"type":"run.start"}\n{"type":"stage","label":"Ét\n');
  assert.deepEqual(readHistory(dir), [{ type: 'run.start' }]);
  assert.deepEqual(readHistory(join(dir, 'absent')), []);
});

test('a finished run is told apart from a paused, stopped or interrupted one', () => {
  const answered = (answer: string) => [{ type: 'question', question: 'Suite ?' }, { type: 'answer', answer }];
  assert.equal(isFinished({ status: 'done' }, answered('option 0: Valider le brief')), true);
  assert.equal(isFinished({ status: 'done' }, []), true);
  assert.equal(isFinished({ status: 'done' }, answered('option 2: Mettre la revue en pause')), false, 'paused: resumed as before');
  assert.equal(isFinished({ status: 'done' }, answered('Pausa, por favor')), false);
  for (const status of ['stopped', 'failed', 'max-turns', 'running']) assert.equal(isFinished({ status }, []), false, status);
});
