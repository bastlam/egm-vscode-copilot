// Runs the panel's scene (media/sprites.js + media/scene.js) with a stub canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

function loadScene() {
  const ctx2d = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : () => {}),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const canvas = { width: 320, height: 184, style: {}, getContext: () => ctx2d, parentElement: { getBoundingClientRect: () => ({ width: 960 }) } };
  const window: Record<string, unknown> = { innerHeight: 900, addEventListener() {} };
  const sandbox = { window, performance: { now: () => 0 }, requestAnimationFrame: () => 0, Math, console };
  vm.createContext(sandbox);
  for (const file of ['sprites.js', 'scene.js']) {
    vm.runInContext(readFileSync(resolve(import.meta.dirname, '..', 'media', file), 'utf8'), sandbox);
  }
  const Scene = window.EGMScene as new (c: unknown) => {
    reset(): void; addMail(k: string): void; markRead(k: string): void;
    handle(e: Record<string, unknown>): void; mail: Map<string, { read: boolean }>;
    leadMail: { read: boolean } | null; markLeadRead(): void; leadAtPoint(x: number, y: number): boolean;
    asleep: boolean; update(t: number): void; dunce: { state: string; bubble: string | null };
    leadActivity(item: Record<string, unknown>, now?: number): void; leadDoing(): { what: string; text: string } | null;
    updateDoing(t: number): void; sheets: number; cup: { at: number } | null;
    fishActivity(item: Record<string, unknown>, now?: number): void; fishDoing(key: string): { what: string; text: string } | null;
    updateFishDoing(t: number): void; fish: Map<string, { state: string; bubble: string | null }>;
  };
  return new Scene(canvas);
}

test('a Goldfish at work shows what it does at its desk: held a while, thinking when stale, nothing once done', () => {
  const scene = loadScene();
  scene.handle({ type: 'run.start', resumed: false });
  scene.handle({ type: 'goldfish.start', id: '01-design_critic', key: 'design_critic', title: 'x', attempt: 1 });
  const fish = scene.fish.get('01-design_critic')!;
  fish.state = 'working'; // seated at its desk (the walk in is skipped)
  const tool = (name: string, text = '') => ({ who: 'goldfish', id: '01-design_critic', attempt: 1, kind: 'tool', tool: name, text });
  scene.fishActivity(tool('Read', 'file_path: docs/designs/a.md'), 0);
  scene.updateFishDoing(0);
  assert.equal(fish.bubble, 'read');
  assert.deepEqual({ ...scene.fishDoing('design_critic') }, { what: 'read', text: 'docs/designs/a.md' });
  scene.fishActivity(tool('WebFetch', 'url: https://example.org'), 1000);
  scene.updateFishDoing(1000);
  assert.equal(fish.bubble, 'read', 'held at least a while');
  scene.updateFishDoing(4000);
  assert.equal(fish.bubble, 'globe');
  scene.updateFishDoing(30_000);
  assert.equal(fish.bubble, 'thinking', 'no activity for a while: the usual thinking');
  assert.equal(scene.fishDoing('design_critic'), null);
  scene.fishActivity({ who: 'goldfish', id: 'unknown', kind: 'tool', tool: 'Read', text: 'x' }, 31_000);
  scene.handle({ type: 'goldfish.end', id: '01-design_critic', key: 'design_critic', status: 'completed', attempt: 1 });
  scene.updateFishDoing(32_000);
  assert.equal(fish.bubble, 'ok', 'its report done: the end bubble stays');
});

test('in its turn, the Elephant shows what it does: each posture held a while, gone at the end of the turn', () => {
  const scene = loadScene();
  scene.handle({ type: 'run.start', resumed: false });
  const tool = (name: string, text = '') => ({ who: 'lead', kind: 'tool', tool: name, text });
  scene.leadActivity(tool('Read', 'file_path: docs/a.md'), 0);
  assert.equal(scene.leadDoing(), null, 'not in a turn: nothing');
  scene.handle({ type: 'lead.turn.start', turn: 1 });
  scene.leadActivity(tool('Read', 'file_path: docs/a.md'), 0);
  assert.deepEqual({ ...scene.leadDoing() }, { what: 'read', text: 'docs/a.md' });
  scene.leadActivity(tool('Bash', 'command: npm test'), 1000);
  assert.equal(scene.leadDoing()?.what, 'read', 'held at least a while');
  scene.updateDoing(4000);
  assert.deepEqual({ ...scene.leadDoing() }, { what: 'command', text: 'npm test' });
  for (const [name, what] of [['WebSearch', 'web'], ['web_search', 'web'], ['str_replace_editor', 'write'], ['view', 'read'], ['shell', 'command'], ['TodoWrite', 'think']]) {
    scene.leadActivity(tool(name, 'x'), 100_000 + Math.random());
    scene.updateDoing(200_000);
    scene.leadActivity(tool(name, 'x'), 300_000);
    assert.equal(scene.leadDoing()?.what, what, name);
    scene.updateDoing(400_000);
  }
  scene.handle({ type: 'lead.turn.start', turn: 2 });
  scene.leadActivity({ who: 'lead', kind: 'thought', text: 'hmm' }, 0);
  assert.deepEqual({ ...scene.leadDoing() }, { what: 'think', text: '' });
  scene.updateDoing(25_000);
  assert.equal(scene.leadDoing(), null, 'no activity for a while: the usual thinking');
  scene.leadActivity(tool('Write', 'file_path: a.md'), 30_000);
  scene.handle({ type: 'lead.turn.end', turn: 2, end: 'done' });
  assert.equal(scene.leadDoing(), null, 'the turn is over');
});

test('the Elephant piles a sheet on its desk each time it writes, a few at most, until the next action', () => {
  const scene = loadScene();
  scene.handle({ type: 'run.start', resumed: false });
  scene.handle({ type: 'lead.turn.start', turn: 1 });
  for (let i = 0; i < 6; i += 1) scene.leadActivity({ who: 'lead', kind: 'tool', tool: 'Edit', text: 'a.md' }, i * 10_000);
  assert.equal(scene.sheets, 4);
  scene.handle({ type: 'run.start', resumed: false });
  assert.equal(scene.sheets, 0);
});

test('a finished report leaves an envelope that becomes read', () => {
  const scene = loadScene();
  scene.handle({ type: 'goldfish.end', id: '01-style', key: 'style', status: 'completed', attempt: 1 });
  scene.handle({ type: 'goldfish.end', id: '01-zoom_out', key: 'zoom_out', status: 'not run', attempt: 2 });
  assert.deepEqual([...scene.mail.keys()], ['style']);
  assert.equal(scene.mail.get('style')?.read, false);
  scene.markRead('style');
  assert.equal(scene.mail.get('style')?.read, true);
});

test('resuming keeps the envelopes of the replayed history; a new action clears them', () => {
  const scene = loadScene();
  // Panel on resume: reset, replay the history (envelopes), then the live resumed run.start.
  scene.reset();
  scene.addMail('style');
  scene.addMail('design_critic');
  scene.markRead('style');
  scene.handle({ type: 'run.start', resumed: true });
  assert.deepEqual([...scene.mail.keys()], ['style', 'design_critic']);
  assert.equal(scene.mail.get('style')?.read, true);
  scene.handle({ type: 'run.start', resumed: false });
  assert.equal(scene.mail.size, 0);
});

test('a document the Elephant writes leaves an envelope on the lead desk', () => {
  const scene = loadScene();
  assert.equal(scene.leadMail, null);
  scene.handle({ type: 'deliverable', path: 'docs/comprehension_report.md', turn: 3 });
  assert.equal(scene.leadMail?.read, false);
  scene.markLeadRead();
  assert.equal(scene.leadMail?.read, true);
  scene.handle({ type: 'deliverable', path: 'docs/synthesis.md', turn: 4 });
  assert.equal(scene.leadMail?.read, false, 'a new document seals the envelope again');
  assert.ok(scene.leadAtPoint(160, 60));
  assert.ok(!scene.leadAtPoint(48, 100));
  scene.handle({ type: 'run.start', resumed: true });
  assert.ok(scene.leadMail, 'kept on resume');
  scene.handle({ type: 'run.start', resumed: false });
  assert.equal(scene.leadMail, null);
});

test('the Elephant and the dunce sleep with no action, wake when one starts and doze off once it ends', () => {
  const scene = loadScene();
  assert.equal(scene.asleep, true, 'asleep before any action');
  scene.update(100);
  assert.equal(scene.dunce.state, 'sit');
  scene.handle({ type: 'run.start', model: 'auto', workflow: 'egm-review', resumed: false });
  assert.equal(scene.asleep, false);
  scene.handle({ type: 'run.end', status: 'stopped', turns: 1 }, 1000);
  scene.update(3000);
  assert.equal(scene.asleep, false, 'the outcome shows a moment first');
  scene.update(7000);
  assert.equal(scene.asleep, true);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const run = (scene: Any, from: number, to: number) => { for (let t = from; t <= to; t += 50) scene.update(t); };

test('only the latest wave leaves envelopes on the desks', () => {
  const scene: Any = loadScene();
  scene.handle({ type: 'run.start', resumed: false });
  scene.handle({ type: 'goldfish.start', id: '01-style', key: 'style', attempt: 1 });
  scene.handle({ type: 'goldfish.start', id: '01-zoom_out', key: 'zoom_out', attempt: 1 });
  run(scene, 0, 8000);
  scene.handle({ type: 'goldfish.end', id: '01-style', key: 'style', status: 'completed', attempt: 1 }, 8000);
  scene.handle({ type: 'goldfish.start', id: '01-zoom_out', key: 'zoom_out', attempt: 2 }, 8000);
  assert.deepEqual([...scene.mail.keys()], ['style'], 'a retry or a Goldfish still at work keeps the wave going');
  scene.handle({ type: 'goldfish.end', id: '01-zoom_out', key: 'zoom_out', status: 'completed', attempt: 2 }, 8000);
  assert.deepEqual([...scene.mail.keys()], ['style', 'zoom_out']);
  run(scene, 8050, 20000);
  scene.handle({ type: 'goldfish.start', id: '02-design_critic', key: 'design_critic', attempt: 1 });
  assert.equal(scene.mail.size, 0, 'a new wave: the earlier envelopes leave');
  // History of a resumed run: nobody at work, each wave start clears the one before.
  const replay: Any = loadScene();
  replay.waveStart({ id: '01-style', attempt: 1 }); replay.waveEnd({ id: '01-style' }); replay.addMail('style');
  replay.waveStart({ id: '02-comprehension', attempt: 1 }); replay.waveEnd({ id: '02-comprehension' }); replay.addMail('comprehension');
  assert.deepEqual([...replay.mail.keys()], ['comprehension']);
});

test('the dunce: a click seated sends it to a chair, walking makes it fall, three falls and it grumbles', () => {
  const scene: Any = loadScene();
  const d = scene.dunce;
  scene.update(100);
  assert.equal(d.sleeping, true, 'asleep with the office');
  assert.ok(scene.dunceAtPoint(d.x, d.y - 5));
  assert.equal(scene.pokeDunce(200), true);
  assert.equal(d.state, 'walk', 'woken up, it walks to a chair');
  assert.equal(scene.asleep, true, 'the office itself stays asleep');
  run(scene, 250, 640);
  assert.deepEqual([scene.dark, scene.night], [0, 1], 'the room is lit, the sky stays dark');
  assert.equal(scene.pokeDunce(650), true);
  assert.equal(d.state, 'fall');
  assert.equal(scene.pokeDunce(700), false, 'no click while on the floor');
  run(scene, 750, 2200);
  assert.equal(d.state, 'walk', 'back on its feet, walking on');
  scene.pokeDunce(2300); run(scene, 2350, 3800);
  scene.pokeDunce(3900); run(scene, 3950, 5400);
  assert.equal(d.state, 'grumble', 'the third fall in a row');
  assert.equal(d.bubble, 'grumble');
  run(scene, 5450, 8000);
  assert.equal(d.state, 'walk', 'then it walks on');
  // Lit until it sits, then it dozes off at once and the room darkens again.
  let t = 8050;
  for (; t < 90000 && d.state !== 'sit'; t += 50) { scene.update(t); if (d.state === 'walk') assert.equal(scene.dark, 0); }
  assert.equal(d.state, 'sit', 'it ends up on a chair');
  assert.equal(scene.asleep, true, 'the Elephant slept on');
  run(scene, t, t + 2000);
  assert.equal(scene.dark, 1, 'lights out');
  assert.equal(d.sleeping, true, 'and dozes off again while the office sleeps');
});

test('a reopened panel (events replayed at once, no animation) keeps only the latest wave on the desks', () => {
  const scene: Any = loadScene();
  const wave = (n: number, keys: string[]) => {
    for (const key of keys) scene.handle({ type: 'goldfish.start', id: `0${n}-${key}`, key, attempt: 1 }, 0);
    for (const key of keys) scene.handle({ type: 'goldfish.end', id: `0${n}-${key}`, key, status: 'completed', attempt: 1 }, 0);
  };
  scene.handle({ type: 'run.start', resumed: false }, 0);
  wave(1, ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'style']);
  wave(2, ['design_critic', 'structural', 'style']);
  assert.deepEqual([...scene.mail.keys()].sort(), ['design_critic', 'structural', 'style']);
  // A wave cut short by a stop does not keep the next one from clearing the desks.
  scene.handle({ type: 'goldfish.start', id: '03-style', key: 'style', attempt: 1 }, 0);
  scene.handle({ type: 'run.end', status: 'stopped', turns: 4 }, 0);
  scene.handle({ type: 'run.start', resumed: true }, 0);
  wave(4, ['comprehension']);
  assert.deepEqual([...scene.mail.keys()], ['comprehension']);
});

test('awake, the dunce chats with various bubbles but never "zzz"', () => {
  const scene: Any = loadScene();
  scene.handle({ type: 'run.start', resumed: false }, 0);
  const seen = new Set<string>();
  for (let t = 0; t <= 600_000; t += 50) {
    scene.update(t);
    if (scene.dunce.bubble) seen.add(scene.dunce.bubble);
    if (t % 1000 === 0) scene.draw(t); // every bubble kind can be drawn
  }
  assert.ok(!seen.has('zzz'), [...seen].join(', '));
  assert.ok(seen.size >= 6, `several kinds: ${[...seen].join(', ')}`);
  // Asleep it still says "zzz", and a click wakes it out of it.
  scene.handle({ type: 'run.end', status: 'done', turns: 1 }, 600_000);
  run(scene, 600_050, 640_000);
  assert.equal(scene.dunce.bubble === 'zzz' || scene.dunce.bubble === null, true);
});

test('the dunce does not keep showing the same bubble: varied reactions, never twice in a row', () => {
  const scene: Any = loadScene();
  scene.handle({ type: 'run.start', resumed: false }, 0);
  const shown: string[] = [];
  let last: string | null = null;
  for (let t = 0; t <= 1_200_000; t += 50) {
    // Goldfish come and go, taking its chair now and then.
    if (t % 40_000 === 0) scene.handle({ type: 'goldfish.start', id: `w${t}-structural`, key: 'structural', attempt: 1 }, t);
    if (t % 40_000 === 20_000) scene.handle({ type: 'goldfish.end', id: `w${t - 20_000}-structural`, key: 'structural', status: 'completed', attempt: 1 }, t);
    if (t % 30_000 === 0 && scene.dunce.state === 'sit') scene.pokeDunce(t);
    scene.update(t);
    const b = scene.dunce.bubble;
    if (b && b !== last) shown.push(b);
    last = b;
  }
  const sweat = shown.filter((b) => b === 'sweat').length;
  assert.ok(shown.length > 40, `enough bubbles: ${shown.length}`);
  assert.ok(sweat / shown.length < 0.2, `sweat ${sweat} of ${shown.length}`);
  assert.ok(new Set(shown).size >= 8, [...new Set(shown)].join(', '));
});

test('the Elephant strolls while the Goldfish work and hurries back to its desk when it has a turn', () => {
  const scene = loadScene() as unknown as {
    handle(e: Record<string, unknown>, now?: number): void; update(t: number): void; leadAtPoint(x: number, y: number): boolean;
    el: { state: string; x: number; y: number };
  };
  const seat = { x: scene.el.x, y: scene.el.y };
  const run = (from: number, to: number) => { for (let t = from; t <= to; t += 50) scene.update(t); };
  scene.handle({ type: 'run.start' }, 0);
  scene.handle({ type: 'lead.turn.start' }, 0);
  scene.handle({ type: 'goldfish.start', id: '01-style', key: 'style', attempt: 1 }, 0);
  run(0, 10_000);
  assert.equal(scene.el.state, 'seated', 'busy with its turn: it stays at the desk');
  scene.handle({ type: 'lead.turn.end', end: 'wait' }, 10_000);
  run(10_050, 13_000);
  assert.equal(scene.el.state, 'seated', 'it waits a little before getting up');
  run(13_050, 30_000);
  assert.notEqual(scene.el.state, 'seated', 'with the Goldfish at work, it gets up');
  assert.ok(scene.el.y > seat.y, 'it left the desk');
  assert.ok(scene.leadAtPoint(scene.el.x, scene.el.y), 'it can be clicked where it is');
  scene.handle({ type: 'lead.turn.start' }, 30_000);
  run(30_050, 45_000);
  assert.equal(scene.el.state, 'seated');
  assert.deepEqual({ x: scene.el.x, y: scene.el.y }, seat);
});

test('a question or the end of the action also brings the Elephant back; the night seats it at once', () => {
  const scene = loadScene() as unknown as {
    handle(e: Record<string, unknown>, now?: number): void; update(t: number): void; el: { state: string };
  };
  const run = (from: number, to: number) => { for (let t = from; t <= to; t += 50) scene.update(t); };
  scene.handle({ type: 'run.start' }, 0);
  scene.handle({ type: 'goldfish.start', id: '01-zoom_out', key: 'zoom_out', attempt: 1 }, 0);
  run(0, 20_000);
  assert.notEqual(scene.el.state, 'seated');
  scene.handle({ type: 'question', text: '?' }, 20_000);
  run(20_050, 35_000);
  assert.equal(scene.el.state, 'seated', 'a question: back to the desk');
  scene.handle({ type: 'answer' }, 35_000);
  scene.handle({ type: 'lead.turn.end', end: 'wait' }, 35_000);
  run(35_050, 55_000);
  assert.notEqual(scene.el.state, 'seated');
  scene.handle({ type: 'run.end', status: 'done' }, 55_000);
  run(55_050, 56_000);
  assert.notEqual(scene.el.state, 'seated', 'on its way back');
  run(56_050, 70_000);
  assert.equal(scene.el.state, 'seated');
});

test('asking the dunce for help: it stands by its chair with a « ? », thinks, has an idea, then sits back', () => {
  const scene: Any = loadScene();
  const d = scene.dunce;
  scene.handle({ type: 'run.start' });
  let t = 100;
  while (d.state !== 'sit' && t < 30_000) scene.update(t += 50);
  assert.equal(d.state, 'sit', 'woken up, it takes a chair');
  const seat = { x: d.x, y: d.y };
  scene.setHelper('open', t);
  const t0 = t;
  assert.equal(d.state, 'helping');
  assert.equal(scene.helper(), 'open');
  assert.equal(d.bubble, 'question');
  assert.notDeepEqual({ x: d.x, y: d.y }, seat, 'up beside its chair');
  run(scene, t0 + 50, t0 + 20_000);
  assert.equal(d.state, 'helping', 'it neither wanders nor sits down while helping');
  assert.equal(d.bubble, 'question');
  assert.equal(scene.pokeDunce(t0 + 20_050), false, 'no click game while helping');
  scene.setHelper('thinking', t0 + 20_100);
  assert.equal(d.bubble, 'thinking');
  scene.setHelper('answered', t0 + 21_000);
  assert.equal(d.bubble, 'idea');
  run(scene, t0 + 21_050, t0 + 23_000);
  assert.equal(d.bubble, 'question', 'the idea, then the « ? » again');
  scene.setHelper(null, t0 + 23_100);
  assert.equal(scene.helper(), null);
  assert.notEqual(d.state, 'helping');
});

test('a finished action ends with a party: its Goldfish and the dunce gather, confetti, then they leave and the office sleeps', () => {
  const scene = loadScene() as Any;
  const steps = (from: number, to: number) => { for (let t = from; t <= to; t += 50) { scene.update(t); scene.draw(t); } };
  scene.handle({ type: 'run.start' }, 0);
  for (const key of ['design_critic', 'structural', 'style']) scene.handle({ type: 'goldfish.start', id: `01-${key}`, key, attempt: 1 }, 100);
  steps(0, 8000);
  for (const key of ['design_critic', 'structural', 'style']) scene.handle({ type: 'goldfish.end', id: `01-${key}`, key, status: 'completed', attempt: 1 }, 8000);
  steps(8050, 9000);
  scene.handle({ type: 'run.end', status: 'done', turns: 4 }, 9000);
  assert.equal(scene.lead.bubble, 'cup', 'the trophy cup, then a party');
  steps(9050, 15_000);
  const guests = [...scene.fish.values()].filter((f: Any) => f.state === 'party');
  assert.deepEqual(guests.map((f: Any) => f.key).sort(), ['design_critic', 'structural', 'style'], 'the Goldfish of the action');
  assert.ok(guests.every((f: Any) => f.y === 80), 'lined up in front of the Elephant');
  assert.equal(scene.dunce.state, 'party');
  assert.ok(scene.confetti.length > 0);
  assert.equal(scene.asleep, false);
  steps(15_050, 25_000);
  assert.ok([...scene.fish.values()].every((f: Any) => f.state === 'gone'), 'the Goldfish left');
  assert.equal(scene.asleep, true);
  assert.notEqual(scene.dunce.state, 'party');
});

test('the seven lenses come when no Goldfish worked, seven at most otherwise; a reopened panel shows no party', () => {
  const scene = loadScene() as Any;
  scene.handle({ type: 'run.start' }, 0);
  scene.handle({ type: 'run.end', status: 'done', turns: 1 }, 1000);
  assert.equal(scene.fish.size, 7);
  const many = loadScene() as Any;
  many.handle({ type: 'run.start' }, 0);
  const all = ['zoom_out', 'inventive_catalyst', 'comprehension', 'design_critic', 'structural', 'style', 'implementation_readiness', 'codebase_details'];
  all.forEach((key, i) => many.handle({ type: 'goldfish.start', id: `0${i}-${key}`, key, attempt: 1 }, 100));
  many.handle({ type: 'run.end', status: 'done', turns: 9 }, 1000);
  const keys = [...many.fish.values()].filter((f: Any) => f.party).map((f: Any) => f.key);
  assert.equal(keys.length, 7, 'seven at most');
  assert.ok(!keys.includes('zoom_out'), 'the latest seven: the first one stays out');
  const reopened = loadScene() as Any;
  reopened.handle({ type: 'run.start' }, 0);
  reopened.handle({ type: 'run.end', status: 'done', turns: 1 }, 1000, { restoring: true });
  assert.equal(reopened.fish.size, 0);
  assert.equal(reopened.party, null);
  assert.equal(reopened.lead.bubble, 'cup');
});

test('the coffee: the dunce brings one at a random moment, the Elephant drinks it later, then another comes', () => {
  const scene = loadScene() as Any;
  scene.handle({ type: 'run.start', resumed: false });
  scene.handle({ type: 'lead.turn.start', turn: 1 });
  let t = 0;
  const runUntil = (done: () => boolean, max: number) => { const end = t + max; for (; t <= end && !done(); t += 50) scene.update(t); return done(); };
  const delivered: number[] = [];
  for (let round = 0; round < 2; round += 1) {
    assert.ok(runUntil(() => scene.dunce.coffee === true, 125000), 'the dunce gets up with a coffee within the random wait');
    assert.ok(t >= (delivered.length ? delivered[delivered.length - 1] : 0) + 30000 - 1, 'not before 30 s of work');
    assert.equal(scene.dunce.bubble, 'coffee');
    assert.ok(runUntil(() => !!scene.cup, 30000), 'the cup is put on the desk');
    delivered.push(t);
    assert.equal(scene.dunce.coffee, false, 'it goes back to a chair');
    assert.ok(runUntil(() => !!scene.cup?.sip, 95000), 'the Elephant drinks it a random while later');
    assert.equal(scene.dunce.coffee, false, 'no second cup while one is on the desk');
    assert.ok(runUntil(() => scene.cup === null, 3000), 'drunk: the cup is gone');
  }
});
