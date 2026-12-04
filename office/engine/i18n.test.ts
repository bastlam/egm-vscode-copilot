import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const i18n = require('../media/i18n.js');
const office = join(import.meta.dirname, '..');

test('the interface is translated in English, French, Spanish and German, with the same keys', () => {
  assert.deepEqual(i18n.LANGUAGES, ['en', 'fr', 'es', 'de']);
  const keys = Object.keys(i18n.STRINGS.en).sort();
  for (const lang of i18n.LANGUAGES) {
    assert.deepEqual(Object.keys(i18n.STRINGS[lang]).sort(), keys, lang);
    for (const key of keys) {
      const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(placeholders(i18n.STRINGS[lang][key]), placeholders(i18n.STRINGS.en[key]), `${lang} ${key}`);
    }
  }
});

test('every key the extension, the chat tools and the panel use exists', () => {
  const source = ['extension.cjs', 'tools.cjs', 'media/panel.js', 'media/office.html']
    .map((file) => readFileSync(join(office, file), 'utf8')).join('\n');
  const used = new Set<string>();
  for (const m of source.matchAll(/(?:\bt|\btext|tr\(\))(?:\.n)?\(\s*'([\w.-]+)'/g)) used.add(m[1]);
  for (const m of source.matchAll(/data-i18n(?:-[a-z-]+)?="([\w.-]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 100);
  const known = (key: string) => key in i18n.STRINGS.en || `${key}_one` in i18n.STRINGS.en;
  assert.deepEqual([...used].filter((key) => !known(key)), []);
});

test('the language follows the setting, else VS Code, else English; plurals and placeholders', () => {
  assert.equal(i18n.resolveLanguage('es', 'fr'), 'es');
  assert.equal(i18n.resolveLanguage('auto', 'de-CH'), 'de');
  assert.equal(i18n.resolveLanguage('auto', 'ja'), 'en');
  const fr = i18n.translator('fr');
  assert.equal(fr.n('sev.blocker', 1), '1 bloquant');
  assert.equal(fr.n('sev.blocker', 3), '3 bloquants');
  assert.equal(i18n.translator('en').n('turns', 1), '1 turn');
  assert.equal(i18n.translator('de')('p.wave', { n: 2 }), 'Welle 2');
  assert.equal(fr('unknown.key'), 'unknown.key');
});
