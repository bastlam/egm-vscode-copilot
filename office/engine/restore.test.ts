// Tests how the EGM Office panel is rebuilt from a run's files after VS Code is reopened (office/restore.cjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { readHistory, namedDocuments, opinionDocuments, saveReceivedOpinion, restoreMessages, isFinished, saveBeforeResume, canUndoResume, undoResume, beforeResumeStamp, dropBeforeResume } = require('../restore.cjs');

const folder = join(tmpdir(), 'projet');

test('the documents prepared for an opinion are listed newest first, those removed left out', () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-opinions-'));
  const runDir = join(project, '.egm-office', 'runs', 'r');
  assert.deepEqual(opinionDocuments(runDir, project), []);
  mkdirSync(join(runDir, 'opinions'), { recursive: true });
  const add = (n: string, saved: object | string, text?: string) => {
    writeFileSync(join(runDir, 'opinions', `${n}.json`), typeof saved === 'string' ? saved : JSON.stringify(saved));
    if (text) writeFileSync(join(runDir, 'opinions', `${n}-q.md`), text);
  };
  add('01', { file: '01-q.md', question: 'Quelle base ?' }, 'a');
  add('02', { file: '02-q.md', question: 'Étape 6 ?', note: 'Points majeurs' }, 'b');
  add('03', { file: '03-q.md', question: 'Supprimé' });
  add('04', '{');
  assert.deepEqual(opinionDocuments(runDir, project).map(({ mtime, ...item }: { mtime: number }) => ({ ...item, dated: mtime > 0 })), [
    { report: '.egm-office/runs/r/opinions/02-q.md', question: 'Étape 6 ?', note: 'Points majeurs', dated: true },
    { report: '.egm-office/runs/r/opinions/01-q.md', question: 'Quelle base ?', note: '', dated: true },
  ]);
});
test('a reply received is kept beside the document it answers, which stays as it was', () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-reply-'));
  const runDir = join(project, 'runs', 'r');
  const dir = join(runDir, 'opinions');
  mkdirSync(dir, { recursive: true });
  const text = (topic: string, name = '') => `# Votre avis\n\nLe sujet : ${topic}\nUne ligne sur ${topic}\n\n## Votre réponse\n\n- **Votre choix** : ${name && 'A'}\n- **Nom et date** : ${name}\n`;
  for (const [n, topic] of [['01', 'la base'], ['02', 'les droits']]) {
    writeFileSync(join(dir, `${n}-q.md`), text(topic));
    writeFileSync(join(dir, `${n}.json`), JSON.stringify({ file: `${n}-q.md`, question: `${topic} ?`, note: 'n' }));
  }
  const received = join(project, 'réponse (1).md');
  writeFileSync(received, `\uFEFF${text('la base', 'Léa')}`);
  const first = saveReceivedOpinion(runDir, project, received);
  assert.equal(first, join(dir, '03-reply-réponse-1.md'));
  assert.equal(readFileSync(join(dir, '01-q.md'), 'utf8'), text('la base'));
  const listed = opinionDocuments(runDir, project).find((item: any) => item.received);
  assert.deepEqual([listed.question, listed.name, listed.report], ['la base ?', 'Léa', 'runs/r/opinions/03-reply-réponse-1.md']);
  // A second person's reply never replaces the first; a file of the folder is not copied again.
  assert.match(saveReceivedOpinion(runDir, project, received), /04-reply/);
  assert.equal(saveReceivedOpinion(runDir, project, first), first);
  // A questionnaire written beforehand: no reply, no question made up for it, named by its title.
  writeFileSync(received, '# Choix techniques\n\nBonjour.');
  assert.equal(saveReceivedOpinion(runDir, project, received), join(dir, '05-réponse-1.md'));
  const added = opinionDocuments(runDir, project)[0];
  assert.deepEqual([added.title, added.question, added.received], ['Choix techniques', '', undefined]);
  // The same, filled in by someone, is a reply.
  writeFileSync(received, '# Autre sujet\n\n## Your answer\n\n- **Your choice** : B\n');
  assert.match(saveReceivedOpinion(runDir, project, received), /06-reply/);
  assert.equal(opinionDocuments(runDir, project)[0].received, true);
});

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
    engine: 'Copilot CLI', project: 'projet', resumed: false,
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
  // « I update the document first »: the pause is only in what the Elephant says, first thing.
  const said = (output: string) => [...answered('Je mets à jour le document d’abord'), { type: 'lead.turn.end', output }];
  for (const output of ['La revue est en pause pour que vous mettiez à jour `docs/x.md`.', 'The review is paused.', 'La revisión está en pausa.', 'Das Review ist pausiert.']) {
    assert.equal(isFinished({ status: 'done' }, said(output)), false, output);
  }
  assert.equal(isFinished({ status: 'done' }, said('La conception est enregistrée.\nLa diffusion en pause a sa propre icône.')), true, 'a pause of the design itself');
  const panel = readFileSync(join(import.meta.dirname, '..', 'media', 'panel.js'), 'utf8');
  const rule = /PAUSE_SAID = (\/.*\/i);/;
  assert.equal(rule.exec(panel)?.[1], rule.exec(readFileSync(join(import.meta.dirname, '..', 'restore.cjs'), 'utf8'))?.[1], 'the panel and the resume read a pause the same way');
});

test('« Undo the resume » brings back the run folder as it was before « Complete it »', () => {
  const runDir = mkdtempSync(join(tmpdir(), 'egm-undo-'));
  writeFileSync(join(runDir, 'run.json'), '{"status":"done","turns":2}\n');
  writeFileSync(join(runDir, 'events.jsonl'), '{"type":"run.end","status":"done"}\n');
  writeFileSync(join(runDir, 'lead-turn-01.md'), 'un');
  mkdirSync(join(runDir, 'results'));
  writeFileSync(join(runDir, 'results', '01-style.md'), 'rapport');
  assert.equal(canUndoResume(runDir), false);
  assert.equal(undoResume(runDir), false, 'nothing kept: nothing undone');
  mkdirSync(join(runDir, 'opinions'));
  writeFileSync(join(runDir, 'opinions', '01-avis.md'), 'vide');
  saveBeforeResume(runDir);
  assert.equal(canUndoResume(runDir), true);
  // Meanwhile the person fills one in, and adds another.
  writeFileSync(join(runDir, 'opinions', '01-avis.md'), 'rempli');
  writeFileSync(join(runDir, 'opinions', '02-reponse.md'), 'reçu');
  // The resume: turns, events, reports and the state change.
  writeFileSync(join(runDir, 'run.json'), '{"status":"stopped","turns":3}\n');
  writeFileSync(join(runDir, 'events.jsonl'), '{"type":"run.end","status":"done"}\n{"type":"run.start","resumed":true}\n');
  writeFileSync(join(runDir, 'lead-turn-02.md'), 'deux');
  writeFileSync(join(runDir, 'results', '02-design.md'), 'autre');
  mkdirSync(join(runDir, 'help'));
  assert.equal(undoResume(runDir), true);
  assert.equal(readFileSync(join(runDir, 'run.json'), 'utf8'), '{"status":"done","turns":2}\n');
  assert.equal(readFileSync(join(runDir, 'events.jsonl'), 'utf8'), '{"type":"run.end","status":"done"}\n');
  assert.deepEqual(readdirSync(runDir).sort(), ['events.jsonl', 'lead-turn-01.md', 'opinions', 'results', 'run.json']);
  assert.deepEqual(readdirSync(join(runDir, 'results')), ['01-style.md']);
  assert.equal(readFileSync(join(runDir, 'opinions', '01-avis.md'), 'utf8'), 'rempli', 'what the person typed stays');
  assert.equal(readFileSync(join(runDir, 'opinions', '02-reponse.md'), 'utf8'), 'reçu');
  assert.equal(existsSync(join(runDir, '.before-resume')), false, 'the copy is gone once used');
  assert.equal(canUndoResume(runDir), false);
});

test('a second « Complete it » replaces the copy, and the copy is never copied into itself', () => {
  const runDir = mkdtempSync(join(tmpdir(), 'egm-undo-'));
  writeFileSync(join(runDir, 'run.json'), '{"turns":1}\n');
  saveBeforeResume(runDir);
  writeFileSync(join(runDir, 'run.json'), '{"turns":2}\n');
  saveBeforeResume(runDir);
  assert.deepEqual(readdirSync(join(runDir, '.before-resume')), ['run.json']);
  writeFileSync(join(runDir, 'run.json'), '{"turns":3}\n');
  undoResume(runDir);
  assert.equal(readFileSync(join(runDir, 'run.json'), 'utf8'), '{"turns":2}\n');
});

test('a resume that ended on its own drops its copy, but not a newer one', async () => {
  const runDir = mkdtempSync(join(tmpdir(), 'egm-undo-'));
  writeFileSync(join(runDir, 'run.json'), '{"turns":1}\n');
  assert.equal(beforeResumeStamp(runDir), undefined);
  saveBeforeResume(runDir);
  const stamp = beforeResumeStamp(runDir);
  assert.notEqual(stamp, undefined);
  // Another « Complete it » meanwhile: its copy stays.
  await new Promise((resolve) => setTimeout(resolve, 20));
  writeFileSync(join(runDir, 'run.json'), '{"turns":2}\n');
  saveBeforeResume(runDir);
  dropBeforeResume(runDir, stamp);
  assert.equal(canUndoResume(runDir), true, 'a newer copy is kept');
  dropBeforeResume(runDir, beforeResumeStamp(runDir));
  assert.equal(canUndoResume(runDir), false);
  assert.equal(existsSync(join(runDir, '.before-resume')), false);
});

test('a document named without its folder: the run\'s own first, the latest one, then beside its documents', () => {
  const folder = join(tmpdir(), 'named-project');
  const at = (...parts: string[]) => join(folder, ...parts);
  const events = [
    { type: 'deliverable', path: at('old', 'critic_report.md') },
    { type: 'gate' },
    { type: 'deliverable', path: at('docs', 'designs', 'critic_report.md') },
    { type: 'goldfish.end', report: at('.egm-office', 'runs', 'r', 'reports', 'style.md') },
  ];
  assert.deepEqual(namedDocuments('critic_report.md', events, folder).slice(0, 2), [at('docs', 'designs', 'critic_report.md'), at('old', 'critic_report.md')]);
  assert.equal(namedDocuments('designs/critic_report.md', events, folder)[0], at('docs', 'designs', 'critic_report.md'));
  assert.equal(namedDocuments('report.md', events, folder).includes(at('docs', 'designs', 'critic_report.md')), false, 'the whole name only');
  assert.ok(namedDocuments('smiley.md', events, folder).includes(at('docs', 'designs', 'smiley.md')), 'beside its documents');
  assert.deepEqual(namedDocuments('smiley.md', [], folder), [at('docs', 'designs', 'smiley.md')]);
});

test('an empty questionnaire is no reply to another one: what all of them share does not count', () => {
  const { newQuestions, editQuestion } = require('../media/markdown.js');
  const folder = mkdtempSync(join(tmpdir(), 'egm-blank-'));
  const runDir = join(folder, '.egm-office', 'runs', 'r');
  const blank = (title: string, names: string[]): string => names.reduce((text, name) => editQuestion(text, { action: 'add', title: name, detail: '' }).text, newQuestions(title, 'French'));
  const outside = join(folder, 'recu.md');
  mkdirSync(join(runDir, 'opinions'), { recursive: true });
  writeFileSync(join(runDir, 'opinions', '01-budget.md'), blank('Budget', ['Coût', 'Délai', 'Équipe']));
  writeFileSync(join(runDir, 'opinions', '01.json'), JSON.stringify({ file: '01-budget.md', question: '' }));
  writeFileSync(outside, blank('Sécurité', ['Accès']));
  const file = saveReceivedOpinion(runDir, folder, outside);
  assert.equal(opinionDocuments(runDir, folder).find((d: { report: string }) => file.endsWith(d.report.split('/').pop()!)).received, undefined);
});
