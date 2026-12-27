// The Claude Code engine: same runs, reviewers and resume as Copilot CLI, with Claude Code's argv.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { OfficeRun, approvalsFolder, listRuns } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';
import {
  claudeArgs, claudeLeadFlags, claudeGoldfishFlags, copilotArgs, engineArgs, leadFlags, goldfishFlags,
  leadFlagsFor, goldfishFlagsFor, effortArgs, effortOf, codexArgs,
} from './copilot.ts';
import { officeGuide } from './protocol.ts';
import { copilotAcpArgs } from './acp.ts';

const fake = resolve(import.meta.dirname, 'fake-claude.mjs');

function options(project: string, extra: Partial<RunOptions>): RunOptions {
  return {
    project, runtime: join(project, 'runtime'), engine: 'claude', workflow: 'egm-review', args: '', model: 'sonnet',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }) => gate?.options[0] ?? 'ok', approvalsRoot: join(project, '..', 'private'),
    bin: process.execPath, binArgs: [fake], ...extra,
  };
}

function withProject(body: (project: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-claude-'));
  const project = join(dir, 'project');
  mkdirSync(project);
  return body(project).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('Claude arguments: prompt first, auto leaves the model to Claude Code, session then resume, flags last', () => {
  const base = { engine: 'claude' as const, prompt: 'p', cwd: '.', model: 'auto', flags: ['--disallowedTools', 'Bash'], timeoutMs: 1 };
  assert.deepEqual(claudeArgs({ ...base, sessionId: 'abc' }), ['-p', 'p', '--output-format', 'stream-json', '--verbose', '--session-id', 'abc', '--disallowedTools', 'Bash']);
  assert.deepEqual(claudeArgs({ ...base, model: 'opus', resume: 'abc' }), ['-p', 'p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--resume', 'abc', '--disallowedTools', 'Bash']);
  assert.deepEqual(engineArgs(base), claudeArgs(base));
  assert.deepEqual(engineArgs({ ...base, engine: undefined }), copilotArgs(base), 'Copilot stays the default engine');
});

test('Claude lead has no shell or subagent; Claude Goldfish cannot write either; Copilot flags are unchanged', () => {
  const lead = claudeLeadFlags(['/egm']);
  const goldfish = claudeGoldfishFlags(['/egm']);
  for (const flags of [lead, goldfish]) {
    assert.equal(flags[flags.indexOf('--permission-mode') + 1], 'bypassPermissions');
    assert.deepEqual(flags.slice(flags.indexOf('--add-dir') + 1, flags.indexOf('--add-dir') + 2), ['/egm']);
    const denied = flags.slice(flags.indexOf('--disallowedTools') + 1);
    for (const tool of ['Bash', 'PowerShell', 'Task', 'Agent']) assert.ok(denied.includes(tool), tool);
    assert.ok(flags.indexOf('--disallowedTools') > flags.indexOf('--add-dir'), 'variadic deny list comes last');
  }
  const deniedToGoldfish = goldfish.slice(goldfish.indexOf('--disallowedTools') + 1);
  for (const tool of ['Edit', 'Write', 'NotebookEdit']) assert.ok(deniedToGoldfish.includes(tool), tool);
  assert.ok(!lead.includes('Write') && !lead.includes('Edit'), 'the lead writes the deliverables');
  assert.ok(goldfish.includes('--no-session-persistence'));
  assert.ok(!claudeLeadFlags().includes('--add-dir'));
  assert.deepEqual(leadFlagsFor(undefined, ['/egm']), leadFlags());
  // The Copilot Goldfish runs in its own Copilot home: the EGM package (in ~/.copilot for a user install) is added.
  assert.deepEqual(goldfishFlagsFor('copilot', ['/egm']), [...goldfishFlags(), '--add-dir', '/egm']);
});

test('only the Claude lead gets the Claude Code note; the Copilot guide is unchanged', () => {
  const copilot = officeGuide('/egm', '/run', 'French');
  assert.equal(officeGuide('/egm', '/run', 'French', 'copilot'), copilot);
  const claude = officeGuide('/egm', '/run', 'French', 'claude');
  assert.ok(claude.startsWith('# Claude Code note'));
  assert.ok(claude.endsWith(copilot));
  assert.ok(!copilot.includes('Claude Code'));
});

test('a Claude run dispatches, retries a failing Goldfish, ends on DONE and records its engine', () =>
  withProject(async (project) => {
    const log = join(project, 'argv.jsonl');
    process.env.EGM_FAKE_CLAUDE_LOG = log;
    try {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, {}));
      run.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await run.start(), 'done');
      const ends = events.filter((e) => e.type === 'goldfish.end');
      assert.equal(ends.filter((e) => e.key === 'zoom_out').length, 2, 'failed reviewer retried once');
      assert.match(readFileSync(join(run.runDir, 'results', '01-style.md'), 'utf8'), /constat du relecteur \(sonnet\)/);
      const [record] = listRuns(project);
      assert.equal(record.engine, 'claude');
      const argvs = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as string[]);
      assert.ok(argvs.every((argv) => argv.includes(join(project, 'runtime'))), 'every process may read the EGM package');
      const usage = events.find((e) => e.type === 'usage' && e.who === 'lead');
      assert.ok(usage && usage.type === 'usage');
      assert.deepEqual(usage.usage, { inputTokens: 1150, outputTokens: 40, cachedTokens: 1000, costUsd: 0.25 });
      assert.deepEqual(usage.limit, { status: 'allowed_warning', kind: 'five_hour', utilization: 0.82, resetsAt: 1796400000000 });
      // The model Claude Code resolved, once for the Elephant and once for the Goldfish.
      const models = events.filter((e) => e.type === 'model');
      assert.deepEqual(models, [
        { type: 'model', who: 'lead', requested: 'sonnet', model: 'claude-sonnet-9-9' },
        { type: 'model', who: 'goldfish', requested: 'sonnet', model: 'claude-sonnet-9-9' },
      ]);
    } finally {
      delete process.env.EGM_FAKE_CLAUDE_LOG;
    }
  }));

test('a Claude run with model auto passes no --model', () =>
  withProject(async (project) => {
    const run = new OfficeRun(options(project, { model: 'auto' }));
    assert.equal(await run.start(), 'done');
    assert.match(readFileSync(join(run.runDir, 'results', '01-style.md'), 'utf8'), /constat du relecteur \(default\)/);
  }));

test('an unknown Claude model fails the run on the first lead turn with Claude Code\'s message', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { model: 'missing-model' }));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'failed');
    const error = events.find((e) => e.type === 'lead.error');
    assert.ok(error && error.type === 'lead.error' && error.detail.includes('may not exist'));
  }));

test('a Claude run resumes on the same Claude session without re-running its reviewers', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    const events: OfficeEvent[] = [];
    const resumed = new OfficeRun(options(project, {
      engine: record.engine, resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Corrigé.' },
    }));
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    assert.ok(!events.some((e) => e.type === 'goldfish.start'));
    assert.equal(listRuns(project)[0].engine, 'claude');
  }));

test('a new action can go on in the Elephant session of an earlier one, in its own run folder', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [earlier] = listRuns(project);
    const events: OfficeEvent[] = [];
    const next = new OfficeRun(options(project, {
      workflow: 'egm-resolve', args: 'Report: r.md — Document: d.md', continueSession: { sessionId: earlier.sessionId, runId: earlier.runId },
    }));
    next.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await next.start(), 'done');
    assert.notEqual(next.runDir, earlier.runDir);
    assert.ok(events.some((e) => e.type === 'lead.turn.start'));
    const record = listRuns(project).find((r) => r.runDir === next.runDir);
    assert.equal(record?.workflow, 'egm-resolve');
    assert.equal(record?.sessionId, earlier.sessionId, 'a later Reprendre resumes that same session');
  }));

test('a run recorded before engines existed is listed as a Copilot run', () =>
  withProject(async (project) => {
    const run = new OfficeRun(options(project, { engine: undefined, bin: process.execPath, binArgs: [resolve(import.meta.dirname, 'fake-copilot.mjs')] }));
    assert.equal(await run.start(), 'done');
    const file = join(run.runDir, 'run.json');
    const record = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(record.engine, 'copilot');
    delete record.engine;
    (await import('node:fs')).writeFileSync(file, JSON.stringify(record));
    assert.equal(listRuns(project)[0].engine, 'copilot');
  }));

test('with commands asked, the Claude lead keeps its shell and sends each permission prompt to the approval server', () => {
  const flags = claudeLeadFlags(['/egm'], '/run/approval-mcp.json');
  assert.equal(flags[flags.indexOf('--permission-mode') + 1], 'acceptEdits', 'file edits need no approval');
  assert.equal(flags[flags.indexOf('--mcp-config') + 1], '/run/approval-mcp.json');
  assert.equal(flags[flags.indexOf('--permission-prompt-tool') + 1], 'mcp__egm_office__approve');
  const denied = flags.slice(flags.indexOf('--disallowedTools') + 1);
  assert.ok(!denied.includes('Bash') && !denied.includes('PowerShell'), 'the shell stays, behind the approval');
  for (const tool of ['Task', 'Agent', 'Skill', 'AskUserQuestion']) assert.ok(denied.includes(tool), tool);
  assert.ok(flags.indexOf('--disallowedTools') > flags.indexOf('--add-dir'), 'variadic deny list comes last');
  assert.deepEqual(leadFlagsFor('claude', ['/egm'], '/run/approval-mcp.json'), flags);
  assert.deepEqual(leadFlagsFor('copilot', ['/egm'], '/run/approval-mcp.json'), leadFlags(), 'copilot -p cannot ask: unchanged (the ACP lead has its own flags)');
  const guide = officeGuide('/egm', '/run', 'French', 'claude', true);
  assert.match(guide, /## Commands\n\nYou have a shell, but every command you run is first shown to the person/);
  assert.doesNotMatch(guide, /you have no shell/);
  assert.match(officeGuide('/egm', '/run', 'French', 'claude'), /you have no shell/, 'no shell without the setting');
});

for (const allow of [true, false]) {
  test(`a command of the Elephant runs only once the person allows it (${allow ? 'allowed' : 'refused'})`, () =>
    withProject(async (project) => {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND', commands: 'ask' }));
      run.on('event', (event: OfficeEvent) => {
        events.push(event);
        if (event.type === 'approval') setTimeout(() => run.answerApproval(event.id, allow, allow ? undefined : 'pas de script'), 50);
      });
      assert.equal(await run.start(), 'done');
      const asked = events.find((e) => e.type === 'approval');
      assert.ok(asked && asked.type === 'approval');
      assert.equal(asked.tool, 'Bash');
      assert.deepEqual(asked.input, { command: 'python dump.py', description: 'Lire les classeurs' });
      assert.ok(events.some((e) => e.type === 'approval.done' && e.allow === allow && !e.stopped));
      const end = events.find((e) => e.type === 'lead.turn.end');
      assert.ok(end && end.type === 'lead.turn.end');
      if (allow) assert.match(String(end.output), /^Commande : allow/);
      else assert.match(String(end.output), /^Commande : deny \(The person refused this command in EGM Office and says: pas de script/);
      const config = JSON.parse(readFileSync(join(approvalsFolder(run.runDir, join(project, '..', 'private')), 'approval-mcp.json'), 'utf8')).mcpServers.egm_office;
      assert.equal(config.env.EGM_OFFICE_APPROVALS, approvalsFolder(run.runDir, join(project, '..', 'private')));
    }));
}

test('a command still waiting when the action stops is refused, never run', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND', commands: 'ask' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval') setTimeout(() => run.stop(), 50);
    });
    assert.equal(await run.start(), 'stopped');
    assert.ok(events.some((e) => e.type === 'approval.done' && !e.allow && e.stopped));
    const id = (events.find((e) => e.type === 'approval') as { id: string }).id;
    assert.deepEqual(JSON.parse(readFileSync(join(approvalsFolder(run.runDir, join(project, '..', 'private')), `${id}.answer.json`), 'utf8')), { allow: false });
  }));

test('« always allow » runs the later commands of the action without asking, and a resumed action keeps it', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND FAKE-COMMANDS-2', commands: 'ask' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval' && !event.auto) setTimeout(() => run.answerApproval(event.id, true, undefined, true), 50);
    });
    assert.equal(await run.start(), 'done');
    const asked = events.filter((e) => e.type === 'approval');
    assert.deepEqual(asked.map((e) => e.type === 'approval' && Boolean(e.auto)), [false, true], 'the second command is not asked');
    const done = events.filter((e) => e.type === 'approval.done');
    assert.deepEqual(done.map((e) => e.type === 'approval.done' && [e.allow, Boolean(e.always), Boolean(e.auto)]), [[true, true, false], [true, false, true]]);
    const end = events.find((e) => e.type === 'lead.turn.end');
    assert.match(String(end && end.type === 'lead.turn.end' ? end.output : ''), /^Commande : allow \/ allow/);
    assert.ok(existsSync(join(approvalsFolder(run.runDir, join(project, '..', 'private')), 'allow-all')), 'kept for a resume');
  }));

test('the reasoning effort reaches each CLI in its own form, auto and unknown levels pass none', () => {
  const base = { prompt: 'p', cwd: '.', model: 'm', flags: [], timeoutMs: 1 };
  assert.deepEqual(effortArgs({ engine: 'claude', effort: 'high' }), ['--effort', 'high']);
  assert.deepEqual(effortArgs({ engine: 'copilot', effort: 'medium' }), ['--reasoning-effort', 'medium']);
  assert.deepEqual(effortArgs({ engine: undefined, effort: 'max' }), ['--reasoning-effort', 'max']);
  assert.deepEqual(effortArgs({ engine: 'codex', effort: 'xhigh' }), ['-c', 'model_reasoning_effort="xhigh"']);
  for (const effort of [undefined, '', 'auto', 'huge']) assert.deepEqual(effortArgs({ engine: 'claude', effort }), []);
  assert.deepEqual(effortArgs({ engine: 'codex', effort: 'max' }), [], 'Codex knows no max');
  assert.equal(effortOf({ engine: 'claude', effort: ' High ' }), 'high');
  // Copilot's auto model refuses any effort: none is passed, even one an older action kept.
  assert.deepEqual(effortArgs({ engine: 'copilot', effort: 'high', model: 'auto' }), []);
  assert.deepEqual(effortArgs({ engine: undefined, effort: 'high', model: ' Auto ' }), []);
  assert.deepEqual(effortArgs({ engine: 'copilot', effort: 'high', model: 'gpt-5' }), ['--reasoning-effort', 'high']);
  assert.deepEqual(effortArgs({ engine: 'claude', effort: 'high', model: 'auto' }), ['--effort', 'high'], 'only Copilot refuses');
  assert.ok(claudeArgs({ ...base, engine: 'claude', effort: 'low' }).join(' ').includes('--effort low'));
  assert.ok(copilotArgs({ ...base, engine: 'copilot', effort: 'low' }).join(' ').includes('--reasoning-effort low'));
  assert.ok(codexArgs({ ...base, engine: 'codex', effort: 'low' }).includes('model_reasoning_effort="low"'));
  assert.ok(copilotAcpArgs({ ...base, engine: 'copilot', effort: 'high' }).join(' ').includes('--reasoning-effort high'));
  assert.ok(!claudeArgs({ ...base, engine: 'claude' }).includes('--effort'));
});
