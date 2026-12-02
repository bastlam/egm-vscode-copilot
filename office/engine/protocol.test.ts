import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseTurnEnd, readDispatches, officeGuide, firstLeadPrompt, MARK_WAIT, MARK_DONE } from './protocol.ts';
import { goldfishFlags, leadFlags, copilotArgs } from './copilot.ts';

test('a fenced egm-gate block at the end is a single-select gate', () => {
  const end = parseTurnEnd('Résumé.\n\n```egm-gate\n{"question": "Suite ?", "options": ["Étape 8", "Arrêter"]}\n```\n');
  assert.deepEqual(end, { kind: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Arrêter'] } });
});

test('wait and done markers end a turn only on the last line', () => {
  assert.equal(parseTurnEnd(`Requêtes écrites.\n${MARK_WAIT}`).kind, 'wait');
  assert.equal(parseTurnEnd(`Terminé.\n\n${MARK_DONE}\n`).kind, 'done');
  assert.equal(parseTurnEnd(`${MARK_WAIT}\nQuel fichier ?`).kind, 'question');
});

test('an invalid gate falls back to an open question with the last paragraph', () => {
  const end = parseTurnEnd('Contexte.\n\nQuel est le chemin du document ?');
  assert.deepEqual(end, { kind: 'question', question: 'Quel est le chemin du document ?' });
  assert.equal(parseTurnEnd('```egm-gate\n{"question": "Q", "options": []}\n```').kind, 'question');
});

test('dispatch files are read once, in order, and an unreadable one has no task', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-'));
  try {
    const dispatch = join(dir, 'dispatch');
    mkdirSync(dispatch);
    writeFileSync(join(dispatch, '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: 'Relire.' }));
    writeFileSync(join(dispatch, '01-design_critic.json'), JSON.stringify({ key: 'design_critic', task: 'Critiquer.' }));
    writeFileSync(join(dispatch, '01-broken.json'), '{not json');
    const first = readDispatches(dispatch, new Set());
    assert.deepEqual(first.map((d) => d.id), ['01-broken', '01-design_critic', '01-style']);
    assert.equal(first[0].task, '');
    assert.equal(first[1].title, 'design_critic');
    assert.deepEqual(readDispatches(dispatch, new Set(first.map((d) => d.id))), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('goldfish cannot write, run commands or delegate; the lead cannot run commands or delegate', () => {
  const goldfish = goldfishFlags();
  for (const flag of ['--deny-tool=shell', '--deny-tool=write', '--no-ask-user']) assert.ok(goldfish.includes(flag), flag);
  for (const flags of [goldfish, leadFlags()]) {
    const excluded = flags.slice(flags.indexOf('--excluded-tools') + 1);
    assert.deepEqual(excluded, ['task', 'run_dynamic_workflow', 'write_agent']);
    assert.ok(flags.includes('--deny-tool=shell'));
  }
});

test('the lead session is started once then resumed, with the chosen model', () => {
  const base = { prompt: 'p', cwd: '.', model: 'claude-sonnet-5.5', flags: [], timeoutMs: 1 };
  assert.deepEqual(copilotArgs({ ...base, sessionId: 'abc' }).slice(0, 6), ['-p', 'p', '-s', '--model', 'claude-sonnet-5.5', '--session-id=abc']);
  assert.ok(copilotArgs({ ...base, resume: 'abc' }).includes('--resume=abc'));
});

test('the first prompt names the workflow, the author and the dispatch area', () => {
  const prompt = firstLeadPrompt(officeGuide('/egm', '/run', 'French'), 'egm-review', 'docs/a.md', 'Bastien');
  assert.match(prompt, /skills\/egm-review\/SKILL\.md/);
  assert.match(prompt, /Author .*: Bastien/);
  assert.match(prompt, /\/run\/dispatch\//);
  assert.match(prompt, /write only dispatch files there/);
  assert.match(prompt, /question and every option in French/);
});
