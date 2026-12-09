// The Codex CLI engine: same runs, reviewers and resume as the other engines, with `codex exec`,
// the prompt on stdin, JSON events on stdout and a session id chosen by Codex.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { OfficeRun, listRuns } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';
import { runChatWave } from './chat.ts';
import { codexArgs, codexOutput, codexEnv, codexLeadFlags, codexGoldfishFlags, engineArgs, leadFlagsFor, goldfishFlagsFor } from './copilot.ts';
import { officeGuide, goldfishPrompt, LOST_SESSION, storePowerShell } from './protocol.ts';

const fake = resolve(import.meta.dirname, 'fake-codex.mjs');

function options(project: string, extra: Partial<RunOptions>): RunOptions {
  return {
    project, runtime: join(project, 'runtime'), engine: 'codex', workflow: 'egm-review', args: '', model: 'gpt-oss',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }) => gate?.options[0] ?? 'ok',
    bin: process.execPath, binArgs: [fake], ...extra,
  };
}

function withProject(body: (project: string) => Promise<void>): Promise<void> {
  const project = mkdtempSync(join(tmpdir(), 'egm-office-codex-'));
  return body(project).finally(() => rmSync(project, { recursive: true, force: true }));
}

test('Codex arguments: exec (resume <id>), JSON events, auto leaves the model to Codex, prompt on stdin', () => {
  const base = { engine: 'codex' as const, prompt: 'p', cwd: '.', model: 'auto', flags: ['--ephemeral'], timeoutMs: 1 };
  assert.deepEqual(codexArgs({ ...base, sessionId: 'ignored' }), ['exec', '--json', '--skip-git-repo-check', '--ephemeral', '-']);
  assert.deepEqual(codexArgs({ ...base, model: 'gpt-5.5', resume: 'abc' }),
    ['exec', 'resume', '--json', '--skip-git-repo-check', '-m', 'gpt-5.5', '--ephemeral', 'abc', '-']);
  assert.ok(!codexArgs(base).includes('p'), 'the prompt never goes on the command line');
  assert.deepEqual(engineArgs(base), codexArgs(base));
});

test('Codex lead writes in the workspace sandbox, Goldfish read-only and ephemeral; no subagent, plugin or approval', () => {
  const lead = codexLeadFlags();
  const goldfish = codexGoldfishFlags();
  assert.ok(lead.includes('sandbox_mode="workspace-write"'));
  assert.ok(goldfish.includes('sandbox_mode="read-only"') && goldfish.includes('--ephemeral'));
  for (const flags of [lead, goldfish]) {
    assert.ok(flags.includes('approval_policy="never"'));
    const disabled = flags.filter((_, i) => flags[i - 1] === '--disable');
    for (const feature of ['multi_agent', 'multi_agent_v2', 'plugins', 'hooks']) assert.ok(disabled.includes(feature), feature);
  }
  assert.deepEqual(leadFlagsFor('codex', ['/egm']), lead);
  assert.deepEqual(goldfishFlagsFor('codex', ['/egm']), goldfish);
});

test('Codex events give the session, the last agent message and the errors', () => {
  const events = [
    { type: 'thread.started', thread_id: 't-1' },
    { type: 'item.completed', item: { type: 'agent_message', text: 'first' } },
    { type: 'item.completed', item: { type: 'command_execution', command: 'cat x' } },
    { type: 'error', message: 'Reconnecting... 1/5 (stream disconnected)' },
    { type: 'item.completed', item: { type: 'agent_message', text: 'last' } },
    { type: 'turn.completed' },
  ].map((e) => JSON.stringify(e)).join('\n');
  assert.deepEqual(codexOutput(events), { sessionId: 't-1', text: 'last', errors: [], failed: false, usage: undefined });
  const failed = codexOutput(`${JSON.stringify({ type: 'turn.failed', error: { message: 'boom' } })}\nnot json`);
  assert.equal(failed.failed, true);
  assert.deepEqual(failed.errors, ['boom', 'not json']);
});

test('only the Codex lead gets the Codex note; a lost Codex session is recognised', () => {
  const copilot = officeGuide('/egm', '/run', 'French');
  const codex = officeGuide('/egm', '/run', 'French', 'codex');
  assert.ok(codex.startsWith('# Codex note'));
  assert.ok(codex.endsWith(copilot));
  assert.match(codex, /only to read/);
  // EGM v0.2.0: the skills run docs/codex.md's preflight, which stops without a native subagent tool.
  assert.match(codex, /meets the Codex integration preflight/);
  assert.doesNotMatch(copilot, /preflight/);
  assert.ok(LOST_SESSION.test('thread/resume failed: no rollout found for thread id 6f1b (code -32600)'));
});

test('a Codex run keeps the session Codex chose, dispatches, retries a failing Goldfish and ends on DONE', () =>
  withProject(async (project) => {
    const log = join(project, 'argv.jsonl');
    process.env.EGM_FAKE_CODEX_LOG = log;
    try {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, {}));
      run.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await run.start(), 'done');
      assert.equal(events.filter((e) => e.type === 'goldfish.end' && e.key === 'zoom_out').length, 2, 'failed reviewer retried once');
      assert.match(readFileSync(join(run.runDir, 'results', '01-style.md'), 'utf8'), /constat du relecteur \(gpt-oss\)/);
      const first = events.find((e) => e.type === 'lead.turn.end');
      assert.ok(first && first.type === 'lead.turn.end' && first.output === 'Relecteurs lancés.\nEGM-OFFICE: WAIT', 'only the last message');
      const [record] = listRuns(project);
      assert.equal(record.engine, 'codex');
      assert.match(record.sessionId, /^codex-/, 'run.json names the session Codex started');
      const argvs = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as string[]);
      const resumes = argvs.filter((argv) => argv[1] === 'resume').map((argv) => argv.at(-2));
      assert.ok(resumes.length >= 2 && resumes.every((id) => id === record.sessionId), 'every later turn resumes that session');
    } finally {
      delete process.env.EGM_FAKE_CODEX_LOG;
    }
  }));

test('an unknown Codex model fails the run on the first lead turn with Codex\'s message', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { model: 'missing-model' }));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'failed');
    const error = events.find((e) => e.type === 'lead.error');
    assert.ok(error && error.type === 'lead.error' && error.detail.includes('does not exist'));
  }));

test('a Codex run resumes on its session, and in a new one when Codex lost it', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    const resumed = new OfficeRun(options(project, {
      engine: record.engine, resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Corrigé.' },
    }));
    const events: OfficeEvent[] = [];
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    assert.ok(!events.some((e) => e.type === 'goldfish.start'));

    process.env.EGM_FAKE_LOST = record.sessionId;
    try {
      const again = new OfficeRun(options(project, {
        engine: 'codex', resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Encore.' },
      }));
      const later: OfficeEvent[] = [];
      again.on('event', (event: OfficeEvent) => later.push(event));
      assert.equal(await again.start(), 'done');
      const fresh = later.find((e) => e.type === 'lead.session.new');
      assert.ok(fresh && fresh.type === 'lead.session.new' && fresh.lost === record.sessionId);
      const now = listRuns(project).find((r) => r.runId === record.runId)!;
      assert.match(now.sessionId, /^codex-/);
      assert.notEqual(now.sessionId, record.sessionId);
    } finally {
      delete process.env.EGM_FAKE_LOST;
    }
  }));

test('the chat tool runs Codex Goldfish reviewers read-only and says so', () =>
  withProject(async (project) => {
    const result = await runChatWave({
      project, reviewers: [{ key: 'style', task: 'Relire.' }], model: 'auto', language: 'French', maxParallel: 2,
      timeoutMs: 20_000, engine: 'codex', bin: process.execPath, binArgs: [fake], signal: new AbortController().signal, emit: () => {},
    });
    assert.match(result.text, /fresh, read-only Codex CLI process/);
    assert.match(result.text, /constat du relecteur \(default\)/);
  }));

test('on Windows, Codex runs without the Store PowerShell alias, in the unelevated sandbox', () => {
  const env = { Path: 'C:/Windows;C:/Users/a/AppData/Local/Microsoft/WindowsApps;D:/tools', OTHER: '1' };
  assert.deepEqual(codexEnv(env, 'win32'), { Path: 'C:/Windows;D:/tools', OTHER: '1' });
  assert.equal(codexEnv(env, 'linux'), env);
  assert.equal(codexLeadFlags().includes('windows.sandbox="unelevated"'), process.platform === 'win32');
});

test('a Codex Goldfish may run read commands in the project folder, the others none', () => {
  const codex = goldfishPrompt('Relire.', 'French', '/projet');
  assert.match(codex, /only for\nread commands/);
  assert.match(codex, /project folder \/projet: never pass a working directory/);
  assert.match(goldfishPrompt('Relire.', 'French'), /never run commands/);
  assert.match(officeGuide('/egm', '/projet/.egm-office/runs/r1', 'French', 'codex'), /project folder [\/]?.*projet: never pass/);
});

test('on Windows, the Codex notes say how to read files without breaking accents', () => {
  const guide = officeGuide('/egm', '/projet/.egm-office/runs/r1', 'French', 'codex');
  const goldfish = goldfishPrompt('Relire.', 'French', '/projet');
  for (const text of [guide, goldfish]) {
    assert.equal(text.includes('cmd /c type'), process.platform === 'win32');
    assert.equal(text.includes('never with Get-Content or cat'), process.platform === 'win32');
    assert.equal(text.includes('shell parameter set to cmd.exe'), storePowerShell(), 'only where the Store PowerShell would be used');
  }
  assert.equal(storePowerShell({ LOCALAPPDATA: join(tmpdir(), 'egm-office-no-localappdata') }, 'win32'), false);
  assert.equal(storePowerShell({ LOCALAPPDATA: process.env.LOCALAPPDATA }, 'linux'), false);
});
