import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const media = join(import.meta.dirname, '..', 'media');
const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));

/** The theme files in loading order, as the extension lists them: the kit, then the themes. */
const themeFiles = ['kit.js', ...readdirSync(join(media, 'themes')).filter((f) => f.endsWith('.js') && f !== 'kit.js').sort()];

/** The themes other than the classic office: one per file of media/themes/. */
const roomThemes = themeFiles.filter((f) => f !== 'kit.js').map((f) => f.replace(/\.js$/, ''));

/** Loads sprites.js and media/themes/ as the webview does, in a sandbox with a window object. */
function load() {
  const window: Record<string, any> = {};
  for (const file of ['sprites.js', ...themeFiles.map((f) => `themes/${f}`)]) runInNewContext(readFileSync(join(media, file), 'utf8'), { window });
  return window.EGMSprites;
}

test('one file per theme in media/themes/, each adding the theme it is named after; the preview loads them all', () => {
  const S = load();
  const themes = roomThemes;
  for (const name of themes) assert.ok(S.THEMES[name], `themes/${name}.js adds the theme « ${name} »`);
  assert.deepEqual(Object.keys(S.THEMES).sort(), ['classic', ...themes].sort(), 'no other theme, none missing');
  const preview = readFileSync(join(import.meta.dirname, '..', 'dev', 'preview.html'), 'utf8');
  for (const file of themeFiles) assert.ok(preview.includes(`../media/themes/${file}`), `dev/preview.html loads themes/${file}`);
});

/** A canvas context that records the colours drawn. */
function recorder() {
  const colours = new Set<string>();
  const ctx = { globalAlpha: 1, set fillStyle(c: string) { colours.add(c); }, fillRect() {} };
  return { ctx, colours };
}

test('every room theme of the setting exists and draws every piece of decor', () => {
  const S = load();
  const setting = pkg.contributes.configuration.properties['egmOffice.theme'];
  assert.equal(setting.enumItemLabels.length, setting.enum.length);
  // « none » draws no room (the panel hides the scene), « random » picks one of the others when
  // the panel opens and « extension » draws the theme of another extension
  // (egmOffice.extensionTheme); every other value is a drawn theme.
  assert.ok(setting.enum.includes('none'));
  assert.ok(setting.enum.includes('random'));
  assert.ok(setting.enum.includes('extension'));
  const names = setting.enum.filter((name: string) => !['none', 'random', 'extension'].includes(name));
  assert.deepEqual(Object.keys(S.THEMES).sort(), [...names].sort());
  const pieces = ['floor', 'wall', 'aquarium', 'plant', 'door', 'chair', 'desk', 'rug', 'lamp'];
  for (const name of names) {
    assert.equal(S.setTheme(name), name);
    const D = S.decor();
    const { ctx, colours } = recorder();
    D.floor(ctx, 320, 184, 40); D.wall(ctx, 320, 40, 0); D.wall(ctx, 320, 40, 1); D.aquarium(ctx, 140, 10, 1234);
    D.plant(ctx, 4, 42); D.door(ctx, 148, 174); D.chair(ctx, 48, 104); D.desk(ctx, 48, 104, '#4f8fe8', true, 500);
    D.desk(ctx, 48, 104, '#4f8fe8', false, 500); D.rug(ctx, 136, 52, 48, 26);
    D.lamp(ctx, 60, null, 0); D.lamp(ctx, 60, { color: '#b35fe0', strength: 1 }, 0);
    for (const piece of pieces) assert.equal(typeof D[piece], 'function', `${name} ${piece}`);
    assert.match(D.night, /^#[0-9a-f]{6}$/);
    assert.ok(colours.size > 10, name);
  }
  // The modern office really draws differently from the classic one.
  const drawn = (name: string) => { S.setTheme(name); const { ctx, colours } = recorder(); S.decor().floor(ctx, 320, 184, 40); return [...colours].sort().join(); };
  assert.notEqual(drawn('modern'), drawn('classic'));
});

test('each theme dresses the characters; the classic office keeps them as they are', () => {
  const S = load();
  /** Colours of every character, in every pose the scene uses. */
  const drawn = (name: string) => {
    S.setTheme(name);
    const { ctx, colours } = recorder();
    for (const dir of ['down', 'up', 'left', 'right']) {
      S.elephant(ctx, 40, 40, 'idle', 1000, { dir, moving: true });
      S.goldfish(ctx, 60, 40, '#4f8fe8', dir, true, false, 1000, 1);
      S.dunce(ctx, 80, 40, dir, true, false, 1000);
      S.dunceFallen(ctx, 100, 40, dir, 1000);
    }
    for (const mode of ['typing', 'sleep', 'happy']) S.elephant(ctx, 40, 40, mode, 1000);
    S.goldfish(ctx, 60, 40, '#4f8fe8', 'down', false, true, 1000, 0.5);
    S.dunce(ctx, 80, 40, 'down', false, true, 1000, true);
    assert.equal(ctx.globalAlpha, 1, `${name}: the alpha is restored`);
    return colours;
  };
  const classic = drawn('classic');
  for (const name of roomThemes) {
    const colours = drawn(name);
    assert.ok([...colours].some((c) => !classic.has(c)), `${name} draws a costume`);
    assert.ok(colours.has('#4f8fe8'), `${name}: the Goldfish keep their lens colour`);
  }
  // Back to the classic office: the costumes are gone.
  assert.deepEqual([...drawn('classic')].sort(), [...classic].sort());
});

test('each theme leaves its own report on the desks; the classic office keeps its envelope', () => {
  const S = load();
  const drawn = (name: string) => {
    S.setTheme(name);
    const { ctx, colours } = recorder();
    for (const read of [false, true]) for (const t of [0, 450, 2700]) S.envelope(ctx, 20, 20, read, t);
    assert.equal(ctx.globalAlpha, 1, name);
    return [...colours].sort().join();
  };
  const classic = drawn('classic');
  const seen = new Set([classic]);
  for (const name of roomThemes) {
    const own = drawn(name);
    assert.ok(!seen.has(own), `${name} draws its own report`);
    seen.add(own);
  }
  assert.equal(drawn('classic'), classic);
});

test('an unknown theme keeps the classic office and its colours', () => {
  const S = load();
  const rug = S.P.rug;
  S.setTheme('modern');
  assert.equal(S.setTheme('forest'), 'classic', 'a room moved to the theme pack is not built in');
  assert.equal(S.theme(), 'classic');
  assert.equal(S.P.rug, rug);
});
