// Tests the @egm-office chat participant with a stub `vscode` module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import Module from 'node:module';
import { createRequire } from 'node:module';

const calls: Array<[string, unknown]> = [];
const vscodeStub = {
  Uri: { file: (p: string) => ({ fsPath: p }) },
  workspace: { workspaceFolders: [], getConfiguration: () => ({ get: (_k: string, d: unknown) => d }) },
  chat: { createChatParticipant: (id: string, handler: unknown) => ({ id, handler, iconPath: undefined, dispose() {} }) },
};
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const original = loader._load;
loader._load = (request: string, ...rest: unknown[]) => (request === 'vscode' ? vscodeStub : original(request, ...rest));
const require = createRequire(import.meta.url);
const participant = require('../participant.cjs');

function fakeStream() {
  return {
    markdown: (text: string) => calls.push(['markdown', text]),
    progress: (text: string) => calls.push(['progress', text]),
    button: (b: unknown) => calls.push(['button', b]),
    anchor: (uri: unknown, title: string) => calls.push(['anchor', title]),
  };
}

function fakeToken() {
  const listeners: Array<() => void> = [];
  return { token: { onCancellationRequested: (f: () => void) => { listeners.push(f); return { dispose() {} }; } }, cancel: () => listeners.forEach((f) => f()) };
}

test('the chat model is used when its id is a plain Copilot identifier', () => {
  assert.equal(participant.modelFor({ model: { id: 'mai-code-2' } }), 'mai-code-2');
  assert.equal(participant.modelFor({ model: { id: 'copilot/gpt 5' } }), 'auto');
  assert.equal(participant.modelFor({}), 'auto');
});

test('lead text drops the gate block and markers; counts read like a sentence', () => {
  assert.equal(participant.leadText('Synthèse.\n\n```egm-gate\n{"question":"Q","options":["a"]}\n```'), 'Synthèse.');
  assert.equal(participant.leadText('Fini.\nEGM-OFFICE: DONE'), 'Fini.');
  assert.equal(participant.counts({ blocker: 2, major: 1, nit: 0 }), '2 bloquants, 1 majeur');
  assert.equal(participant.counts({ blocker: 0, major: 0, nit: 0 }), 'aucun constat classé');
});

test('every slash command maps to an EGM workflow the extension offers', () => {
  assert.deepEqual(Object.values(participant.COMMANDS).sort(),
    ['egm-brainstorm', 'egm-draft', 'egm-drift-report', 'egm-lite', 'egm-resolve', 'egm-review', 'egm-review-loop']);
});

test('a followed run streams stages, findings and gates as buttons, then the outcome', async () => {
  calls.length = 0;
  let stopped = false;
  let launched: Record<string, unknown> = {};
  const run = new EventEmitter() as EventEmitter & { options: { model: string } };
  run.options = { model: 'mai-code-2' };
  let finish: (status: string) => void = () => {};
  const done = new Promise<string>((r) => { finish = r; });
  const api = {
    ACTIONS: [{ workflow: 'egm-review', label: 'Revue' }],
    STATUS_WORDS: { stopped: 'arrêtée' },
    getCurrent: () => undefined,
    findRuntime: () => '/egm',
    loadEngine: async () => ({}),
    pickLanguage: async () => 'French',
    launch: (_c: unknown, _m: unknown, opts: Record<string, unknown>) => { launched = opts; return { run, done, label: 'Revue' }; },
    resumeRun: async () => undefined,
    stop: () => { stopped = true; },
  };
  vscodeStub.workspace.workspaceFolders = [{ uri: { fsPath: '/projet' } }] as never;
  const registered = participant.registerParticipant({ extensionPath: '/ext' }, api);
  const { token, cancel } = fakeToken();
  const pending = registered.handler({ command: 'review', prompt: ' docs/x.md ', model: { id: 'mai-code-2' } }, {}, fakeStream(), token);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual([launched.workflow, launched.args, launched.model, launched.language], ['egm-review', 'docs/x.md', 'mai-code-2', 'French']);
  run.emit('event', { type: 'stage', label: 'Étape 7 — Revue critique' });
  run.emit('event', { type: 'goldfish.end', key: 'style', status: 'completed', report: '/projet/r.md', attempt: 1,
    summary: { blocker: 0, major: 4, nit: 3, excerpt: 'formulation subjective' } });
  run.emit('event', { type: 'lead.turn.end', end: 'gate', output: 'Synthèse écrite.\n```egm-gate\n{}\n```' });
  run.emit('event', { type: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Pause'] } });
  cancel();
  assert.ok(stopped, 'cancelling the chat response stops the action');
  finish('stopped');
  const result = await pending;
  const text = calls.filter(([k]) => k === 'markdown').map(([, v]) => v).join('');
  assert.match(text, /### Étape 7 — Revue critique/);
  assert.match(text, /\*\*Style\*\* : 4 majeurs, 3 mineurs — _formulation subjective_/);
  assert.match(text, /Synthèse écrite\./);
  assert.match(text, /L’éléphant vous demande :\*\* Suite \?/);
  assert.match(text, /reprise avec `@egm-office \/resume`/);
  const buttons = calls.filter(([k]) => k === 'button').map(([, b]) => b as { command: string; arguments?: string[] });
  assert.deepEqual(buttons.filter((b) => b.command === 'egmOffice.answer').map((b) => b.arguments),
    [['option 0: Étape 8', 'Étape 8'], ['option 1: Pause', 'Pause']]);
  assert.ok(calls.some(([k, v]) => k === 'anchor' && v === 'rapport'));
  assert.deepEqual(result, { metadata: { status: 'stopped' } });
});

test('without a command the participant explains how to use it', async () => {
  calls.length = 0;
  const registered = participant.registerParticipant({ extensionPath: '/ext' }, { getCurrent: () => undefined });
  await registered.handler({ prompt: '' }, {}, fakeStream(), fakeToken().token);
  const text = calls.filter(([k]) => k === 'markdown').map(([, v]) => v).join('');
  assert.match(text, /@egm-office \/review docs\/designs\/export-csv\.md/);
  assert.match(text, /\/resume/);
});
