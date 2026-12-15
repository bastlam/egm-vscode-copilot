import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const office = join(import.meta.dirname, '..');

test('every action of « Start an action » has its EGM skill icon', () => {
  const source = readFileSync(join(office, 'extension.cjs'), 'utf8');
  const actions = source.slice(source.indexOf('const ACTIONS = ['), source.indexOf('];', source.indexOf('const ACTIONS = [')));
  const workflows = [...actions.matchAll(/workflow: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(workflows.length >= 7, workflows.join());
  for (const workflow of workflows) {
    const icon = join(office, 'media', 'skills', `${workflow}.svg`);
    assert.ok(existsSync(icon), workflow);
    assert.match(readFileSync(icon, 'utf8'), /^<svg[\s>]/, workflow);
  }
});
