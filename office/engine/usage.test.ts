import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addUsage, claudeOutput, codexOutput, copilotUsage } from './copilot.ts';

test('Copilot CLI usage file: tokens summed over models, premium requests and AI credits', () => {
  const usage = copilotUsage(JSON.stringify({
    totalPremiumRequestCost: 3, totalNanoAiu: 1_500_000_000,
    modelMetrics: {
      'gpt-5': { requests: { count: 2, cost: 2 }, usage: { inputTokens: 1000, outputTokens: 50, cacheReadTokens: 600, cacheWriteTokens: 0, reasoningTokens: 10 } },
      'claude-haiku': { requests: { count: 1, cost: 1 }, usage: { inputTokens: 200, outputTokens: 5, cacheReadTokens: 0 } },
    },
  }));
  assert.deepEqual(usage, { inputTokens: 1200, outputTokens: 55, cachedTokens: 600, premiumRequests: 3, aiCredits: 1.5 });
  assert.equal(copilotUsage('not json'), undefined);
});

test('Claude Code stream-json: the result text, usage, cost and the account limit', () => {
  const events = [
    { type: 'system', subtype: 'init', session_id: 's' },
    { type: 'assistant', message: { content: [{ type: 'text', text: 'brouillon' }] } },
    { type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', rateLimitType: 'seven_day', utilization: 0.9, resetsAt: 1796400000 } },
    { type: 'result', subtype: 'success', is_error: false, result: 'Réponse finale', session_id: 's', total_cost_usd: 0.12,
      usage: { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 7 } },
  ].map((e) => JSON.stringify(e)).join('\n');
  const out = claudeOutput(events);
  assert.equal(out.text, 'Réponse finale');
  assert.equal(out.failed, false);
  assert.deepEqual(out.usage, { inputTokens: 330, outputTokens: 7, cachedTokens: 300, costUsd: 0.12 });
  assert.deepEqual(out.limit, { status: 'allowed_warning', kind: 'seven_day', utilization: 0.9, resetsAt: 1796400000000 });
  const error = claudeOutput(JSON.stringify({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'No conversation found with session ID: x' }));
  assert.equal(error.failed, true);
  assert.deepEqual(error.errors, ['No conversation found with session ID: x'], 'an error stays readable (lost session, model)');
  assert.equal(claudeOutput('plain text answer').text, 'plain text answer', 'output that is not JSON is kept');
});

test('Codex turn usage is summed; usages add up, optional amounts only when given', () => {
  const events = [
    { type: 'turn.completed', usage: { input_tokens: 100, cached_input_tokens: 40, output_tokens: 9 } },
    { type: 'turn.completed', usage: { input_tokens: 50, cached_input_tokens: 0, output_tokens: 1 } },
  ].map((e) => JSON.stringify(e)).join('\n');
  assert.deepEqual(codexOutput(events).usage, { inputTokens: 150, outputTokens: 10, cachedTokens: 40, premiumRequests: undefined, aiCredits: undefined, costUsd: undefined });
  assert.deepEqual(addUsage({ inputTokens: 1, outputTokens: 2, cachedTokens: 0, premiumRequests: 1 }, { inputTokens: 3, outputTokens: 4, cachedTokens: 1 }),
    { inputTokens: 4, outputTokens: 6, cachedTokens: 1, premiumRequests: 1, aiCredits: undefined, costUsd: undefined });
  assert.equal(addUsage(undefined, undefined), undefined);
});

test('a call that consumed nothing records no usage; a limit alone is kept', async () => {
  const { usageEvent } = await import('./engine.ts');
  const base = { code: 1, stdout: '', stderr: '', ms: 1, timedOut: false };
  assert.equal(usageEvent('lead', { ...base, usage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0, premiumRequests: 0 } }), undefined);
  assert.deepEqual(usageEvent('goldfish', { ...base, limit: { status: 'rejected' } }, 'style'), { type: 'usage', who: 'goldfish', key: 'style', limit: { status: 'rejected' } });
});
