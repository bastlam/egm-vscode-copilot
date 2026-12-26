import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const { THEMES_API, THEME_PACK, MOVED_THEMES, discoverThemes, themeLabel, resolveTheme } = require('../themes.cjs');
const media = join(import.meta.dirname, '..', 'media');
const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));

const root = resolve('ext', 'acme');
/** An installed extension declaring themes, as vscode.extensions.all lists it. */
const ext = (id: string, egmOffice: unknown, extensionPath = root) => ({ id, extensionPath, packageJSON: { displayName: `${id} themes`, egmOffice } });
const everyFile = () => true;

test('themes of other extensions: found under « <extension id>/<name> », with their label and folder', () => {
  const { themes, skipped } = discoverThemes([
    { id: 'egm-vscode-copilot.egm-office', extensionPath: resolve('ext', 'office'), packageJSON: { name: 'egm-office' } },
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

test('a theme may bring a vector version: a script of the extension, else left out with the pixel room kept', () => {
  const { themes, skipped } = discoverThemes([
    ext('acme.theme', { themesApi: THEMES_API, themes: [
      { id: 'drawn', file: 'themes/drawn.js', vector: 'vector/drawn.js' },
      { id: 'pixel', file: 'themes/pixel.js' },
      { id: 'out', file: 'themes/out.js', vector: '../other/out.js' },
      { id: 'gone', file: 'themes/gone.js', vector: 'vector/gone.js' },
      { id: 'odd', file: 'themes/odd.js', vector: 42 },
    ] }),
  ], (file: string) => !file.endsWith(join('vector', 'gone.js')));
  assert.deepEqual(themes.map((t: any) => t.id), ['drawn', 'pixel', 'out', 'gone', 'odd'].map((n) => `acme.theme/${n}`));
  assert.equal(themes[0].vector, join(root, 'vector', 'drawn.js'));
  for (const theme of themes.slice(1)) assert.equal(theme.vector, undefined, theme.id);
  assert.equal(skipped.length, 3);
  for (const s of skipped) assert.match(s.reason, /vector file not found .*pixel art only/);
});

test('several extensions bring themes side by side, even with the same name', () => {
  const { themes } = discoverThemes([
    ext('acme.theme', { themesApi: THEMES_API, themes: [{ id: 'office', file: 'office.js' }] }, resolve('ext', 'a')),
    ext('globex.theme', { themesApi: THEMES_API, themes: [{ id: 'office', file: 'office.js' }] }, resolve('ext', 'b')),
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
  assert.deepEqual(resolveTheme('modern', 'acme.theme/acme', themes), { theme: 'modern' });
  assert.deepEqual(resolveTheme('extension', 'acme.theme/acme', themes), { theme: 'acme.theme/acme' });
  assert.deepEqual(resolveTheme('extension', 'gone.theme/x', themes), { theme: 'random', missing: 'gone.theme/x' });
  assert.deepEqual(resolveTheme('extension', '', themes), { theme: 'random', missing: undefined });
});

test('a room moved to the theme pack: the pack\'s when installed, else Random, and said', () => {
  assert.equal(THEME_PACK, 'bastlam.egm-office-theme-pack');
  // The setting no longer offers them; a setting written before still names one.
  const values = pkg.contributes.configuration.properties['egmOffice.theme'].enum;
  for (const name of MOVED_THEMES) assert.ok(!values.includes(name), name);
  const pack = MOVED_THEMES.map((name: string) => ({ id: `${THEME_PACK}/${name}` }));
  assert.deepEqual(resolveTheme('forest', '', pack), { theme: `${THEME_PACK}/forest` });
  assert.deepEqual(resolveTheme('farwest', '', []), { theme: 'random', moved: 'farwest' });
  // Each moved room still has a name, for the message.
  const { STRINGS } = require('../media/i18n.js');
  for (const lang of Object.keys(STRINGS)) for (const name of MOVED_THEMES) assert.ok(STRINGS[lang][`theme.${name}`], `${lang} ${name}`);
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

test('a vector room loaded for an extension is filed under its id, like its pixel room', () => {
  const window: Record<string, any> = {};
  runInNewContext(readFileSync(join(media, 'vector-sprites.js'), 'utf8'), { window, Path2D: class {} });
  window.EGMThemeSource = 'acme.theme';
  runInNewContext("window.EGMVectorSprites.addTheme('acme', { glow: '1,2,3' })", { window });
  window.EGMThemeSource = undefined;
  const V = window.EGMVectorSprites;
  assert.equal(V.THEMES['acme.theme/acme'].glow, '1,2,3');
  assert.equal(V.THEMES.acme, undefined);
  // What it leaves out is the classic vector room's.
  assert.equal(V.THEMES['acme.theme/acme'].floor, V.THEMES.classic.floor);
});

test('a vector room may dress the elephant\'s head and draw another Willy, with every pose in the views', () => {
  const window: Record<string, any> = {};
  const sandbox = { window, Math, Path2D: class {} };
  runInNewContext(readFileSync(join(media, 'sprites.js'), 'utf8'), sandbox);
  runInNewContext(readFileSync(join(media, 'vector-sprites.js'), 'utf8'), sandbox);
  const V = window.EGMVectorSprites;
  const S = window.EGMSprites;
  const calls: any[] = [];
  S.addTheme('zoo', {});
  V.addTheme('zoo', { wear: {
    elephant: { head: (_c: unknown, view: any) => calls.push(['head', view]) },
    dunce: { draw: (...args: any[]) => calls.push(['draw', args.slice(1)]), drawFallen: (...args: any[]) => calls.push(['fallen', args.slice(1)]) },
  } });
  S.setTheme('zoo');
  const c = new Proxy({}, { get: (_t, key) => (String(key).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  for (const dir of ['down', 'up', 'right']) V.elephant(c, 0, 0, 'sleep', 10, { dir, moving: true });
  V.elephant(c, 0, 0, 'typing', 10);
  assert.deepEqual(calls.map(([what, view]) => [what, view.side, view.back, view.walking, view.mode]), [
    ['head', false, false, true, 'sleep'], ['head', false, true, true, 'sleep'], ['head', true, false, true, 'sleep'], ['head', false, false, false, 'typing'],
  ]);
  calls.length = 0;
  V.dunce(c, 1, 2, 'left', true, false, 30, { angry: true });
  V.dunceFallen(c, 3, 4, 'right', 40);
  assert.deepEqual(calls, [['draw', [1, 2, 'left', true, false, 30, { angry: true }]], ['fallen', [3, 4, 'right', 40]]]);
});

test('the settings: « extension » in egmOffice.theme, egmOffice.extensionTheme free text', () => {
  const props = pkg.contributes.configuration.properties;
  assert.ok(props['egmOffice.theme'].enum.includes('extension'));
  assert.equal(props['egmOffice.extensionTheme'].type, 'string');
  assert.equal(props['egmOffice.extensionTheme'].default, '');
  for (const lang of ['', '.fr']) {
    const nls = JSON.parse(readFileSync(join(import.meta.dirname, '..', `package.nls${lang}.json`), 'utf8'));
    assert.ok(nls['config.theme.extension'] && nls['config.extensionTheme'], `package.nls${lang}.json`);
  }
});
