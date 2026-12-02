import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { runChatWave, checkReviewers } from './chat.ts';
import type { OfficeEvent } from './engine.ts';

const fake = resolve(import.meta.dirname, 'fake-copilot.mjs');

test('the tool input is validated before any reviewer starts', () => {
  assert.match(checkReviewers([]) ?? '', /non-empty/);
  assert.match(checkReviewers([{ key: '../x', task: 'a'.repeat(30) }]) ?? '', /key/);
  assert.match(checkReviewers([{ key: 'style', task: 'court' }]) ?? '', /task/);
  assert.equal(checkReviewers([{ key: 'style', task: 'Read the persona at /egm/agents/style.md and review /p/a.md.' }]), undefined);
});

test('a chat wave runs reviewers as fresh processes, retries a failure and returns their reports to the chat', async () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-office-chat-'));
  try {
    const events: OfficeEvent[] = [];
    const result = await runChatWave({
      project, model: 'test-model', language: 'French', maxParallel: 8, timeoutMs: 20_000,
      signal: new AbortController().signal, emit: (e) => events.push(e), bin: process.execPath, binArgs: [fake],
      reviewers: [
        { key: 'style', title: 'Style', task: 'Relire le document en entier, persona style.' },
        { key: 'zoom_out', title: 'Zoom Out', task: 'ALWAYS-FAIL — reviewer that crashes every time.' },
      ],
    });
    assert.deepEqual(result.outcomes.map((o) => [o.id, o.status]), [['01-style', 'completed'], ['02-zoom_out', 'not run']]);
    assert.match(result.text, /## Style \(style\) — completed/);
    assert.match(result.text, /constat du relecteur \(test-model\)/);
    assert.match(result.text, /## Zoom Out \(zoom_out\) — not run \(failed twice\)/);
    assert.equal(events.filter((e) => e.type === 'goldfish.start' && e.key === 'zoom_out').length, 2);
    assert.ok(existsSync(join(result.dir, 'events.jsonl')));
    assert.ok(result.dir.includes(join('.egm-office', 'chat')));
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
