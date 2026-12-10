// The dunce's help (helper.ts): context of the question, read-only flags, one session per conversation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { helperContext, helperPrompt, helperResumePrompt, helperFollowUp, helperFlagsFor, askHelper, forgetHelper, lastHelperConversation } from './helper.ts';
import type { HelperAsk } from './helper.ts';
import type { Engine } from './copilot.ts';

const FAKES: Record<Engine, string> = {
  copilot: resolve(import.meta.dirname, 'fake-copilot.mjs'),
  claude: resolve(import.meta.dirname, 'fake-claude.mjs'),
  codex: resolve(import.meta.dirname, 'fake-codex.mjs'),
};

/** A project with a run stopped on a gate: a turn of the Elephant, a Goldfish report, a deliverable. */
function stoppedRun(): { project: string; runDir: string } {
  const project = mkdtempSync(join(tmpdir(), 'egm-help-'));
  const runDir = join(project, '.egm-office', 'runs', 'egm-review-1');
  mkdirSync(join(runDir, 'results'), { recursive: true });
  const report = join(runDir, 'results', '01-style.md');
  writeFileSync(report, '- Major: x\n');
  writeFileSync(join(project, 'critic_report.md'), '# Revue\n');
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ workflow: 'egm-review', args: 'docs/design.md' }));
  const events = [
    { type: 'run.start', workflow: 'egm-review' },
    { type: 'lead.turn.end', turn: 1, output: 'Premier tour.\nEGM-OFFICE: WAIT' },
    { type: 'goldfish.end', id: '01-style', key: 'style', status: 'completed', report },
    { type: 'goldfish.end', id: '01-zoom_out', key: 'zoom_out', status: 'not run', report: join(runDir, 'results', '01-zoom_out.md') },
    { type: 'deliverable', path: join(project, 'critic_report.md'), turn: 2 },
    { type: 'lead.turn.end', turn: 2, output: 'Revue écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Étape 8", "Arrêter"]}\n```\n' },
    { type: 'gate', gate: { question: 'Étape 7 terminée. Suite ?', options: ['Étape 8', 'Arrêter'] } },
  ];
  writeFileSync(join(runDir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  return { project, runDir };
}

test('the context is what the person sees: question, options, last text, reports and documents', () => {
  const { project, runDir } = stoppedRun();
  const ctx = helperContext(runDir, project);
  assert.equal(ctx.workflow, 'egm-review');
  assert.equal(ctx.args, 'docs/design.md');
  assert.equal(ctx.question, 'Étape 7 terminée. Suite ?');
  assert.deepEqual(ctx.options, ['Étape 8', 'Arrêter']);
  assert.equal(ctx.leadText, 'Revue écrite.', 'without the gate block');
  assert.deepEqual(ctx.reports, ['.egm-office/runs/egm-review-1/results/01-style.md'], 'completed reports only, relative');
  assert.deepEqual(ctx.deliverables, ['critic_report.md']);
  const prompt = helperPrompt(ctx, 'Que choisir ?', 'French', 'C:\\egm');
  assert.match(prompt, /^You are Willy, the dunce of EGM Office/);
  assert.match(prompt, /never answer the Elephant/i);
  assert.match(prompt, /Write in French/);
  assert.match(prompt, /1\. Étape 8\n2\. Arrêter/);
  assert.ok(prompt.endsWith('Que choisir ?'));
});

test('with an open question, Willy reads the whole message shown in the box, long ones included', () => {
  const { project, runDir } = stoppedRun();
  const message = `Synthèse.\n\n${'- un constat détaillé des relecteurs.\n'.repeat(250)}\nComment voulez-vous traiter ces objections ?`;
  const events = readFileSync(join(runDir, 'events.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).slice(0, -1);
  events.push({ type: 'lead.turn.end', turn: 3, output: 'Autre texte.' });
  events.push({ type: 'question', question: 'Comment voulez-vous traiter ces objections ?', message });
  writeFileSync(join(runDir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const ctx = helperContext(runDir, project);
  assert.equal(ctx.leadText, message.trim(), 'the box\'s message, whole');
  assert.match(helperPrompt(ctx, 'Aide-moi', 'French', 'C:\\egm'), /^Synthèse\.$/m);
});

test('the help answers pragmatically: a recommendation first, the reply to send apart', () => {
  const { project, runDir } = stoppedRun();
  const ctx = helperContext(runDir, project);
  const prompt = helperPrompt(ctx, 'Que choisir ?', 'French', 'C:\\egm');
  assert.match(prompt, /1\. Your recommendation, in one sentence/);
  assert.match(prompt, /do not restate or paraphrase them/, 'help to choose, not the question again');
  assert.match(prompt, /do not understand the question, start with the explanation,\nbefore any recommendation/);
  assert.match(prompt, /Address the person formally/);
  assert.match(prompt, /Answer only what the Elephant\n {3}asked/);
  assert.match(prompt, /```answer/);
  assert.match(prompt, /never invent/);
  assert.match(prompt, /C:\/egm\/skills\/egm-review\/SKILL\.md/, 'what an option leads to is read in the workflow');
  assert.doesNotMatch(helperPrompt(ctx, 'Que choisir ?', 'French'), /SKILL\.md/, 'no EGM package known: no path');
  const resumed = helperResumePrompt(ctx, 'Et maintenant ?', '/egm');
  assert.match(resumed, /```answer/);
  assert.match(resumed, /\/egm\/skills\/egm-review\/SKILL\.md/);
  assert.match(helperFollowUp('Pourquoi ?'), /`answer` block/);
});

test('the help is read-only like a Goldfish, but keeps its session', () => {
  for (const engine of ['copilot', 'claude', 'codex'] as Engine[]) {
    const flags = helperFlagsFor(engine, ['/egm']).join(' ');
    assert.doesNotMatch(flags, /--no-session-persistence|--ephemeral/, engine);
  }
  assert.match(helperFlagsFor('copilot', ['/egm']).join(' '), /--deny-tool=write.*--add-dir \/egm/);
  assert.match(helperFlagsFor('claude').join(' '), /Edit Write/);
  assert.match(helperFlagsFor('codex').join(' '), /sandbox_mode="read-only"/);
});

for (const engine of ['copilot', 'claude', 'codex'] as Engine[]) {
  test(`${engine}: a conversation on one session, written down, then resumed at the next question`, async () => {
    const { project, runDir } = stoppedRun();
    const home = mkdtempSync(join(tmpdir(), 'egm-help-home-'));
    const base: HelperAsk = {
      engine, project, runDir, model: 'm1', language: 'French', message: 'Que choisir ?', timeoutMs: 20_000,
      bin: process.execPath, binArgs: [FAKES[engine]], copilotHome: home,
    };
    const first = await askHelper(base);
    assert.equal(first.error, undefined);
    assert.match(first.text!, /Aide \(m1\).*Que choisir \?/);
    assert.ok(first.conversation.sessionId, 'a session to continue');
    assert.match(first.conversation.file, /help[\\/]01\.md$/);
    const next = await askHelper({ ...base, message: 'Et la section 4 ?', model: 'm2', conversation: first.conversation });
    assert.equal(next.error, undefined, 'the follow-up resumes the same session');
    assert.equal(next.conversation.sessionId, first.conversation.sessionId);
    assert.match(next.text!, /Aide \(m2\).*Et la section 4 \?/);
    const resumed = await askHelper({ ...base, message: 'Encore ?', conversation: next.conversation, newQuestion: true });
    assert.equal(resumed.error, undefined);
    const file = readFileSync(first.conversation.file, 'utf8');
    for (const text of ['Que choisir ?', 'Et la section 4 ?', 'Encore ?', '## New question', first.conversation.sessionId]) assert.ok(file.includes(text), text);
    const other = await askHelper(base);
    assert.match(other.conversation.file, /help[\\/]02\.md$/, 'a new conversation, a new file');
    assert.notEqual(other.conversation.sessionId, first.conversation.sessionId);
  });
}

test('copilot: a lost session starts again with the context; stop and errors are told apart', async () => {
  const { project, runDir } = stoppedRun();
  const home = mkdtempSync(join(tmpdir(), 'egm-help-home-'));
  const base: HelperAsk = {
    project, runDir, model: 'm1', language: 'French', message: 'Que choisir ?', timeoutMs: 20_000,
    bin: process.execPath, binArgs: [FAKES.copilot], copilotHome: home,
  };
  process.env.EGM_FAKE_LOST = 'lost-session';
  try {
    const recovered = await askHelper({ ...base, conversation: { engine: 'copilot', sessionId: 'lost-session', file: join(runDir, 'help', '01.md') } });
    assert.equal(recovered.error, undefined);
    assert.match(recovered.text!, /sur « Étape 7 terminée\. Suite \? »/, 'the new session gets the context again');
    assert.notEqual(recovered.conversation.sessionId, 'lost-session');
  } finally {
    delete process.env.EGM_FAKE_LOST;
  }
  const failed = await askHelper({ ...base, message: 'FAIL' });
  assert.equal(failed.error, 'helper crashed');
  const controller = new AbortController();
  const pending = askHelper({ ...base, message: 'SLOW', signal: controller.signal });
  setTimeout(() => controller.abort(), 300);
  const stopped = await pending;
  assert.equal(stopped.stopped, true);
  assert.equal(stopped.text, undefined);
});

test('the latest conversation is read back from its file, and a lost session gets its exchanges', async () => {
  const { project, runDir } = stoppedRun();
  const home = mkdtempSync(join(tmpdir(), 'egm-help-home-'));
  const base: HelperAsk = {
    project, runDir, model: 'm1', language: 'French', message: 'Que choisir ?', timeoutMs: 20_000,
    bin: process.execPath, binArgs: [FAKES.copilot], copilotHome: home,
  };
  assert.equal(lastHelperConversation(runDir), undefined, 'no conversation yet');
  const first = await askHelper(base);
  const next = await askHelper({ ...base, message: 'Et la section 4 ?', conversation: first.conversation });
  const failed = await askHelper({ ...base, message: 'FAIL', conversation: next.conversation });
  assert.equal(failed.error, 'helper crashed');
  // As after VS Code was reloaded: only the files are left.
  const last = lastHelperConversation(runDir)!;
  assert.deepEqual(last.conversation, first.conversation);
  assert.deepEqual(last.entries.map((e) => [e.who, e.text.split('\n')[0]]), [
    ['you', 'Que choisir ?'], ['dunce', first.text!.trim()],
    ['you', 'Et la section 4 ?'], ['dunce', next.text!.trim()],
    ['you', 'FAIL'], ['bad', '_(no answer: helper crashed)_'],
  ]);
  process.env.EGM_FAKE_LOST = first.conversation.sessionId;
  try {
    const resumed = await askHelper({ ...base, message: 'Encore ?', conversation: last.conversation, newQuestion: true });
    assert.match(resumed.text!, /\(avec l’historique\) : Encore \?/, 'the new session knows the exchanges so far');
    assert.notEqual(resumed.conversation.sessionId, first.conversation.sessionId);
    assert.equal(lastHelperConversation(runDir)!.conversation.sessionId, resumed.conversation.sessionId, 'the new session is written down');
  } finally {
    delete process.env.EGM_FAKE_LOST;
  }
});

test('a conversation file of the first version (session on its header line) is read back too', () => {
  const { runDir } = stoppedRun();
  mkdirSync(join(runDir, 'help'));
  writeFileSync(join(runDir, 'help', '01.md'), '# Help from the dunce\n\negm-review · claude · session 6c1eb444-dcfa-4515-bd43-cb5431a90dd6\n\n## Question\n\nSuite ?\n\n### The person (m)\n\nQue faire ?\n\n### The dunce\n\n**Option 1.**\n');
  const last = lastHelperConversation(runDir)!;
  assert.deepEqual(last.conversation, { engine: 'claude', sessionId: '6c1eb444-dcfa-4515-bd43-cb5431a90dd6', file: join(runDir, 'help', '01.md') });
  assert.deepEqual(last.entries, [{ who: 'you', text: 'Que faire ?' }, { who: 'dunce', text: '**Option 1.**' }]);
});

test('forgetting a conversation deletes its Copilot CLI or Claude Code session, not the others', () => {
  const home = mkdtempSync(join(tmpdir(), 'egm-help-home-'));
  const claude = mkdtempSync(join(tmpdir(), 'egm-help-claude-'));
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  mkdirSync(join(home, 'session-state', id), { recursive: true });
  mkdirSync(join(claude, 'projects', 'd--wks-project', id), { recursive: true });
  mkdirSync(join(claude, 'session-env', id), { recursive: true });
  writeFileSync(join(claude, 'projects', 'd--wks-project', `${id}.jsonl`), '{}');
  writeFileSync(join(claude, 'projects', 'd--wks-project', `${other}.jsonl`), '{}');
  forgetHelper({ engine: 'claude', sessionId: id, file: '' }, home, claude);
  assert.ok(existsSync(join(home, 'session-state', id)), 'the Copilot session of the same id stays');
  assert.ok(!existsSync(join(claude, 'projects', 'd--wks-project', `${id}.jsonl`)));
  assert.ok(!existsSync(join(claude, 'projects', 'd--wks-project', id)));
  assert.ok(!existsSync(join(claude, 'session-env', id)));
  assert.ok(existsSync(join(claude, 'projects', 'd--wks-project', `${other}.jsonl`)), "the person's own sessions stay");
  forgetHelper({ engine: 'claude', sessionId: '../d--wks-project', file: '' }, home, claude);
  assert.ok(existsSync(join(claude, 'projects', 'd--wks-project')));
  forgetHelper({ engine: 'copilot', sessionId: id, file: '' }, home, claude);
  assert.ok(!existsSync(join(home, 'session-state', id)));
  forgetHelper({ engine: 'codex', sessionId: other, file: '' }, home, claude);
  assert.ok(existsSync(join(claude, 'projects', 'd--wks-project', `${other}.jsonl`)));
});

test('the dunce is told what its shell may do: none, or reads only with Codex; checks go to the Elephant', () => {
  const ctx = { workflow: 'egm-review', args: '', question: 'Q ?', leadText: '', reports: [], deliverables: [] };
  for (const engine of ['copilot', 'claude'] as const) {
    const prompt = helperPrompt(ctx, 'Que choisir ?', 'French', undefined, engine);
    assert.match(prompt, /You have no shell/);
    assert.match(prompt, /ask the Elephant/);
  }
  const codex = helperPrompt(ctx, 'Que choisir ?', 'French', undefined, 'codex');
  assert.match(codex, /Your shell only reads files/);
  assert.doesNotMatch(codex, /You have no shell/);
  assert.doesNotMatch(helperPrompt(ctx, 'Que choisir ?', 'French'), /never run a command that changes anything/);
});
