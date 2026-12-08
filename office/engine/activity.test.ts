import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { claudeActivity, codexActivity, copilotActivity, followFile, lineReader, toolSummary, ACTIVITY_MAX } from './activity.ts';
import type { Activity } from './activity.ts';
import { runCopilot } from './copilot.ts';

test('Claude Code events: thoughts, messages, tools and their results', () => {
  assert.deepEqual(claudeActivity({
    type: 'assistant', message: { content: [
      { type: 'thinking', thinking: ' I should read the brief first. ' },
      { type: 'text', text: 'Reading the brief.' },
      { type: 'tool_use', name: 'Read', input: { file_path: 'docs/brief.md' } },
      { type: 'tool_use', name: 'Grep', input: { pattern: 'export', path: 'src' } },
    ] },
  }), [
    { kind: 'thought', text: 'I should read the brief first.' },
    { kind: 'text', text: 'Reading the brief.' },
    { kind: 'tool', tool: 'Read', text: 'docs/brief.md' },
    { kind: 'tool', tool: 'Grep', text: 'export  (src)' },
  ]);
  assert.deepEqual(claudeActivity({
    type: 'user', message: { content: [
      { type: 'tool_result', content: [{ type: 'text', text: '# Brief' }] },
      { type: 'tool_result', content: 'File does not exist.', is_error: true },
    ] },
  }), [{ kind: 'output', text: '# Brief' }, { kind: 'output', text: 'File does not exist.', error: true }]);
  // Init, limits, results and empty thinking (a redacted one) show nothing.
  assert.deepEqual(claudeActivity({ type: 'system', subtype: 'init' }), []);
  assert.deepEqual(claudeActivity({ type: 'result', result: 'done' }), []);
  assert.deepEqual(claudeActivity({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: '' }] } }), []);
});

test('Codex events: reasoning, commands and their output, file changes, messages', () => {
  assert.deepEqual(codexActivity({ type: 'item.completed', item: { type: 'reasoning', text: 'Look at the tests.' } }), [{ kind: 'thought', text: 'Look at the tests.' }]);
  assert.deepEqual(codexActivity({ type: 'item.started', item: { type: 'command_execution', command: 'rg -n export src' } }), [{ kind: 'tool', tool: 'shell', text: 'rg -n export src' }]);
  assert.deepEqual(codexActivity({ type: 'item.completed', item: { type: 'command_execution', aggregated_output: 'no match\n', exit_code: 1 } }), [{ kind: 'output', text: 'no match', error: true }]);
  assert.deepEqual(codexActivity({ type: 'item.completed', item: { type: 'file_change', changes: [{ kind: 'update', path: 'docs/brief.md' }] } }), [{ kind: 'tool', tool: 'edit', text: 'update docs/brief.md' }]);
  assert.deepEqual(codexActivity({ type: 'item.completed', item: { type: 'agent_message', text: 'Done.' } }), [{ kind: 'text', text: 'Done.' }]);
  // A reasoning item only counts once it is complete; other events show nothing.
  assert.deepEqual(codexActivity({ type: 'item.started', item: { type: 'reasoning', text: '' } }), []);
  assert.deepEqual(codexActivity({ type: 'turn.completed', usage: {} }), []);
});

test('Copilot CLI session events: reasoning text, messages, tool calls and results', () => {
  assert.deepEqual(copilotActivity({ type: 'assistant.message', data: { reasoningText: 'Check the plan.', content: 'I read the plan.', toolRequests: [{ name: 'view' }] } }), [
    { kind: 'thought', text: 'Check the plan.' }, { kind: 'text', text: 'I read the plan.' },
  ]);
  assert.deepEqual(copilotActivity({ type: 'tool.execution_start', data: { toolName: 'view', arguments: { path: 'docs/plan.md' } } }), [{ kind: 'tool', tool: 'view', text: 'docs/plan.md' }]);
  assert.deepEqual(copilotActivity({ type: 'tool.execution_complete', data: { success: false, result: { content: 'Path does not exist' } } }), [{ kind: 'output', text: 'Path does not exist', error: true }]);
  assert.deepEqual(copilotActivity({ type: 'session.usage_record', data: {} }), []);
});

test('tool inputs are summed up and long texts are cut', () => {
  assert.equal(toolSummary({ command: 'ls', description: 'list' }), 'ls');
  assert.equal(toolSummary({ other: 1 }), '{"other":1}');
  assert.equal(toolSummary(undefined), '');
  const long = codexActivity({ type: 'item.completed', item: { type: 'agent_message', text: 'x'.repeat(ACTIVITY_MAX + 10) } })[0];
  assert.equal(long.text.length, ACTIVITY_MAX + 1);
  assert.ok(long.text.endsWith('…'));
});

test('lines are rebuilt across chunks', () => {
  const reader = lineReader();
  assert.deepEqual(reader.push('{"a":1}\n{"b"'), ['{"a":1}']);
  assert.deepEqual(reader.push(':2}\r\n\n{"c":'), ['{"b":2}']);
  assert.deepEqual(reader.end(), ['{"c":']);
  assert.deepEqual(reader.end(), []);
});

test('a file appended to by another process is followed from its size at the start', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-activity-'));
  try {
    const file = join(dir, 'events.jsonl');
    writeFileSync(file, '{"old":true}\n');
    const lines: string[] = [];
    const follower = followFile(file, (got) => lines.push(...got), 20);
    appendFileSync(file, '{"n":1}\n{"n":');
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.deepEqual(lines, ['{"n":1}']);
    // A character cut between two reads (é is two bytes) comes back whole.
    appendFileSync(file, Buffer.from('2,"t":"'));
    appendFileSync(file, Buffer.from([0xc3]));
    await new Promise((resolve) => setTimeout(resolve, 60));
    appendFileSync(file, Buffer.concat([Buffer.from([0xa9]), Buffer.from('"}\n')]));
    follower.stop();
    assert.deepEqual(lines, ['{"n":1}', '{"n":2,"t":"é"}']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A made-up CLI (run by node): Claude Code's stream-json, or Copilot CLI's session file then its answer. */
function fakeCli(dir: string): string {
  const script = join(dir, 'fake.mjs');
  writeFileSync(script, `
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const argv = process.argv.slice(2);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
if (argv.includes('stream-json')) {
  const out = (e) => process.stdout.write(JSON.stringify(e) + '\\n');
  out({ type: 'system', subtype: 'init' });
  out({ type: 'assistant', message: { content: [{ type: 'thinking', thinking: 'Read it.' }, { type: 'tool_use', name: 'Read', input: { file_path: 'a.md' } }] } });
  await wait(30);
  out({ type: 'user', message: { content: [{ type: 'tool_result', content: '# A' }] } });
  out({ type: 'result', subtype: 'success', is_error: false, result: 'answer', usage: {} });
} else {
  const id = argv.find((arg) => arg.startsWith('--session-id=')).slice('--session-id='.length);
  const dir = join(process.env.COPILOT_HOME, 'session-state', id);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'events.jsonl');
  appendFileSync(file, JSON.stringify({ type: 'session.start', data: {} }) + '\\n');
  appendFileSync(file, JSON.stringify({ type: 'tool.execution_start', data: { toolName: 'view', arguments: { path: 'a.md' } } }) + '\\n');
  await wait(600);
  appendFileSync(file, JSON.stringify({ type: 'assistant.message', data: { content: 'Read.' } }) + '\\n');
  process.stdout.write('answer');
}
`);
  return script;
}

test('runCopilot reports what the agent does as it works (Claude Code stdout, Copilot CLI session file)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-activity-run-'));
  try {
    const script = fakeCli(dir);
    const base = { prompt: 'p', cwd: dir, model: 'auto', flags: [], timeoutMs: 10_000, bin: process.execPath, binArgs: [script] };
    const claude: Activity[] = [];
    const result = await runCopilot({ ...base, engine: 'claude', onActivity: (a) => claude.push(a) });
    assert.equal(result.stdout, 'answer');
    assert.deepEqual(claude, [
      { kind: 'thought', text: 'Read it.' }, { kind: 'tool', tool: 'Read', text: 'a.md' }, { kind: 'output', text: '# A' },
    ]);
    const home = join(dir, 'copilot-home');
    mkdirSync(home);
    const copilot: Activity[] = [];
    const answer = await runCopilot({ ...base, engine: 'copilot', home, sessionId: '11111111-2222-3333-4444-555555555555', onActivity: (a) => copilot.push(a) });
    assert.equal(answer.stdout, 'answer');
    assert.deepEqual(copilot, [{ kind: 'tool', tool: 'view', text: 'a.md' }, { kind: 'text', text: 'Read.' }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
