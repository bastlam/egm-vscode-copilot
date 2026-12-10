// Tests the notifications of EGM Office (office/notify.cjs): which events notify, with what text,
// the Apprise API request, and which channels the settings turn on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const notify = require('../notify.cjs');
const t = (key: string, vars: Record<string, string> = {}) => `${key}${Object.keys(vars).length ? ` ${JSON.stringify(vars)}` : ''}`;
const ctx = { label: 'Revue', project: 'boutique', t, statusWord: (s: string) => `«${s}»` };

test('a question, a gate, a command to approve and the end of an action notify; the rest does not', () => {
  assert.deepEqual(notify.messageFor({ type: 'gate', gate: { question: 'Étape 7  terminée.\nComment poursuivre ?', options: [] } }, ctx),
    { kind: 'question', title: 'notify.question', body: 'Étape 7 terminée. Comment poursuivre ?', where: 'boutique · Revue' });
  assert.equal(notify.messageFor({ type: 'question', question: '', message: 'Le message entier' }, ctx).body, 'Le message entier');
  assert.equal(notify.messageFor({ type: 'question', question: '' }, ctx).body, 'boutique · Revue', 'nothing to quote: where it is');
  assert.equal(notify.messageFor({ type: 'approval', id: '1', tool: 'Bash', input: { command: 'git log' } }, ctx).title, 'notify.approval');
  assert.equal(notify.messageFor({ type: 'approval', id: '1', tool: 'Bash', input: { command: 'git log' } }, ctx).body, 'git log');
  assert.equal(notify.messageFor({ type: 'approval', id: '1', tool: 'Bash', input: {}, auto: true }, ctx), null, 'allowed by itself: nobody to call');
  const end = notify.messageFor({ type: 'run.end', status: 'done', turns: 3 }, ctx);
  assert.deepEqual([end.kind, end.status, end.title, end.body], ['end', 'done', 'notify.ended {"label":"Revue","status":"«done»"}', 'boutique']);
  for (const type of ['lead.turn.start', 'goldfish.end', 'answer']) assert.equal(notify.messageFor({ type }, ctx), null, type);
  assert.equal(notify.messageFor({ type: 'question', question: 'x'.repeat(500) }, ctx).body.length, 240, 'long questions are cut');
});

test('Apprise: a saved configuration by its key (with a tag), or the URLs; nothing without a server', () => {
  const question = { kind: 'question', title: 'T', body: 'B' };
  assert.deepEqual(notify.appriseRequest({ server: 'http://nas:8000/', key: 'egm', tag: 'office', urls: 'ntfy://x' }, question), {
    url: 'http://nas:8000/notify/egm', payload: { title: 'T', body: 'B', type: 'info', format: 'text', tag: 'office' },
  });
  assert.deepEqual(notify.appriseRequest({ server: 'http://nas:8000', urls: 'tgram://a/b, ntfy://x' }, { kind: 'end', status: 'done', title: 'T', body: 'B' }), {
    url: 'http://nas:8000/notify/', payload: { title: 'T', body: 'B', type: 'success', format: 'text', urls: 'tgram://a/b, ntfy://x' },
  });
  assert.equal(notify.appriseRequest({ server: 'http://x', urls: '' }, question), null, 'no channel');
  assert.equal(notify.appriseRequest({ server: '', key: 'k' }, question), null, 'no server');
  assert.equal(notify.appriseRequest({ server: 'http://x', key: 'k' }, { kind: 'end', status: 'failed', title: '', body: '' }).payload.type, 'warning');
});

test('the channels turned on are used, not when VS Code is in front (unless forced); errors come back', async () => {
  const sent: string[] = [];
  const hooks = {
    sendDesktop: async () => { sent.push('system'); },
    sendApprise: async () => { sent.push('apprise'); throw new Error('HTTP 500'); },
  };
  const message = { kind: 'question', title: 'T', body: 'B' };
  const both = { system: true, onlyWhenUnfocused: true, apprise: { enabled: true } };
  assert.deepEqual(await notify.send(message, both, { focused: true, ...hooks }), []);
  assert.deepEqual(sent, [], 'VS Code in front: the office shows it');
  assert.deepEqual(await notify.send(message, both, { focused: false, ...hooks }), [{ channel: 'apprise', error: 'HTTP 500' }]);
  assert.deepEqual(sent, ['system', 'apprise']);
  sent.length = 0;
  await notify.send(message, { ...both, apprise: { enabled: false } }, { focused: true, force: true, ...hooks });
  assert.deepEqual(sent, ['system'], 'forced (the test command), Apprise off');
  sent.length = 0;
  await notify.send(message, { system: false, onlyWhenUnfocused: false, apprise: { enabled: false } }, { ...hooks });
  assert.deepEqual(sent, [], 'all off');
});

test('Apprise is posted as JSON, and an HTTP error is reported', async () => {
  const calls: { url: string; body: unknown }[] = [];
  const ok = async (url: string, init: { body: string }) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
  await notify.apprise({ server: 'http://nas:8000', key: 'egm' }, { kind: 'question', title: 'T', body: 'B' }, ok);
  assert.equal(calls[0].url, 'http://nas:8000/notify/egm');
  const bad = async () => ({ ok: false, status: 424, text: async () => 'no service' });
  await assert.rejects(notify.apprise({ server: 'http://nas:8000', key: 'egm' }, { kind: 'question', title: 'T', body: 'B' }, bad), /HTTP 424 no service/);
});
