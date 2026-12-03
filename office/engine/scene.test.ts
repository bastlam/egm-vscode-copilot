// Runs the panel's scene (media/sprites.js + media/scene.js) with a stub canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

function loadScene() {
  const ctx2d = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : () => {}),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const canvas = { width: 320, height: 184, style: {}, getContext: () => ctx2d, parentElement: { getBoundingClientRect: () => ({ width: 960 }) } };
  const window: Record<string, unknown> = { innerHeight: 900, addEventListener() {} };
  const sandbox = { window, performance: { now: () => 0 }, requestAnimationFrame: () => 0, Math, console };
  vm.createContext(sandbox);
  for (const file of ['sprites.js', 'scene.js']) {
    vm.runInContext(readFileSync(resolve(import.meta.dirname, '..', 'media', file), 'utf8'), sandbox);
  }
  const Scene = window.EGMScene as new (c: unknown) => {
    reset(): void; addMail(k: string): void; markRead(k: string): void;
    handle(e: Record<string, unknown>): void; mail: Map<string, { read: boolean }>;
    leadMail: { read: boolean } | null; markLeadRead(): void; leadAtPoint(x: number, y: number): boolean;
    asleep: boolean; update(t: number): void; dunce: { state: string; bubble: string | null };
  };
  return new Scene(canvas);
}

test('a finished report leaves an envelope that becomes read', () => {
  const scene = loadScene();
  scene.handle({ type: 'goldfish.end', id: '01-style', key: 'style', status: 'completed', attempt: 1 });
  scene.handle({ type: 'goldfish.end', id: '01-zoom_out', key: 'zoom_out', status: 'not run', attempt: 2 });
  assert.deepEqual([...scene.mail.keys()], ['style']);
  assert.equal(scene.mail.get('style')?.read, false);
  scene.markRead('style');
  assert.equal(scene.mail.get('style')?.read, true);
});

test('resuming keeps the envelopes of the replayed history; a new action clears them', () => {
  const scene = loadScene();
  // Panel on resume: reset, replay the history (envelopes), then the live resumed run.start.
  scene.reset();
  scene.addMail('style');
  scene.addMail('design_critic');
  scene.markRead('style');
  scene.handle({ type: 'run.start', resumed: true });
  assert.deepEqual([...scene.mail.keys()], ['style', 'design_critic']);
  assert.equal(scene.mail.get('style')?.read, true);
  scene.handle({ type: 'run.start', resumed: false });
  assert.equal(scene.mail.size, 0);
});

test('a document the Elephant writes leaves an envelope on the lead desk', () => {
  const scene = loadScene();
  assert.equal(scene.leadMail, null);
  scene.handle({ type: 'deliverable', path: 'docs/comprehension_report.md', turn: 3 });
  assert.equal(scene.leadMail?.read, false);
  scene.markLeadRead();
  assert.equal(scene.leadMail?.read, true);
  scene.handle({ type: 'deliverable', path: 'docs/synthesis.md', turn: 4 });
  assert.equal(scene.leadMail?.read, false, 'a new document seals the envelope again');
  assert.ok(scene.leadAtPoint(160, 60));
  assert.ok(!scene.leadAtPoint(48, 100));
  scene.handle({ type: 'run.start', resumed: true });
  assert.ok(scene.leadMail, 'kept on resume');
  scene.handle({ type: 'run.start', resumed: false });
  assert.equal(scene.leadMail, null);
});

test('the Elephant and the dunce sleep with no action, wake when one starts and doze off once it ends', () => {
  const scene = loadScene();
  assert.equal(scene.asleep, true, 'asleep before any action');
  scene.update(100);
  assert.equal(scene.dunce.state, 'sit');
  scene.handle({ type: 'run.start', model: 'auto', workflow: 'egm-review', resumed: false });
  assert.equal(scene.asleep, false);
  scene.handle({ type: 'run.end', status: 'stopped', turns: 1 }, 1000);
  scene.update(3000);
  assert.equal(scene.asleep, false, 'the outcome shows a moment first');
  scene.update(7000);
  assert.equal(scene.asleep, true);
});
