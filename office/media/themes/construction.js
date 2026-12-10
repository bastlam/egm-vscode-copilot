// EGM Office room theme « construction » (Construction site): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Construction site: behind the site hoarding, a concrete frame in scaffolding, a tower crane
  // lifting planks and the site cabin. Packed earth with a duckboard walkway to the gate, steel
  // site boxes with a plywood top for desks (a rugged laptop lights up while the reviewer works),
  // cable reels for chairs, caged work lamps, a blue tarp in front of the Elephant and a water
  // tote in its cage for the Goldfish. The Elephant is the foreman (white hard hat, vest), the
  // Goldfish wear a yellow hard hat and a vest of their lens colour, the dunce wears a traffic
  // cone (its cap).
  const K = {
    sky: '#a9d6ee', skyNight: '#141a3a',
    earthA: '#ad9670', earthB: '#a68f6a', gravel: '#94805f', gravelLight: '#c4b08c',
    board: '#8f6c44', boardDark: '#6e5232',
    concrete: '#b9b6ad', concreteDark: '#8f8c84', inside: '#7d838c', insideNight: '#262b36', rebar: '#8a5a3c',
    steel: '#6f7a88', plank: '#b08a55', plankDark: '#8a6a3e',
    yellow: '#e8b730', yellowDark: '#b88a1e', cable: '#2f343c',
    cabin: '#dcdad0', cabinDark: '#b4b2a8', glass: '#cfe6f2', glassLit: '#f3d58a',
    slate: '#4a5563', slateDark: '#353d48', slateLight: '#5f6b7b',
    ply: '#c9a872', plyLight: '#dbbd8a', plyDark: '#a88650', plyGrain: '#b8975f',
    laptop: '#2f343c', screen: '#7cc8e6', screenAlt: '#a6dcf0', screenOff: '#3b4652', bubble: '#8fd6a0',
    tarp: '#3f6e9e', tarpDark: '#335b84', tarpLight: '#5a88b6', grommet: '#c9ced6',
    tote: '#e4e6e2', water: '#7cc3dc', foam: '#e2f3fa', cage: '#8a929c',
    bulbOff: '#d9d2b8',
  };

  /** Packed earth with a little gravel; a duckboard walkway leads from the gate to the site. */
  function constructionFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const r = hash(x + 7, y + 1);
        rect(ctx, x, y, 8, 8, r % 3 === 0 ? K.earthB : K.earthA);
        // A few stones only: a calm ground, so the characters and the desks stand out.
        if (r % 5 === 0) rect(ctx, x + (r % 6), y + ((r >>> 3) % 6), 2, 1, K.gravel);
        if (r % 11 === 0) rect(ctx, x + ((r >>> 4) % 6), y + ((r >>> 7) % 6), 1, 1, K.gravelLight);
      }
    }
    const mid = w / 2;
    rect(ctx, mid - 11, top + 36, 1, h - top - 36, K.boardDark); rect(ctx, mid + 10, top + 36, 1, h - top - 36, K.boardDark);
    for (let y = top + 36; y < h; y += 4) {
      rect(ctx, mid - 10, y, 20, 3, K.board);
      rect(ctx, mid - 10, y + 3, 20, 1, K.boardDark);
      if (hash(6, y) % 3 === 0) rect(ctx, mid - 8 + (hash(7, y) % 15), y + 1, 1, 1, K.boardDark);
    }
  }

  /**
   * Over the hoarding (stars at night): a concrete frame wrapped in scaffolding on the left, a
   * tower crane lifting a bundle of planks on the right, the site cabin at its foot.
   */
  function constructionWall(ctx, w, height, night = 0) {
    const sky = night ? mix(K.sky, K.skyNight, night) : K.sky;
    rect(ctx, 0, 0, w, height, sky);
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 24; i += 1) rect(ctx, hash(i, 61) % w, 2 + (hash(i, 67) % 14), 1, 1, '#e8ecff');
      ctx.globalAlpha = 1;
    }
    // The concrete frame: open floors, columns, rebar sticking out of the top.
    const bx = 14, bw = 100;
    rect(ctx, bx, 8, bw, height - 14, night ? mix(K.inside, K.insideNight, night) : K.inside);
    for (let cx = bx; cx <= bx + bw - 3; cx += 24) {
      rect(ctx, cx, 8, 3, height - 14, K.concrete); rect(ctx, cx + 2, 8, 1, height - 14, K.concreteDark);
      rect(ctx, cx + 1, 4, 1, 4, K.rebar);
    }
    for (const sy of [8, 18, 28]) { rect(ctx, bx - 2, sy, bw + 4, 2, K.concrete); rect(ctx, bx - 2, sy + 2, bw + 4, 1, K.concreteDark); }
    // Scaffolding over its left half: standards, plank decks, a brace in each bay.
    for (const ly of [8, 18, 28]) { rect(ctx, 8, ly - 1, 52, 1, K.plank); rect(ctx, 8, ly, 52, 1, K.plankDark); }
    for (let sx = 8; sx <= 60; sx += 13) rect(ctx, sx, 4, 1, height - 10, K.steel);
    for (let bay = 0; bay < 4; bay += 1) {
      const x0 = 9 + bay * 13;
      for (let k = 0; k < 9; k += 1) rect(ctx, bay % 2 ? x0 + 11 - Math.round(k * 1.3) : x0 + Math.round(k * 1.3), 20 + k, 1, 1, K.steel);
    }
    // The tower crane: lattice mast, jib across the sky, counterweight, cab, a light on top.
    const cx = 250;
    rect(ctx, cx - 3, 4, 1, height - 10, K.yellow); rect(ctx, cx + 3, 4, 1, height - 10, K.yellow);
    for (let y = 6; y < height - 7; y += 4) {
      rect(ctx, cx - 3, y, 7, 1, K.yellowDark);
      for (let k = 0; k < 4; k += 1) rect(ctx, ((y - 6) / 4) % 2 ? cx - 2 + k : cx + 2 - k, y + k, 1, 1, K.yellowDark);
    }
    rect(ctx, 186, 4, 128, 1, K.yellow); rect(ctx, 186, 7, 128, 1, K.yellow);
    for (let x = 186; x < 314; x += 4) { rect(ctx, x, 5, 1, 1, K.yellowDark); rect(ctx, x + 1, 6, 1, 1, K.yellowDark); }
    rect(ctx, cx, 1, 1, 3, K.yellowDark);
    rect(ctx, cx, 0, 1, 1, night > 0.3 ? '#ff5a4a' : '#a83a30');
    rect(ctx, 298, 8, 12, 5, K.concrete); rect(ctx, 298, 10, 12, 1, K.concreteDark);
    rect(ctx, cx - 7, 8, 6, 5, K.cabin); rect(ctx, cx - 6, 9, 4, 2, night ? mix(K.glass, K.glassLit, night) : K.glass);
    // Trolley, cable and hook, a bundle of planks hanging from it.
    rect(ctx, 198, 8, 5, 1, K.slate); rect(ctx, 200, 9, 1, 11, K.cable);
    rect(ctx, 199, 20, 3, 2, K.yellow);
    rect(ctx, 197, 22, 1, 1, K.cable); rect(ctx, 203, 22, 1, 1, K.cable);
    rect(ctx, 194, 23, 13, 3, K.plank); rect(ctx, 194, 24, 13, 1, K.plankDark);
    // The site cabin, its windows lit at night.
    rect(ctx, 261, 18, 42, 2, K.slate);
    rect(ctx, 262, 20, 40, height - 26, K.cabin); rect(ctx, 262, height - 7, 40, 1, K.cabinDark);
    const pane = night ? mix(K.glass, K.glassLit, night) : K.glass;
    rect(ctx, 267, 23, 9, 5, K.slate); rect(ctx, 268, 24, 7, 3, pane);
    rect(ctx, 289, 23, 9, 5, K.slate); rect(ctx, 290, 24, 7, 3, pane);
    rect(ctx, 280, 23, 5, height - 29, K.slateLight);
    // The site hoarding: painted panels on a rail.
    rect(ctx, 0, height - 8, w, 8, K.slate);
    rect(ctx, 0, height - 8, w, 1, K.slateLight);
    for (let x = 0; x < w; x += 20) rect(ctx, x, height - 7, 1, 7, K.slateDark);
    rect(ctx, 0, height - 1, w, 1, K.slateDark);
  }

  /** A water tote in its steel cage on a pallet: the Goldfish's home. */
  function constructionTote(ctx, x, y, t) {
    rect(ctx, x + 17, y - 2, 6, 2, K.slate); // filler cap
    rect(ctx, x - 1, y - 1, 42, 19, K.cage);
    rect(ctx, x, y, 40, 17, K.tote);
    rect(ctx, x, y + 4, 40, 13, K.water);
    const ripple = Math.floor(t / 300) % 3;
    rect(ctx, x, y + 4, 40, 1, K.foam); rect(ctx, x + 6 + ripple * 2, y + 6, 6, 1, K.foam);
    S.swimmer(ctx, x + 16, y + 10, t);
    // The cage bars in front of the tote, the tap and the pallet.
    for (let i = 9; i < 40; i += 10) rect(ctx, x + i, y, 1, 17, K.cage);
    rect(ctx, x, y + 9, 40, 1, K.cage);
    rect(ctx, x + 18, y + 15, 4, 2, K.cable);
    rect(ctx, x - 1, y + 18, 42, 3, K.plank); rect(ctx, x - 1, y + 20, 42, 1, K.plankDark);
    for (let i = 0; i < 42; i += 10) rect(ctx, x - 1 + i, y + 19, 3, 1, K.plankDark);
  }

  /** A traffic cone in a corner of the site. */
  function constructionPlant(ctx, x, y) {
    const orange = '#e0702e';
    rect(ctx, x + 5, y + 4, 2, 2, orange);
    rect(ctx, x + 4, y + 6, 4, 3, orange);
    rect(ctx, x + 3, y + 9, 6, 4, orange);
    rect(ctx, x + 2, y + 13, 8, 4, orange);
    rect(ctx, x + 4, y + 8, 4, 1, '#f4f1ea'); rect(ctx, x + 3, y + 12, 6, 1, '#f4f1ea');
    rect(ctx, x + 2, y + 13, 1, 4, '#b8531c');
    rect(ctx, x, y + 17, 12, 2, K.cable);
  }

  /** The site gate: steel posts, a striped barrier above, the mesh leaves swung open. */
  function constructionDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 2, 3, 12, K.slate); rect(ctx, x + 24, y - 2, 3, 12, K.slate);
    for (let i = 0; i < 30; i += 4) rect(ctx, x - 3 + i, y - 5, Math.min(4, 30 - i), 3, (i / 4) % 2 ? K.slateDark : K.yellow);
    for (const gx of [x, x + 20]) {
      rect(ctx, gx, y, 4, 10, K.cage);
      for (let k = 1; k < 10; k += 2) rect(ctx, gx + 1, y + k, 2, 1, K.slateDark);
    }
  }

  /** A cable reel standing on its flange, seen from the front, behind the seated character. */
  function constructionChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, K.plank);
    rect(ctx, x - 5, y - 12, 10, 4, K.cable);
    rect(ctx, x - 5, y - 11, 10, 1, '#454b55');
    rect(ctx, x - 5, y - 14, 10, 1, K.plyLight);
  }

  /**
   * A steel site box with a plywood top, dark in front so it stands out on the earth: a rugged
   * laptop on the right (the office's monitor) lights up while the reviewer works, a spirit level
   * in front, a note marked with the lens colour.
   */
  function constructionDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, K.slate);
    rect(ctx, x - 14, y + 11, 28, 1, K.yellow); rect(ctx, x - 14, y + 13, 28, 1, K.slateDark);
    rect(ctx, x - 14, y, 28, 11, K.ply); rect(ctx, x - 14, y, 28, 1, K.plyLight); rect(ctx, x - 14, y + 10, 28, 1, K.plyDark);
    rect(ctx, x - 6, y + 8, 6, 1, K.plyGrain); rect(ctx, x + 4, y + 6, 7, 1, K.plyGrain);
    // Rugged laptop, yellow bumpers at the corners.
    rect(ctx, x + 3, y - 8, 11, 8, K.laptop);
    rect(ctx, x + 3, y - 8, 1, 1, K.yellow); rect(ctx, x + 13, y - 8, 1, 1, K.yellow);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? (Math.floor(t / 300) % 2 ? K.screen : K.screenAlt) : K.screenOff);
    if (lit) { rect(ctx, x + 5, y - 6, 5, 1, '#e8f4fa'); rect(ctx, x + 5, y - 4, 3, 1, '#e8f4fa'); }
    rect(ctx, x + 3, y, 11, 2, K.laptop);
    // Spirit level and the note.
    rect(ctx, x - 5, y + 4, 10, 1, K.yellow); rect(ctx, x - 5, y + 5, 10, 1, K.yellowDark); rect(ctx, x - 1, y + 4, 2, 1, K.bubble);
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** A blue tarp spread in front of the lead desk: grommets along its hem, one fold across. */
  function constructionRug(ctx, x, y, w, h) {
    rect(ctx, x + 1, y, w - 2, h, K.tarp); rect(ctx, x, y + 1, w, h - 2, K.tarp);
    rect(ctx, x + 2, y + Math.floor(h / 2), w - 4, 1, K.tarpDark);
    rect(ctx, x + 2, y + Math.floor(h / 2) - 1, w - 4, 1, K.tarpLight);
    for (let i = 3; i < w - 3; i += 7) { rect(ctx, x + i, y + 1, 1, 1, K.grommet); rect(ctx, x + i, y + h - 2, 1, 1, K.grommet); }
  }

  /** A work lamp in a wire cage on its cable; it takes the stage colour like the office lamps. */
  function constructionLamp(ctx, x, light) {
    rect(ctx, x, 24, 1, 6, K.cable);
    rect(ctx, x - 2, 30, 5, 1, K.steel);
    rect(ctx, x - 2, 31, 5, 4, light ? light.color : K.bulbOff);
    rect(ctx, x - 2, 31, 1, 4, K.steel); rect(ctx, x + 2, 31, 1, 4, K.steel); rect(ctx, x - 1, 35, 3, 1, K.steel);
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 36, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 39, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  // Costumes (same footprints as the classic characters).
  const V = {
    hat: '#f0c030', hatDark: '#c99a1e', hatLight: '#ffe27a', white: '#f2f0ea', whiteDark: '#c9c6bc',
    vest: '#e8c234', reflect: '#e6e9ec', cone: '#e0702e', coneBase: '#3a3d44', band: '#f4f1ea',
  };

  /** The foreman: white hard hat, a safety vest with a reflective band. */
  function foremanElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    const bob = mode === 'typing' ? Math.floor(t / 180) % 2 : 0;
    if (dir === 'up') {
      rect(ctx, x - 5, h + 4, 10, 7, V.vest); rect(ctx, x - 5, h + 8, 10, 1, V.reflect);
    } else {
      rect(ctx, x - 5, h + 4, 3, 7, V.vest); rect(ctx, x + 2, h + 4, 3, 7, V.vest);
      rect(ctx, x - 5, h + 8, 3, 1, V.reflect); rect(ctx, x + 2, h + 8, 3, 1, V.reflect);
      // The trunk and tusks stay in front of the vest.
      rect(ctx, x - 1 + ex, h + 1, 2, 5 + bob, P.elephantShade);
      rect(ctx, x - 3 + ex, h + 2, 1, 2, P.tusk); rect(ctx, x + 2 + ex, h + 2, 1, 2, P.tusk);
    }
    // Seated, the hands rest on the desk, over the vest.
    if (!walk) { rect(ctx, x - 7, h + 6 - bob, 3, 3, P.elephantShade); rect(ctx, x + 4, h + 6 - (1 - bob), 3, 3, P.elephantShade); }
    // White hard hat, its brim over the forehead.
    rect(ctx, x - 3, h - 12, 6, 1, V.white); rect(ctx, x - 4, h - 11, 8, 3, V.white);
    rect(ctx, x - 4, h - 9, 8, 1, V.whiteDark); rect(ctx, x - 6, h - 8, 12, 1, V.white);
    rect(ctx, x, h - 12, 1, 3, V.whiteDark);
  }

  /** A Goldfish on the site: a yellow hard hat, a vest of its lens colour with a reflective band. */
  function hardHatGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    rect(ctx, x - 4, y + 4, 8, 1, V.reflect);
    rect(ctx, x - 2, y - 13, 4, 1, V.hat); rect(ctx, x - 3, y - 12, 6, 3, V.hat);
    rect(ctx, x - 2, y - 12, 1, 1, V.hatLight);
    rect(ctx, x - 5, y - 9, 10, 1, V.hatDark);
    ctx.globalAlpha = 1;
  }

  /** Willy has put a traffic cone on his head (where his cap was), and a reflective band. */
  function coneDunce(ctx, x, y, dir, walking, seated, t, asleep = false) {
    C.dunce(ctx, x, y, dir, walking, seated, t, asleep);
    if (asleep) y += Math.floor(t / 1600) % 2;
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    rect(ctx, x - 4, y + 3, 8, 1, V.reflect);
    rect(ctx, x - 4, y - 10, 8, 2, V.coneBase);
    rect(ctx, x - 2 + tilt, y - 13, 4, 3, V.cone); rect(ctx, x - 1 + tilt, y - 16, 2, 3, V.cone); rect(ctx, x + tilt, y - 18, 1, 2, V.cone);
    rect(ctx, x - 2 + tilt, y - 12, 4, 1, V.band); rect(ctx, x - 1 + tilt, y - 15, 2, 1, V.band);
  }

  /** Willy flat on the ground, his cone rolled off beside him. */
  function coneDunceFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    const shirt = '#8fa3bf';
    at(-11, 6, 5, 2, P.pants); at(-11, 8, 5, 1, P.pants); at(-12, 6, 1, 3, P.shoe);
    at(-6, 5, 8, 5, shirt); at(-6, 7, 8, 1, V.reflect);
    at(2, 4, 7, 6, '#f1c9a5'); at(2, 4, 1, 6, '#d9a982');
    at(5, 5, 1, 1, P.eye); at(7, 7, 1, 1, P.eye); at(7, 5, 1, 1, P.eye); at(5, 7, 1, 1, P.eye); at(6, 6, 1, 1, P.eye);
    // The cone on its side, its tip rocking.
    const rock = Math.round(Math.sin(t / 200));
    at(11, 6, 2, 5, V.coneBase);
    at(13, 7, 3, 3, V.cone); at(14, 7, 1, 3, V.band);
    at(16, 8, 2, 2, V.cone); at(18, 8 + (rock > 0 ? 1 : 0), 1, 1, V.cone);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Construction site: a rolled blueprint with an orange band; read, it lies unrolled, greyed. */
  function blueprint(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    if (read) {
      rect(ctx, x, top, 9, 6, INK);
      rect(ctx, x + 1, top + 1, 7, 4, '#a9bcd0');
      rect(ctx, x + 2, top + 2, 4, 1, '#dce4ec'); rect(ctx, x + 2, top + 3, 1, 1, '#dce4ec'); rect(ctx, x + 5, top + 3, 1, 1, '#dce4ec');
      rect(ctx, x + 7, top + 1, 1, 4, '#8a9bb0'); // the edge still curling
      return;
    }
    rect(ctx, x, top + 1, 9, 5, INK);
    rect(ctx, x + 1, top + 2, 7, 3, '#3d6fb0');
    rect(ctx, x + 1, top + 2, 7, 1, '#6f9bd6');
    rect(ctx, x + 7, top + 2, 1, 3, '#e8eef6'); rect(ctx, x + 7, top + 3, 1, 1, '#3d6fb0'); // the paper's spiral at the end
    rect(ctx, x + 3, top + 1, 1, 5, '#e0702e'); // band
    sparkle(ctx, x, top, t);
  }

  S.addTheme('construction', {
    floor: constructionFloor, wall: constructionWall, aquarium: constructionTote, plant: constructionPlant, door: constructionDoor,
    chair: constructionChair, desk: constructionDesk, rug: constructionRug, lamp: constructionLamp, night: '#0c1222',
    characters: { elephant: foremanElephant, goldfish: hardHatGoldfish, dunce: coneDunce, dunceFallen: coneDunceFallen },
    envelope: blueprint,
  });
}());
