import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const media = join(import.meta.dirname, '..', 'media');
const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));

/** Loads sprites.js and themes.js as the webview does, in a sandbox with a window object. */
function load() {
  const window: Record<string, any> = {};
  for (const file of ['sprites.js', 'themes.js']) runInNewContext(readFileSync(join(media, file), 'utf8'), { window });
  return window.EGMSprites;
}

/** A canvas context that records the colours drawn. */
function recorder() {
  const colours = new Set<string>();
  const ctx = { globalAlpha: 1, set fillStyle(c: string) { colours.add(c); }, fillRect() {} };
  return { ctx, colours };
}

test('every room theme of the setting exists and draws every piece of decor', () => {
  const S = load();
  const names = pkg.contributes.configuration.properties['egmOffice.theme'].enum;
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
  // The forest really draws differently from the office.
  const drawn = (name: string) => { S.setTheme(name); const { ctx, colours } = recorder(); S.decor().floor(ctx, 320, 184, 40); return [...colours].sort().join(); };
  assert.notEqual(drawn('forest'), drawn('classic'));
});

test('an unknown theme keeps the classic office and its colours', () => {
  const S = load();
  const rug = S.P.rug;
  S.setTheme('forest');
  assert.equal(S.setTheme('spaceship'), 'classic');
  assert.equal(S.theme(), 'classic');
  assert.equal(S.P.rug, rug);
});
