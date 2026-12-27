import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

test('a double click cannot answer the next approval after the buttons are re-enabled', () => {
  const source = readFileSync(resolve(import.meta.dirname, '..', 'media', 'panel.js'), 'utf8');
  const start = source.indexOf('  const approvals = [];');
  const end = source.indexOf('  /** Text with clickable Markdown', start);
  assert.ok(start >= 0 && end > start);

  for (const button of ['approval-allow', 'approval-deny', 'approval-always']) {
    const elements = new Map<string, any>();
    const $ = (id: string) => {
      if (!elements.has(id)) elements.set(id, {
        dataset: {}, value: '', hidden: false, disabled: false,
        addEventListener(_type: string, handler: (event: { detail: number }) => void) { this.click = handler; },
      });
      return elements.get(id);
    };
    const sent: any[] = [];
    let timer: (() => void) | undefined;
    const sandbox = {
      $, running: true, status: { key: '' }, t: (key: string) => key,
      setLogRoomy() {}, setStatus() {}, send: (message: unknown) => sent.push(message),
      setTimeout: (callback: () => void) => { timer = callback; return 1; },
      clearTimeout: () => { timer = undefined; },
    };
    vm.runInNewContext(`${source.slice(start, end)}
      approvals.push({ id: 'first', input: { command: 'one' } }, { id: 'second', input: { command: 'two' } });
      renderApproval();`, sandbox);
    timer!();
    $(button).click({ detail: 1 });
    assert.equal(sent.length, 1, button);
    assert.equal(sent[0].id, 'first');
    timer!();
    $(button).click({ detail: 2 });
    assert.equal(sent.length, 1, button);
    $(button).click({ detail: 0 });
    assert.equal(sent.length, 2, button);
    assert.equal(sent[1].id, 'second');
  }
});

test('the approval card says that a command would run without the sandbox, and what else is asked', () => {
  const source = readFileSync(resolve(import.meta.dirname, '..', 'media', 'panel.js'), 'utf8');
  const start = source.indexOf('  const approvalText = ');
  const end = source.indexOf('  /** Past this many characters', start);
  assert.ok(start >= 0 && end > start);
  const card = (input: object) => JSON.parse(vm.runInNewContext(`${source.slice(start, end)}
    JSON.stringify({ text: approvalText(item), details: approvalDetails(item) })`, { item: { input }, t: (key: string) => key }));
  assert.deepEqual(card({ command: 'npm test', unsandboxed: true, cwd: '/x' }), { text: 'npm test', details: ['p.approvalUnsandboxed', 'p.approvalFolder'] });
  assert.deepEqual(card({ command: 'npm test', network: { host: 'example.invalid' } }).details, ['network: {"host":"example.invalid"}']);
  assert.match(card({ network: { host: 'example.invalid' } }).text, /example\.invalid/);
});
