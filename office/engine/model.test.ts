// The model an agent CLI says it uses (`opus` → claude-opus-…, the model `auto` picked), read from
// its own events, session files or usage file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { claudeOutput, codexSessionFile, copilotUsageModel, eventModel, fileModel, watchingModel } from './copilot.ts';

test('each CLI names its model in its own events; placeholders are no model', () => {
  assert.equal(eventModel({ type: 'system', subtype: 'init', model: 'claude-opus-5-5' }), 'claude-opus-5-5');
  assert.equal(eventModel({ type: 'assistant', message: { model: 'claude-sonnet-5-5', content: [] } }), 'claude-sonnet-5-5');
  assert.equal(eventModel({ type: 'assistant', message: { model: '<synthetic>' } }), undefined, 'Claude Code\'s synthetic messages');
  assert.equal(eventModel({ type: 'session.start', data: { selectedModel: 'gpt-6' } }), 'gpt-6');
  assert.equal(eventModel({ type: 'session.resume', data: { selectedModel: 'auto' } }), undefined);
  assert.equal(eventModel({ type: 'assistant.message', data: { model: 'mai-code-2' } }), 'mai-code-2');
  assert.equal(eventModel({ type: 'turn_context', payload: { model: 'gpt-6-codex' } }), 'gpt-6-codex');
  assert.equal(eventModel({ type: 'result', model: 'x' }), undefined);
  assert.equal(eventModel(null), undefined);
});

test('Claude Code: the last model named, with or without a result', () => {
  const init = JSON.stringify({ type: 'system', subtype: 'init', model: 'claude-opus-5-5' });
  const result = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'ok', usage: {} });
  assert.equal(claudeOutput(`${init}\n${result}\n`).model, 'claude-opus-5-5');
  assert.equal(claudeOutput(`${init}\n`).model, 'claude-opus-5-5');
  assert.equal(claudeOutput(result).model, undefined);
});

test('the live watcher tells each new model once and still converts the events', () => {
  const told: string[] = [];
  const watch = watchingModel(() => [{ kind: 'text', text: 'x' }], (model) => told.push(model));
  watch({ type: 'session.start', data: { selectedModel: 'a' } });
  watch({ type: 'assistant.message', data: { model: 'a' } });
  assert.deepEqual(watch({ type: 'assistant.message', data: { model: 'b' } }), [{ kind: 'text', text: 'x' }]);
  assert.deepEqual(told, ['a', 'b']);
  assert.deepEqual(watchingModel(() => [{ kind: 'text', text: 'x' }], () => { throw new Error('ignored'); }, false)({ type: 'system', subtype: 'init', model: 'm' }), [],
    'model only: no activity, and an error in the watcher is ignored');
});

test('Copilot usage file: the model that wrote the most', () => {
  const json = JSON.stringify({ modelMetrics: { 'small-model': { usage: { outputTokens: 5 } }, 'gpt-6': { usage: { outputTokens: 900 } } } });
  assert.equal(copilotUsageModel(json), 'gpt-6');
  assert.equal(copilotUsageModel('{}'), undefined);
  assert.equal(copilotUsageModel('not json'), undefined);
});

test('session files: the last model named; Codex\'s file is found by its thread in the latest days', () => {
  const home = mkdtempSync(join(tmpdir(), 'egm-office-model-'));
  try {
    const events = join(home, 'events.jsonl');
    writeFileSync(events, [
      JSON.stringify({ type: 'session.start', data: { selectedModel: 'gpt-6' } }),
      JSON.stringify({ type: 'assistant.message', data: { model: 'claude-opus-5-5' } }),
      '{"type":"assistant.mess',
    ].join('\n'));
    assert.equal(fileModel(events), 'claude-opus-5-5', 'a line being written is skipped');
    assert.equal(fileModel(join(home, 'missing.jsonl')), undefined);
    const day = join(home, 'sessions', '2026', '12', '21');
    mkdirSync(day, { recursive: true });
    mkdirSync(join(home, 'sessions', '2026', '12', '22'));
    const rollout = join(day, 'rollout-2026-12-21T09-00-00-thread-1.jsonl');
    writeFileSync(rollout, `${JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6-codex' } })}\n`);
    assert.equal(codexSessionFile('thread-1', home), rollout);
    assert.equal(fileModel(codexSessionFile('thread-1', home)!), 'gpt-6-codex');
    assert.equal(codexSessionFile('thread-2', home), undefined);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
