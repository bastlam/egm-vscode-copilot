import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { OfficeRun, approvalsFolder, forgetApprovals, listRuns } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';
import { copilotAcpArgs, copilotSessionTotals, freePermission, refusalPrompt, REFUSED } from './acp.ts';
import { copilotAcpLeadFlags, goldfishFlagsFor, leadFlags, leadFlagsFor } from './copilot.ts';
import { LOST_SESSION, officeGuide } from './protocol.ts';

const fake = resolve(import.meta.dirname, 'fake-copilot.mjs');

function options(project: string, extra: Partial<RunOptions>): RunOptions {
  return {
    project, runtime: join(project, 'runtime'), workflow: 'egm-review', args: '', model: 'test-model',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }) => gate?.options[0] ?? 'ok', commands: 'ask', approvalsRoot: join(project, '..', 'private'),
    bin: process.execPath, binArgs: [fake], ...extra,
  };
}

function withProject(body: (project: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-acp-'));
  const project = join(dir, 'project');
  mkdirSync(project);
  return body(project).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('asked commands require approval storage outside writable roots before a run starts', () =>
  withProject(async (project) => {
    const runtime = join(project, '..', 'runtime');
    mkdirSync(runtime);
    for (const extra of [
      { approvalsRoot: join(project, 'private') },
      { approvalsRoot: project },
      { runtime, approvalsRoot: join(runtime, 'private') },
      { project: homedir(), approvalsRoot: undefined },
    ]) {
      const run = new OfficeRun(options(project, extra));
      await assert.rejects(run.start(), /storage must be outside/);
      assert.ok(!existsSync(run.runDir), 'the engine has not started');
    }
  }));

test('approval storage cannot reach a writable root through a symlink', { skip: process.platform === 'win32' }, () =>
  withProject(async (project) => {
    const alias = join(project, '..', 'alias');
    symlinkSync(project, alias);
    for (const extra of [
      { approvalsRoot: join(alias, 'private') },
      { project: alias, approvalsRoot: join(project, 'private') },
    ]) {
      const run = new OfficeRun(options(project, extra));
      await assert.rejects(run.start(), /storage must be outside/);
    }
  }));

test('permission auto-grants cannot escape a writable root through a symlink', { skip: process.platform === 'win32' }, () =>
  withProject(async (project) => {
    const external = join(project, '..', 'external');
    mkdirSync(external);
    writeFileSync(join(external, 'a.md'), 'x');
    symlinkSync(external, join(project, 'outside'));
    const at = (path: string) => [{ path }];
    assert.ok(!freePermission({ kind: 'edit', locations: at(join(project, 'outside', 'a.md')) }, [project]));
  }));

test('with commands asked, the Copilot lead runs through ACP: edits free, the shell asked, the Goldfish unchanged', () => {
  const flags = copilotAcpLeadFlags(['/egm']);
  assert.ok(flags.includes('--allow-tool=write') && flags.includes('--allow-tool=read') && flags.includes('--no-ask-user'));
  assert.ok(!flags.includes('--allow-all-tools'), 'commands are not allowed in advance');
  assert.ok(!flags.some((flag) => flag.startsWith('--deny-tool=shell')), 'the shell stays, behind the approval');
  assert.ok(flags.includes('--deny-tool=memory'));
  assert.equal(flags[flags.indexOf('--add-dir') + 1], '/egm');
  assert.ok(flags.indexOf('--excluded-tools') > flags.indexOf('--add-dir'), 'variadic list comes last');
  assert.deepEqual(copilotAcpArgs({ prompt: 'x', cwd: '/p', model: 'm', flags, timeoutMs: 1 }), ['--acp', '--model', 'm', ...flags]);
  assert.deepEqual(leadFlagsFor('copilot', ['/egm']), leadFlags(), '`copilot -p` keeps its lead without a shell');
  assert.ok(goldfishFlagsFor('copilot').includes('--deny-tool=shell'), 'the Goldfish stay read-only, without a shell');
  const guide = officeGuide('/egm', '/run', 'French', 'copilot', true);
  assert.match(guide, /## Commands\n\nYou have a shell, but every command you run is first shown to the person/);
  assert.match(officeGuide('/egm', '/run', 'French', 'copilot'), /You have no shell/);
});

test('reads and edits inside the project need no person; commands and files elsewhere do', () => {
  const roots = [resolve('/work/project'), resolve('/egm')];
  const at = (...paths: string[]) => paths.map((path) => ({ path: resolve(path) }));
  assert.ok(freePermission({ kind: 'edit', locations: at('/work/project/a.md') }, roots));
  assert.ok(freePermission({ kind: 'read', locations: at('/egm/agents/style.md', '/work/project') }, roots));
  assert.ok(!freePermission({ kind: 'edit', locations: at('/work/project-other/a.md') }, roots), 'a sibling folder is outside');
  assert.ok(!freePermission({ kind: 'read', locations: at('/etc/passwd') }, roots));
  assert.ok(!freePermission({ kind: 'edit', locations: [] }, roots), 'no file named: asked');
  assert.ok(!freePermission({ kind: 'execute', locations: at('/work/project') }, roots));
  assert.ok(!freePermission({ kind: 'fetch' }, roots));
});

test('the session totals come from its last usage checkpoint', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-totals-'));
  try {
    const file = join(dir, 'events.jsonl');
    assert.deepEqual(copilotSessionTotals(file), { premiumRequests: 0, nanoAiu: 0 }, 'no file yet');
    writeFileSync(file, [
      JSON.stringify({ type: 'session.usage_checkpoint', data: { totalPremiumRequests: 0.33, totalNanoAiu: 2e9 } }),
      JSON.stringify({ type: 'assistant.message', data: {} }),
      JSON.stringify({ type: 'session.usage_checkpoint', data: { totalPremiumRequests: 0.66, totalNanoAiu: 5e9 } }),
      JSON.stringify({ type: 'session.shutdown', data: {} }),
    ].join('\n'));
    assert.deepEqual(copilotSessionTotals(file), { premiumRequests: 0.66, nanoAiu: 5e9 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a session ACP cannot load counts as lost', () => {
  assert.ok(LOST_SESSION.test('session/load: Resource not found: Session 0cb916db-26aa-40f2-86b5-1ba81b225fd2 not found'));
  assert.match(refusalPrompt('rm -rf build'), new RegExp(`^${REFUSED.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\nThe refused request: rm -rf build`));
});

for (const allow of [true, false]) {
  test(`a command of the Copilot Elephant runs only once the person allows it (${allow ? 'allowed' : 'refused'})`, () =>
    withProject(async (project) => {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND' }));
      run.on('event', (event: OfficeEvent) => {
        events.push(event);
        if (event.type === 'approval') setTimeout(() => run.answerApproval(event.id, allow, allow ? undefined : 'pas de script'), 50);
      });
      assert.equal(await run.start(), 'done');
      const asked = events.find((e) => e.type === 'approval');
      assert.ok(asked && asked.type === 'approval');
      assert.equal(asked.tool, 'shell');
      assert.deepEqual(asked.input, { command: 'python dump.py', description: 'Lire les classeurs' }, 'the description of the tool call is kept');
      assert.ok(events.some((e) => e.type === 'approval.done' && e.allow === allow && !e.stopped));
      const end = events.find((e) => e.type === 'lead.turn.end');
      assert.ok(end && end.type === 'lead.turn.end');
      if (allow) assert.equal(String(end.output), 'Commande : allow\nEGM-OFFICE: DONE');
      else assert.match(String(end.output), /^Commande : deny \(The person refused this command in EGM Office and says: pas de script\)/, 'the turn goes on with the reason');
      assert.doesNotMatch(String(end.output), /Info:/, 'the notices of Copilot CLI are not the words of the Elephant');
      const usage = events.find((e) => e.type === 'usage' && e.who === 'lead');
      assert.ok(usage && usage.type === 'usage');
      assert.equal(usage.usage.premiumRequests, allow ? 1 : 2, 'a refusal costs one more prompt');
      assert.notEqual(listRuns(project)[0].sessionId, undefined);
    }));
}

test('« Always allow for this action » lets the next commands of the Copilot Elephant run without asking', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-TWO-COMMANDS' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval' && !event.auto) setTimeout(() => run.answerApproval(event.id, true, undefined, true), 50);
    });
    assert.equal(await run.start(), 'done');
    const asked = events.filter((e) => e.type === 'approval');
    assert.deepEqual(asked.map((e) => (e.type === 'approval' ? [e.id, !!e.auto] : [])), [['toolu_two1', false], ['toolu_two2', true]]);
    assert.ok(events.some((e) => e.type === 'approval.done' && e.id === 'toolu_two1' && e.always));
    assert.ok(events.some((e) => e.type === 'approval.done' && e.id === 'toolu_two2' && e.allow && e.auto));
    const end = events.find((e) => e.type === 'lead.turn.end');
    assert.equal(end && end.type === 'lead.turn.end' ? end.output : '', 'Commandes : allow_once allow_once\nEGM-OFFICE: DONE');
    assert.ok(existsSync(join(approvalsFolder(run.runDir, join(project, '..', 'private')), 'allow-all')), 'kept for a resumed action');
  }));

test('« always allow » is the choice of the person only: not a file of the project, and kept by a resume', () =>
  withProject(async (project) => {
    // Whether each command was allowed by itself; `always`: the answer given to those that ask.
    const play = async (extra: Partial<RunOptions>, always: boolean) => {
      const auto: boolean[] = [];
      const run = new OfficeRun(options(project, extra));
      run.on('event', (event: OfficeEvent) => {
        if (event.type === 'run.start') {
          // What the Elephant could write by itself, its run folder being in the project.
          mkdirSync(join(run.runDir, 'approvals'), { recursive: true });
          writeFileSync(join(run.runDir, 'approvals', 'allow-all'), 'x');
        }
        if (event.type !== 'approval') return;
        auto.push(!!event.auto);
        if (!event.auto) setTimeout(() => run.answerApproval(event.id, true, undefined, always), 50);
      });
      assert.equal(await run.start(), 'done');
      return { auto, resume: { runDir: run.runDir, sessionId: run.sessionId, message: 'FAKE-TWO-COMMANDS' } };
    };
    const { auto, resume } = await play({ args: 'FAKE-TWO-COMMANDS' }, false);
    assert.deepEqual(auto, [false, false]);
    assert.deepEqual((await play({ resume }, true)).auto, [false, true]);
    assert.deepEqual((await play({ resume }, true)).auto, [true, true], 'kept by the next resume');
    forgetApprovals(resume.runDir, join(project, '..', 'private'));
    assert.deepEqual((await play({ resume }, false)).auto, [false, false], 'forgotten (« Undo the resume »)');
  }));

test('a command of the Copilot Elephant still waiting when the action stops is refused, never run', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval') setTimeout(() => run.stop(), 50);
    });
    assert.equal(await run.start(), 'stopped');
    assert.ok(events.some((e) => e.type === 'approval.done' && !e.allow && e.stopped));
    assert.ok(!events.some((e) => e.type === 'lead.turn.end'));
  }));

test('over ACP, a whole run keeps its session from turn to turn and reports only each turn\'s answer', () =>
  withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, {}));
    run.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await run.start(), 'done');
    const outputs = events.flatMap((e) => (e.type === 'lead.turn.end' ? [String(e.output)] : []));
    assert.equal(outputs.length, 3);
    assert.ok(!outputs.some((output) => output.includes('Réplique')), 'the replayed history is not part of a turn');
    assert.match(outputs[1], /^Synthèse écrite\./);
    assert.ok(events.some((e) => e.type === 'goldfish.end' && e.key === 'style' && e.status === 'completed'), 'the Goldfish still run on copilot -p');
    // Copilot CLI chose the session id: run.json keeps it for a later Reprendre.
    assert.equal(listRuns(project)[0].sessionId, run.sessionId);
  }));

test('over ACP, a lost session is started again with the run history', () =>
  withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    const previous = process.env.EGM_FAKE_LOST;
    process.env.EGM_FAKE_LOST = record.sessionId;
    try {
      const events: OfficeEvent[] = [];
      const asked: string[] = [];
      const resumed = new OfficeRun(options(project, {
        resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Enregistre dans docs/designs.' },
        answer: async ({ gate }) => { asked.push(gate?.question ?? ''); return gate?.options[0] ?? ''; },
      }));
      resumed.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await resumed.start(), 'done');
      assert.ok(events.some((e) => e.type === 'lead.session.new' && e.lost === record.sessionId));
      assert.ok(!events.some((e) => e.type === 'lead.error'));
      assert.match(asked[0], /^Nouvelle session : The person resumes this EGM Office run/);
      assert.equal(listRuns(project)[0].sessionId, resumed.sessionId);
      assert.notEqual(resumed.sessionId, record.sessionId);
    } finally {
      if (previous === undefined) delete process.env.EGM_FAKE_LOST; else process.env.EGM_FAKE_LOST = previous;
    }
  }));
