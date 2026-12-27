// The vector drawing of the offices (media/vector*.js) over the scene, with stub canvases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const media = join(import.meta.dirname, '..', 'media');
const source = (file: string) => readFileSync(join(media, file), 'utf8');
/** The vector rooms besides the classic office: one per file of media/themes/vector/, as the extension loads them. */
const vectorFiles = readdirSync(join(media, 'themes', 'vector')).filter((f) => f.endsWith('.js')).sort();

/** A canvas whose context counts what is drawn, and checks that every number given to it is one. */
function stubCanvas() {
  const counts: Record<string, number> = {};
  const canvas: Record<string, any> = {
    width: 320, height: 184, clientWidth: 640, clientHeight: 368, offsetLeft: 8, offsetTop: 8, style: {}, hidden: false, counts,
    classes: new Set<string>(), attributes: {} as Record<string, string>,
    setAttribute(name: string, value: string) { this.attributes[name] = value; },
    classList: { toggle: (name: string, on: boolean) => { if (on) canvas.classes.add(name); else canvas.classes.delete(name); } },
    parentElement: { getBoundingClientRect: () => ({ width: 960 }) },
    after(node: unknown) { canvas.next = node; },
  };
  const ctx: Record<string | symbol, any> = new Proxy({ canvas, globalAlpha: 1 } as Record<string | symbol, any>, {
    get(target, key) {
      if (key in target) return target[key];
      if (String(key).startsWith('create')) return () => ({ addColorStop() {} });
      return (...args: unknown[]) => {
        counts[String(key)] = (counts[String(key)] ?? 0) + 1;
        for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${String(key)}(${args.join(', ')})`);
      };
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  canvas.getContext = () => ctx;
  return canvas;
}

function load() {
  const errors: unknown[] = [];
  const window: Record<string, any> = { innerHeight: 900, devicePixelRatio: 2, addEventListener() {} };
  const made: Record<string, any>[] = [];
  const sandbox = {
    window, performance: { now: () => 0 }, requestAnimationFrame: () => 0, Math, console: { error: (...args: unknown[]) => errors.push(args) },
    Path2D: class { constructor(d: string) { assert.doesNotMatch(d, /NaN|undefined/); } },
    document: { createElement: () => { const c = stubCanvas(); made.push(c); return c; }, querySelector: () => null },
  };
  vm.createContext(sandbox);
  for (const file of ['sprites.js', 'themes/kit.js', 'themes/modern.js', 'themes/dim.js', 'scene.js', 'vector-sprites.js', ...vectorFiles.map((f) => `themes/vector/${f}`), 'vector.js']) vm.runInContext(source(file), sandbox);
  const base = stubCanvas();
  const icon = stubCanvas();
  const scene = new window.EGMScene(base);
  const vector = window.EGMVector.attach(scene, base, icon);
  return { window, S: window.EGMSprites, V: window.EGMVectorSprites, scene, base, icon, vector, overlay: vector.canvas, errors };
}
const drawn = (canvas: Record<string, any>) => Object.values(canvas.counts as Record<string, number>).reduce((a, b) => a + b, 0);

test('pixel art until vector is asked for; vector covers the scene, whose canvas keeps its size and the clicks', () => {
  const { scene, base, overlay, vector } = load();
  const pixelDraw = scene.draw;
  scene.draw(100);
  assert.equal(overlay.hidden, true);
  assert.equal(drawn(overlay), 0);
  vector.use(true);
  scene.draw(100);
  assert.equal(overlay.hidden, false);
  assert.ok(base.classes.has('covered'));
  assert.deepEqual([overlay.width, overlay.height], [1280, 736], 'real pixels of the screen');
  assert.deepEqual([base.width, base.height], [320, 184]);
  vector.use(false);
  assert.equal(scene.draw, pixelDraw);
  assert.equal(overlay.hidden, true);
  assert.ok(!base.classes.has('covered'));
});

test('the three offices have a vector room, drawn anew when the theme changes', () => {
  const { S, V, scene, vector } = load();
  assert.deepEqual(Object.keys(V.THEMES).sort(), ['classic', 'dim', 'modern']);
  vector.use(true);
  const floors: string[] = [];
  for (const [name, room] of Object.entries(V.THEMES) as [string, any][]) {
    const { floor } = room;
    room.floor = (...args: unknown[]) => { floors.push(name); floor(...args); };
    // Its own drawings, not those of the classic office.
    if (name !== 'classic') for (const part of ['wall', 'rug', 'plant', 'aquarium', 'lamp', 'chair', 'desk', 'envelope']) assert.notEqual(room[part], V.THEMES.classic[part], `${name}: ${part}`);
  }
  for (const name of ['classic', 'classic', 'modern', 'dim']) { S.setTheme(name); scene.draw(100); }
  assert.deepEqual(floors, ['classic', 'classic', 'modern', 'modern', 'dim', 'dim'], 'day and night, once per theme');
});

test('one file per room in media/themes/vector/, named after its pixel theme; the preview loads them all', () => {
  const { S, V } = load();
  const rooms = vectorFiles.map((f) => f.replace(/\.js$/, ''));
  assert.deepEqual(Object.keys(V.THEMES).sort(), ['classic', ...rooms].sort());
  const preview = readFileSync(join(media, '..', 'dev', 'preview.html'), 'utf8');
  for (const name of rooms) {
    assert.ok(S.THEMES[name], `${name}: the pixel theme exists`);
    assert.ok(preview.includes(`../media/themes/vector/${name}.js`), `dev/preview.html loads themes/vector/${name}.js`);
  }
});

test('another theme stays in pixel art, the classic office is vector again after it', () => {
  const { S, scene, overlay, vector } = load();
  S.addTheme('other', {});
  vector.use(true);
  S.setTheme('other');
  scene.draw(100);
  assert.equal(overlay.hidden, true);
  assert.equal(drawn(overlay), 0);
  S.setTheme('classic');
  scene.draw(200);
  assert.equal(overlay.hidden, false);
  assert.ok(drawn(overlay) > 0);
});

test('drawing reads the scene and never changes it', () => {
  const { scene, vector } = load();
  vector.use(true);
  scene.handle({ type: 'run.start' });
  for (const [i, key] of ['zoom_out', 'style', 'structural'].entries()) scene.handle({ type: 'goldfish.start', id: `0${i}`, key, attempt: 1 });
  scene.advance(4000);
  const state = () => JSON.stringify([[...scene.fish.values()], scene.dunce, scene.lead, scene.el, scene.cup, scene.confetti, [...scene.mail]]);
  const before = state();
  scene.draw(4000);
  scene.draw(9000);
  assert.equal(state(), before);
});

for (const theme of ['classic', 'modern', 'dim']) test(`every character, pose and effect draws without an error: ${theme}`, () => {
  const { S, scene, overlay, vector, errors } = load();
  S.setTheme(theme);
  vector.use(true);
  const dunce = { x: 100, y: 100, st: null, path: [] };
  for (const mode of ['idle', 'typing', 'waiting', 'happy', 'upset', 'sleep']) { scene.asleep = false; scene.lead.mode = mode; scene.draw(500); }
  for (const state of ['stand', 'walk', 'fall', 'grumble', 'helping', 'serve', 'party']) {
    for (const dir of ['up', 'down', 'left', 'right']) {
      Object.assign(scene.dunce, dunce, { state, dir, coffee: state === 'walk' });
      Object.assign(scene.el, { state: 'walk', dir, x: 160, y: 80 });
      scene.fish.set('a', { state: 'walk-in', dir, x: 50, y: 80, key: 'style', alpha: 0.5, st: {} });
      scene.fish.set('b', { state: 'party', phase: 3, bubble: 'heart', x: 80, y: 80, key: 'unknown_lens', alpha: 1, st: {} });
      scene.draw(700);
    }
  }
  Object.assign(scene, { sheets: 4, leadMail: { read: true }, cup: { sip: 5 }, night: 0.5, dark: 0.5, light: { waiting: true } });
  scene.confetti = [{ x: 3, y: 4, color: '#ffffff', spin: 9 }];
  scene.mail.set('style', { read: false }).set('zoom_out', { read: true });
  scene.draw(900);
  assert.deepEqual(errors, []);
  assert.equal(overlay.hidden, false);
  assert.equal(S.theme(), theme);
});

test('walking follows the clock, and Willy shakes with anger after too many falls', () => {
  const { V, scene, vector } = load();
  vector.use(true);
  const { goldfish, dunce } = V;
  const steps: number[] = [];
  const angry: { x: number; pose: string }[] = [];
  V.goldfish = (...args: unknown[]) => { steps.push(args[7] as number); goldfish(...args); };
  V.dunce = (...args: unknown[]) => { angry.push({ x: args[1] as number, pose: JSON.stringify(args[7]) }); dunce(...args); };
  scene.fish.set('a', { state: 'walk-in', dir: 'left', x: 50, y: 80, key: 'style', alpha: 1, st: {} });
  Object.assign(scene.dunce, { state: 'grumble', dir: 'down', x: 100, y: 100 });
  scene.draw(500);
  scene.draw(560);
  assert.deepEqual(steps, [500, 560]);
  assert.notEqual(angry[0].x, angry[1].x);
  assert.equal(angry[0].pose, '{"angry":true}');
});

test('every bubble of the pixel art has its vector drawing', () => {
  const { V } = load();
  const kinds = new Set([...source('sprites.js').matchAll(/kind === '(\w+)'\) \{/g)].map((m) => m[1]));
  assert.ok(kinds.size > 20);
  assert.deepEqual([...kinds].filter((kind) => !V.ICONS[kind]), []);
});

test('a drawing that fails goes back to pixel art, and the scene goes on', () => {
  const { V, scene, overlay, vector, errors } = load();
  V.THEMES.classic.aquarium = () => { throw new Error('no'); };
  vector.use(true);
  scene.draw(100);
  assert.equal(errors.length, 1);
  assert.equal(vector.isOn(), false);
  assert.equal(overlay.hidden, true);
  scene.draw(200);
  assert.equal(errors.length, 1);
});

test('the status icon is vector for a theme that has a vector room', () => {
  const { S, icon, vector } = load();
  S.addTheme('other', {});
  const shapes = () => { icon.counts.fill = 0; S.goldfish(icon.getContext(), 11, 19, '#4f8fe8', 'down', false, true, 0, 1); return icon.counts.fill; };
  assert.equal(shapes(), 0);
  vector.use(true);
  assert.ok(shapes() > 0);
  assert.deepEqual([icon.width, icon.height], [288, 240]);
  assert.equal(vector.drawsIcon(), true);
  S.setTheme('other');
  assert.equal(shapes(), 0);
  assert.equal(vector.drawsIcon(), false);
  vector.use(false);
  assert.deepEqual([icon.width, icon.height], [36, 30]);
});

test('a costume that fails in the status icon goes back to pixel art, and the icon goes on', () => {
  const { S, V, scene, icon, vector, errors } = load();
  const willy = () => S.dunce(icon.getContext(), 11, 18, 'down', false, false, 0);
  V.THEMES.classic.wear = { dunce: { draw: () => { throw new Error('no'); } } };
  vector.use(true);
  icon.counts.fillRect = 0;
  willy();
  assert.equal(errors.length, 1);
  assert.equal(vector.isOn(), false);
  assert.ok(icon.counts.fillRect > 0, 'drawn in pixel art at once');
  assert.deepEqual([icon.width, icon.height], [36, 30]);
  willy();
  scene.draw(100);
  assert.equal(errors.length, 1);
});
