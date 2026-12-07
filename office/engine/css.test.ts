// The panel's stylesheet (media/office.css): rules that must not leak onto other elements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(import.meta.dirname, '..', 'media', 'office.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('the "ask" class is styled per element: the status pill and the log never take the room height', () => {
  // `ask` is on the question (.gate), the status pill (.pill) and log lines (li): a bare `.ask`
  // rule (the 0.12.0 bug) stretched the pill to the height of the room.
  const selectors = css.split('}').map((rule) => rule.split('{')[0]).flatMap((s) => s.split(','));
  const bare = selectors.map((s) => s.trim()).filter((s) => /(^|[\s>+~])\.ask(?![\w-])/.test(s));
  assert.deepEqual(bare, []);
});

test('a journal line is styled under .log only: its kind never matches a rule of another part of the panel', () => {
  // `help` (a line about the dunce's help) once matched the full-panel help page's `.help` rule:
  // the line covered the whole panel, with no way out.
  const panel = readFileSync(resolve(import.meta.dirname, '..', 'media', 'panel.js'), 'utf8');
  const kinds = new Set([...panel.matchAll(/\blog\(\s*(?:[^,()]*\?\s*)?'([\w-]+)'(?:\s*:\s*'([\w-]+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean));
  assert.ok(kinds.has('dunce-help') && kinds.has('lead'), [...kinds].join(' '));
  const selectors = css.split('}').map((rule) => rule.split('{')[0]).flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean);
  for (const kind of kinds) {
    const clash = selectors.filter((s) => new RegExp(`^\.${kind}(?![\w-])`).test(s));
    assert.deepEqual(clash, [], `log kind "${kind}"`);
  }
});
