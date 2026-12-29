// The welcome screen's settings (settings.cjs): what a choice made in the panel saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { FONT_SIZE, fontSize, settingUpdates } = require('../settings.cjs');
const office = join(import.meta.dirname, '..');
const { properties } = JSON.parse(readFileSync(join(office, 'package.json'), 'utf8')).contributes.configuration;
const enums = Object.fromEntries(['uiLanguage', 'language', 'theme', 'renderer'].map((key) => [key, properties[`egmOffice.${key}`].enum]));
const themes = [{ id: 'acme.themes/lobby' }];
const updates = (key: unknown, value: unknown) => settingUpdates(key, value, { enums, themes });

test('a choice of the welcome screen saves its setting', () => {
  assert.deepEqual(updates('uiLanguage', 'fr'), [['uiLanguage', 'fr']]);
  assert.deepEqual(updates('language', 'French'), [['language', 'French']]);
  assert.deepEqual(updates('theme', 'none'), [['theme', 'none']]);
  assert.deepEqual(updates('renderer', 'pixel'), [['renderer', 'pixel']]);
  // Another extension's theme: its name first, the room is then drawn once.
  assert.deepEqual(updates('theme', 'acme.themes/lobby'), [['extensionTheme', 'acme.themes/lobby'], ['theme', 'extension']]);
});

test('the notifications check box saves a yes or no, nothing else', () => {
  assert.equal(properties['egmOffice.notifications.system'].type, 'boolean');
  assert.deepEqual(updates('notifications.system', false), [['notifications.system', false]]);
  assert.equal(updates('notifications.system', 'false'), undefined);
  assert.equal(updates('notifications.apprise.enabled', true), undefined);
});

test('a project cannot choose the programs run, the commands allowed or where notifications are sent', () => {
  const keys = Object.keys(properties).filter((key) => /Path$|elephantCommands$|\.apprise\.|\.companion\./.test(key));
  assert.equal(keys.length, 11);
  for (const key of keys) assert.equal(properties[key].scope, 'machine', key);
});

test('the text size stays within the bounds of the setting', () => {
  const setting = properties['egmOffice.fontSize'];
  assert.deepEqual(FONT_SIZE, { min: setting.minimum, max: setting.maximum, default: setting.default });
  assert.deepEqual(updates('fontSize', 15.4), [['fontSize', 15]]);
  assert.deepEqual(updates('fontSize', 99), [['fontSize', 24]]);
  assert.equal(fontSize('abc'), 13);
  assert.equal(fontSize(2), 9);
  assert.equal(updates('fontSize', '15'), undefined);
  assert.equal(updates('fontSize', NaN), undefined);
});

test('any other setting or value is refused', () => {
  assert.equal(updates('claudePath', 'x'), undefined);
  assert.equal(updates('uiLanguage', 'xx'), undefined);
  assert.equal(updates('theme', 'extension'), undefined);
  assert.equal(updates('renderer', '3d'), undefined);
  assert.equal(updates('theme', 'acme.themes/unknown'), undefined);
  assert.equal(updates(undefined, undefined), undefined);
});

test('the page and its preview show the same settings card', () => {
  const card = (file: string) => readFileSync(join(office, file), 'utf8').match(/<section id="settings"[\s\S]*?<\/section>/)?.[0];
  assert.ok(card('media/office.html'));
  assert.equal(card('dev/preview.html'), card('media/office.html'));
});

test('the room is drawn in vector by default, in the settings and where the extension reads them', () => {
  assert.equal(properties['egmOffice.renderer'].default, 'vector');
  const reads = readFileSync(join(import.meta.dirname, '..', 'extension.cjs'), 'utf8').match(/config\.get\('renderer', '(\w+)'\)/g);
  assert.deepEqual([...new Set(reads)], ["config.get('renderer', 'vector')"]);
});
