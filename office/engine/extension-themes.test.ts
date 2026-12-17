import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const { THEMES_API, discoverThemes, themeLabel, resolveTheme } = require('../themes.cjs');
const media = join(import.meta.dirname, '..', 'media');
const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));

const root = join('C:', 'ext', 'acme');
/** An installed extension declaring themes, as vscode.extensions.all lists it. */
const ext = (id: string, egmOffice: unknown, extensionPath = root) => ({ id, extensionPath, packageJSON: { displayName: `${id} themes`, egmOffice } });
const everyFile = () => true;

test('themes of other extensions: found under « <extension id>/<name> », with their label and folder', () => {
  const { themes, skipped } = discoverThemes([
    { id: 'egm-vscode-copilot.egm-office', extensionPath: join('C:', 'ext', 'office'), packageJSON: { name: 'egm-office' } },
    ext('acme.office-theme', { themesApi: THEMES_API, themes: [
      { id: 'acme', file: 'themes/acme.js', label: { en: 'ACME', fr: 'ACME (fr)' } },
      { id: 'acme-night', file: './themes/night.js' },
    ] }),
  ], everyFile);
  assert.deepEqual(skipped, []);
  assert.deepEqual(themes.map((t: any) => t.id), ['acme.office-theme/acme', 'acme.office-theme/acme-night']);
  assert.equal(themes[0].file, join(root, 'themes', 'acme.js'));
  assert.equal(themes[0].root, root);
  assert.equal(themes[0].source, 'acme.office-theme');
  assert.equal(themes[0].extension, 'acme.office-theme themes');
  assert.equal(themeLabel(themes[0], 'fr'), 'ACME (fr)');
  assert.equal(themeLabel(themes[0], 'de'), 'ACME');
  assert.equal(themeLabel(themes[1], 'fr'), 'acme-night');
});

test('several extensions bring themes side by side, even with the same name', () => {
  const { themes } = discoverThemes([
    ext('acme.theme', { themesApi: THEMES_API, themes: [{ id: 'office', file: 'office.js' }] }, join('C:', 'ext', 'a')),
    ext('globex.theme', { themesApi: THEMES_API, themes: [{ id: 'office', file: 'office.js' }] }, join('C:', 'ext', 'b')),
  ], everyFile);
  assert.deepEqual(themes.map((t: any) => t.id), ['acme.theme/office', 'globex.theme/office']);
});

test('declarations left out: another contract version, a bad name, a file outside the extension or missing', () => {
  const { themes, skipped } = discoverThemes([
    ext('old.theme', { themesApi: THEMES_API + 1, themes: [{ id: 'x', file: 'x.js' }] }),
    ext('bad.theme', { themesApi: THEMES_API, themes: [
      { id: 'Bad Name', file: 'x.js' }, { id: 'out', file: '../other/x.js' }, { id: 'css', file: 'x.css' }, { id: 'gone', file: 'gone.js' }, { id: 'ok', file: 'ok.js' },
    ] }),
  ], (file: string) => !file.endsWith('gone.js'));
  assert.deepEqual(themes.map((t: any) => t.id), ['bad.theme/ok']);
  assert.equal(skipped.length, 5);
  assert.match(skipped[0].reason, /themesApi/);
});

test('the theme drawn: the setting, an installed extension theme, or Random once it is gone', () => {
  const themes = [{ id: 'acme.theme/acme' }];
  assert.deepEqual(resolveTheme('forest', 'acme.theme/acme', themes), { theme: 'forest' });
  assert.deepEqual(resolveTheme('extension', 'acme.theme/acme', themes), { theme: 'acme.theme/acme' });
  assert.deepEqual(resolveTheme('extension', 'gone.theme/x', themes), { theme: 'random', missing: 'gone.theme/x' });
  assert.deepEqual(resolveTheme('extension', '', themes), { theme: 'random', missing: undefined });
});

test('a theme file loaded for an extension is filed under its id, and Random can draw it', () => {
  const window: Record<string, any> = {};
  runInNewContext(readFileSync(join(media, 'sprites.js'), 'utf8'), { window });
  runInNewContext(readFileSync(join(media, 'themes', 'kit.js'), 'utf8'), { window });
  window.EGMThemeSource = 'acme.theme';
  runInNewContext("window.EGMSprites.addTheme('acme', { night: '#000000' })", { window });
  window.EGMThemeSource = undefined;
  runInNewContext("window.EGMSprites.addTheme('own', {})", { window });
  const S = window.EGMSprites;
  assert.ok(S.THEMES['acme.theme/acme']);
  assert.ok(S.THEMES.own);
  assert.equal(S.THEMES.acme, undefined);
  assert.equal(S.setTheme('acme.theme/acme'), 'acme.theme/acme');
  assert.equal(S.decor().night, '#000000');
});

test('the settings: « extension » in egmOffice.theme, egmOffice.extensionTheme free text', () => {
  const props = pkg.contributes.configuration.properties;
  assert.ok(props['egmOffice.theme'].enum.includes('extension'));
  assert.equal(props['egmOffice.extensionTheme'].type, 'string');
  assert.equal(props['egmOffice.extensionTheme'].default, '');
  for (const lang of ['', '.fr', '.es', '.de']) {
    const nls = JSON.parse(readFileSync(join(import.meta.dirname, '..', `package.nls${lang}.json`), 'utf8'));
    assert.ok(nls['config.theme.extension'] && nls['config.extensionTheme'], `package.nls${lang}.json`);
  }
});
