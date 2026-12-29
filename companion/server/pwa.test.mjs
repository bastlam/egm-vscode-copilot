// The phone's page: what no browser is needed to check. Its logic is tested with the extension's, in
// office/engine/companion.test.ts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TEXTS, languageOf, translator } from '../pwa/texts.js';
import { readFiles } from './files.mjs';

const files = readFiles(fileURLToPath(new URL('../pwa', import.meta.url)));
const read = (name) => readFileSync(new URL(`../pwa/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('the service worker keeps every file, under a version that changes with them', () => {
  const worker = read('sw.js');
  const kept = JSON.parse(/const FILES = (\[.*\]);/.exec(worker)[1].replaceAll("'", '"'));
  const served = [...files.keys()].map((path) => path.slice(1)).filter((name) => name !== 'sw.js');
  assert.deepEqual(kept.map((name) => (name === './' ? 'index.html' : name)).sort(), served.sort());
  const hash = createHash('sha256');
  for (const name of served) hash.update(`${name}\0`).update(name.endsWith('.png') ? files.get(`/${name}`).body : read(name));
  const version = hash.digest('hex').slice(0, 12);
  assert.equal(/const VERSION = '(\w+)';/.exec(worker)[1], version, `the files changed: VERSION is now '${version}' in pwa/sw.js`);
});

test('the page names only files that exist, nothing inline and nothing from elsewhere', () => {
  const html = read('index.html');
  const named = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, name]) => name);
  const { icons, start_url: start, scope } = JSON.parse(read('manifest.webmanifest'));
  for (const name of [...named, ...icons.map(({ src }) => src)]) assert.ok(files.has(`/${name}`), name);
  assert.deepEqual([start, scope], ['.', '.']);
  assert.doesNotMatch(html, /<style|style=|<script(?![^>]*src=)|\son\w+=/);
  for (const { src, sizes } of icons) {
    const { body } = files.get(`/${src}`);
    assert.equal(`${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`, sizes, src);
  }
});

test('the texts: the same in both languages, and none missing', () => {
  assert.deepEqual(Object.keys(TEXTS.fr), Object.keys(TEXTS.en));
  const names = (text) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
  for (const [key, text] of Object.entries(TEXTS.fr)) assert.deepEqual(names(text), names(TEXTS.en[key]), key);
  for (const [, key] of read('app.js').matchAll(/\bt\('([\w.]+)'/g)) assert.ok(key in TEXTS.en, key);
  assert.equal(languageOf(['de-DE', 'fr-CA', 'en']), 'fr');
  assert.equal(languageOf(['de']), 'en');
  assert.equal(translator('en')('seen', { time: '$&' }), 'Last contact: $&.');
});
