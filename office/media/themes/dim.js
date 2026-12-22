// EGM Office room theme « dim » (Dim office): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Dim office: the same office late in the evening, kept soft and dark to rest the eyes during
  // long sessions with a dark editor theme. A deep blue-grey wall over a walnut wainscot, a
  // softly lit bookshelf, calm abstract prints and two windows on a dusk sky (stars at night); a
  // plain charcoal carpet with a warm runner to the door; walnut desks whose monitors glow a dim
  // amber beside a small desk lamp. Muted sage, amber and mauve accents, no bright whites: only
  // the characters, the lens colours and the reports stand out.
  const K = {
    wall: '#2c3a42', wallTop: '#253139', wainscot: '#2e2925', rail: '#3d352f', trim: '#1f1c19',
    frame: '#1f2a30', sill: '#3d352f',
    dusk: ['#3c4769', '#56557a', '#795f7c', '#9a7570'], duskNight: ['#11152a', '#151a30', '#191d33', '#1d2135'],
    hill: '#262a38', hillNight: '#0d1019', star: '#cfd4e6', moon: '#d9d3b8',
    shelf: '#3e322a', shelfBack: '#222c33', shelfLight: '#8a7350',
    books: ['#6f8a74', '#8a6f8f', '#a88a5e', '#5e7a8a', '#7a5a52', '#8c877c'],
    mat: '#36434a', printSun: '#b08a5e', printHill: '#5f7d68', printMauve: '#7d6680',
    carpet: '#363940', seam: '#313339', runner: '#3d3734', runnerEdge: '#47403b',
    tank: '#2a221d', tankLid: '#3e322a', water: '#3d686d', waterTop: '#5a8a8a', waterGlow: '#8fc0b8',
    gravel: '#4a433b', gravelLight: '#5e564c', weed: '#4f7a5a', weedDark: '#3c6148', stone: '#3a3b42', fizz: '#a8cfcc',
    pot: '#3a4350', potRim: '#4a5462', potDark: '#2c333d', leaf: '#3e6b4f', leafDark: '#2d5139', leafLight: '#557f60',
    fairy: '#d9b36a', fairyRose: '#c98f7a',
    door: '#3e2f25', doorPanel: '#47372b', doorFrame: '#241d19', knob: '#b89a6a', doorLight: '#a88458',
    chairBack: '#4e4258', chairTop: '#5f5269', chairTuft: '#3e3446', chairEdge: '#1a1d24',
    deskTop: '#5a4536', deskLight: '#6b5443', deskFront: '#3a2d24', deskEdge: '#2c221b',
    bezel: '#1b1f26', screen: '#97805c', screenAlt: '#a08862', screenLine: '#cdb98e', screenOff: '#262b33',
    keys: '#3a3e47', keysLight: '#4c515b', lampBody: '#2a2e36', lampShade: '#3a3f47', bulbOn: '#e8c98a', bulbOff: '#4a4640',
    pool: '#e0b878', pageEdge: '#d6ccb8', mug: '#8a6f8f', tea: '#6b5038',
    rug: '#3b3647', rugInner: '#403a4d', rugEdge: '#4d475c',
    cord: '#1c252b', shade: '#3a3f47', shadeTop: '#4a4f58',
  };

  /** A plain charcoal carpet, only faint seams between its broad strips; a warm runner leads to the door. */
  function dimFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 16) {
      rect(ctx, 0, y, w, 15, K.carpet);
      rect(ctx, 0, y + 15, w, 1, K.seam);
      for (let x = ((y - top) / 16) % 2 ? 24 : 0; x < w; x += 48) rect(ctx, x + 47, y, 1, 15, K.seam);
    }
    const mid = w / 2;
    rect(ctx, mid - 11, top + 36, 22, h - top - 36, K.runnerEdge);
    rect(ctx, mid - 10, top + 36, 20, h - top - 36, K.runner);
  }

  /** A window on the dusk sky: soft bands, dark hills; at night a deep sky with stars (and a moon). */
  function duskWindow(ctx, x, w, night, moon) {
    rect(ctx, x - 1, 7, w + 2, 22, K.frame);
    for (let i = 0; i < 4; i += 1) rect(ctx, x, 8 + i * 5, w, 5, night ? mix(K.dusk[i], K.duskNight[i], night) : K.dusk[i]);
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 6; i += 1) rect(ctx, x + 1 + (hash(x, i) % (w - 2)), 9 + (hash(i, x) % 12), 1, 1, K.star);
      if (moon) { rect(ctx, x + 4, 10, 4, 4, K.moon); rect(ctx, x + 6, 10, 2, 2, K.duskNight[0]); }
      ctx.globalAlpha = 1;
    }
    const hill = night ? mix(K.hill, K.hillNight, night) : K.hill;
    for (let i = 0; i < w; i += 4) rect(ctx, x + i, 24 - (hash(x + i, 3) % 3), Math.min(4, w - i), 4 + (hash(x + i, 3) % 3), hill);
    rect(ctx, x + Math.floor(w / 2), 8, 1, 20, K.frame);
    rect(ctx, x - 2, 28, w + 4, 2, K.sill);
  }

  /**
   * Deep blue-grey wall over a walnut wainscot: a window, a bookshelf lit by a warm strip, the
   * aquarium's place, two abstract prints, another window. No t: the wall stays still.
   */
  function dimWall(ctx, w, height, night = 0) {
    rect(ctx, 0, 0, w, height, K.wall);
    rect(ctx, 0, 0, w, 5, K.wallTop);
    rect(ctx, 0, height - 8, w, 8, K.wainscot);
    rect(ctx, 0, height - 8, w, 1, K.rail);
    rect(ctx, 0, height - 1, w, 1, K.trim);
    duskWindow(ctx, 14, 34, night, true);
    duskWindow(ctx, 272, 34, night, false);
    // The bookshelf: three shelves of muted spines, a warm strip light under the top.
    const bx = 66, bw = 58;
    rect(ctx, bx - 2, 6, bw + 4, 26, K.shelf);
    rect(ctx, bx, 8, bw, 22, K.shelfBack);
    ctx.globalAlpha = 0.16;
    rect(ctx, bx, 9, bw, 6, K.shelfLight);
    ctx.globalAlpha = 1;
    rect(ctx, bx, 8, bw, 1, K.shelfLight);
    for (const sy of [15, 22, 29]) {
      rect(ctx, bx, sy, bw, 1, K.shelf);
      for (let x = bx + 1; x < bx + bw - 2;) {
        const r = hash(x, sy);
        const bwid = 2 + (r % 2);
        if (r % 7 === 0) { x += 4; continue; } // a gap on the shelf
        const bh = 4 + ((r >>> 3) % 3);
        rect(ctx, x, sy - bh, bwid, bh, K.books[(r >>> 5) % K.books.length]);
        x += bwid + ((r >>> 8) % 3 === 0 ? 1 : 0);
      }
    }
    // Two calm prints: a low sun over a hill, and three soft bars.
    rect(ctx, 190, 9, 28, 18, K.shelf); rect(ctx, 192, 11, 24, 14, K.mat);
    rect(ctx, 200, 13, 6, 5, K.printSun); rect(ctx, 199, 14, 8, 3, K.printSun);
    rect(ctx, 192, 19, 24, 6, K.printHill); rect(ctx, 196, 18, 12, 1, K.printHill);
    rect(ctx, 226, 8, 16, 22, K.shelf); rect(ctx, 228, 10, 12, 18, K.mat);
    rect(ctx, 230, 12, 8, 4, K.printMauve); rect(ctx, 230, 17, 8, 4, K.printSun); rect(ctx, 230, 22, 8, 4, K.printHill);
  }

  /** A dark-framed tank glowing a soft teal: gravel, weeds, a stone, slow bubbles. */
  function dimAquarium(ctx, x, y, t) {
    rect(ctx, x - 2, y - 3, 44, 1, K.tankLid);
    rect(ctx, x - 2, y - 2, 44, 25, K.tank);
    rect(ctx, x, y, 40, 20, K.water);
    rect(ctx, x, y, 40, 2, K.waterTop);
    ctx.globalAlpha = 0.1;
    rect(ctx, x + 3, y + 2, 34, 13, K.waterGlow);
    ctx.globalAlpha = 1;
    rect(ctx, x, y + 16, 40, 4, K.gravel);
    for (let i = 0; i < 8; i += 1) rect(ctx, x + 1 + (hash(i, 17) % 38), y + 17 + (hash(17, i) % 3), 1, 1, K.gravelLight);
    rect(ctx, x + 5, y + 9, 2, 7, K.weed); rect(ctx, x + 8, y + 6, 2, 10, K.weedDark);
    rect(ctx, x + 31, y + 10, 2, 6, K.weed); rect(ctx, x + 34, y + 12, 2, 4, K.weedDark);
    rect(ctx, x + 23, y + 13, 6, 3, K.stone);
    for (let i = 0; i < 3; i += 1) rect(ctx, x + 26 + (i % 2), y + 13 - (Math.floor(t / 260 + i * 5) % 12), 1, 1, K.fizz);
    S.swimmer(ctx, x + 14, y + 8, t);
  }

  /** A leafy plant in a dark ceramic pot; the top-right one wears a string of fairy lights. */
  function dimPlant(ctx, x, y) {
    rect(ctx, x + 2, y + 11, 8, 7, K.pot); rect(ctx, x + 1, y + 10, 10, 2, K.potRim);
    rect(ctx, x + 3, y + 17, 6, 1, K.potDark); rect(ctx, x + 8, y + 12, 1, 5, K.potDark);
    rect(ctx, x + 4, y + 2, 4, 8, K.leaf);
    rect(ctx, x + 1, y + 4, 4, 3, K.leafDark); rect(ctx, x, y + 6, 3, 3, K.leaf);
    rect(ctx, x + 7, y + 3, 4, 3, K.leafDark); rect(ctx, x + 8, y + 6, 4, 3, K.leaf);
    rect(ctx, x + 2, y + 7, 3, 3, K.leafLight); rect(ctx, x + 5, y, 2, 3, K.leafLight);
    rect(ctx, x + 6, y + 4, 1, 6, K.leafDark);
    if (x > 160 && y < 100) {
      for (const [dx, dy, c] of [[1, 5, K.fairy], [4, 3, K.fairyRose], [7, 4, K.fairy], [10, 6, K.fairyRose], [3, 8, K.fairy], [9, 9, K.fairy]]) rect(ctx, x + dx, y + dy, 1, 1, c);
    }
  }

  /** A dark wooden door, two panels, a thin warm light underneath. */
  function dimDoor(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, K.doorFrame);
    rect(ctx, x, y, 24, 12, K.door);
    rect(ctx, x + 11, y, 2, 12, K.doorFrame);
    rect(ctx, x + 2, y + 2, 7, 6, K.doorPanel); rect(ctx, x + 15, y + 2, 7, 6, K.doorPanel);
    rect(ctx, x + 9, y + 4, 1, 2, K.knob); rect(ctx, x + 14, y + 4, 1, 2, K.knob);
    rect(ctx, x, y + 9, 24, 1, K.doorLight);
  }

  /** An upholstered chair back in soft mauve, two buttons. */
  function dimChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, K.chairEdge);
    rect(ctx, x - 5, y - 14, 10, 8, K.chairBack);
    rect(ctx, x - 5, y - 14, 10, 1, K.chairTop);
    rect(ctx, x - 3, y - 11, 1, 1, K.chairTuft); rect(ctx, x + 2, y - 11, 1, 1, K.chairTuft);
  }

  /**
   * A walnut desk: the monitor glows a dim amber while someone works, a small desk lamp casts a
   * warm pool on the left, a notebook bound in the lens colour, a mug of tea.
   */
  function dimDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, K.deskFront);
    rect(ctx, x - 14, y + 13, 28, 1, K.deskEdge);
    rect(ctx, x - 14, y, 28, 11, K.deskTop);
    rect(ctx, x - 14, y, 28, 1, K.deskLight);
    rect(ctx, x - 14, y + 10, 28, 1, K.deskEdge);
    if (lit) {
      ctx.globalAlpha = 0.18;
      rect(ctx, x - 14, y + 1, 11, 8, K.pool);
      ctx.globalAlpha = 1;
    }
    // Monitor on the right side, so the person behind the desk stays visible.
    rect(ctx, x + 3, y - 8, 11, 8, K.bezel);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? (Math.floor(t / 400) % 2 ? K.screen : K.screenAlt) : K.screenOff);
    if (lit) { rect(ctx, x + 5, y - 6, 5, 1, K.screenLine); rect(ctx, x + 5, y - 4, 3, 1, K.screenLine); }
    rect(ctx, x + 7, y, 3, 1, K.bezel);
    // Keyboard, mug of tea.
    rect(ctx, x - 5, y + 3, 10, 3, K.keys); rect(ctx, x - 4, y + 4, 8, 1, K.keysLight);
    rect(ctx, x + 7, y + 3, 3, 3, K.mug); rect(ctx, x + 7, y + 3, 3, 1, K.tea); rect(ctx, x + 10, y + 4, 1, 1, K.mug);
    // Desk lamp on the left, its bulb on while the desk is in use.
    rect(ctx, x - 12, y - 4, 1, 5, K.lampBody); rect(ctx, x - 13, y, 4, 1, K.lampBody);
    rect(ctx, x - 13, y - 6, 4, 2, K.lampShade);
    rect(ctx, x - 12, y - 4, 2, 1, lit ? K.bulbOn : K.bulbOff);
    // The notebook bound in the lens colour.
    rect(ctx, x - 13, y + 2, 6, 5, accent);
    rect(ctx, x - 13, y + 6, 6, 1, K.pageEdge);
    rect(ctx, x - 11, y + 2, 1, 4, K.deskEdge);
  }

  /** A plain muted plum rug with a soft border, in front of the lead desk. */
  function dimRug(ctx, x, y, w, h) {
    rect(ctx, x, y, w, h, K.rugEdge);
    rect(ctx, x + 1, y + 1, w - 2, h - 2, K.rug);
    rect(ctx, x + 3, y + 3, w - 6, h - 6, K.rugInner);
  }

  /** A low pendant lamp, dome shade; it takes the stage colour with a soft glow. */
  function dimLamp(ctx, x, light) {
    rect(ctx, x, 24, 1, 6, K.cord);
    rect(ctx, x - 3, 30, 6, 1, K.shadeTop);
    rect(ctx, x - 5, 31, 10, 2, K.shade);
    rect(ctx, x - 2, 33, 4, 2, light ? light.color : K.bulbOff);
    if (!light) return;
    ctx.globalAlpha = 0.18 * light.strength;
    rect(ctx, x - 7, 35, 14, 3, light.color);
    ctx.globalAlpha = 0.08 * light.strength;
    rect(ctx, x - 11, 38, 22, 4, light.color);
    ctx.globalAlpha = 1;
  }

  // Costumes (same footprints as the classic characters).
  // A cosy evening: the Elephant in a sage knit cardigan, the Goldfish in a mauve beanie and an
  // amber scarf, Willy in a striped knitted stocking cap over his cone.
  const V = {
    knit: '#7e957f', knitDark: '#667d68', button: '#d8c8a2',
    beanie: '#9a7f9e', beanieRib: '#836a88', pompom: '#d6c6d2', scarf: '#c29a62', scarfDark: '#a2804f',
    cap: '#a8798a', capStripe: '#d2b48a', capRib: '#8d6474', capPompom: '#e6d8c8',
    cup: '#d9cfc0', tea: '#8a6a44', puddle: '#6e5539',
  };

  /** The Elephant in an open knit cardigan; trunk, tusks and seated hands stay in front of it. */
  function cardiganElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    const bob = mode === 'typing' ? Math.floor(t / 180) % 2 : 0;
    const step = walk?.moving ? Math.floor(t / 200) % 2 : 0;
    if (dir === 'up') {
      rect(ctx, x - 6, h + 3, 12, 8, V.knit);
      rect(ctx, x - 6, h + 5, 12, 1, V.knitDark); rect(ctx, x - 6, h + 8, 12, 1, V.knitDark);
    } else {
      rect(ctx, x - 6, h + 3, 4, 8, V.knit); rect(ctx, x + 2, h + 3, 4, 8, V.knit);
      rect(ctx, x - 6, h + 10, 4, 1, V.knitDark); rect(ctx, x + 2, h + 10, 4, 1, V.knitDark);
      rect(ctx, x - 3, h + 3, 1, 7, V.knitDark); rect(ctx, x + 2, h + 3, 1, 7, V.knitDark);
      rect(ctx, x - 3, h + 5, 1, 1, V.button); rect(ctx, x - 3, h + 8, 1, 1, V.button);
      // The trunk and tusks stay in front of the cardigan.
      rect(ctx, x - 1 + ex, h + 1, 2, 5 + bob, P.elephantShade);
      rect(ctx, x - 3 + ex, h + 2, 1, 2, P.tusk); rect(ctx, x + 2 + ex, h + 2, 1, 2, P.tusk);
    }
    if (walk) {
      // Knit sleeves over the swinging arms, the hands showing below.
      rect(ctx, x - 7, h + 5 + step, 2, 3, V.knit); rect(ctx, x + 5, h + 6 - step, 2, 3, V.knit);
    } else {
      // Seated, the hands rest on the desk, over the cardigan, a cuff above each.
      rect(ctx, x - 7, h + 5 - bob, 3, 1, V.knitDark); rect(ctx, x + 4, h + 5 - (1 - bob), 3, 1, V.knitDark);
      rect(ctx, x - 7, h + 6 - bob, 3, 3, P.elephantShade); rect(ctx, x + 4, h + 6 - (1 - bob), 3, 3, P.elephantShade);
    }
  }

  /** A Goldfish in a mauve beanie (over its top fin) and an amber scarf; the lens shirt shows. */
  function cosyGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    rect(ctx, x - 3, y - 12, 6, 1, V.beanie); rect(ctx, x - 4, y - 11, 8, 2, V.beanie);
    rect(ctx, x - 4, y - 9, 8, 1, V.beanieRib);
    rect(ctx, x - 1, y - 14, 2, 2, V.pompom);
    rect(ctx, x - 5, y - 1, 10, 1, V.scarf);
    if (dir !== 'up') rect(ctx, dir === 'left' ? x + 1 : x - 3, y, 2, 3, V.scarfDark);
    ctx.globalAlpha = 1;
  }

  /** Willy in a striped knitted stocking cap that hides his paper cone at every tilt. */
  function knitCapDunce(ctx, x, y, dir, walking, seated, t, asleep = false) {
    C.dunce(ctx, x, y, dir, walking, seated, t, asleep);
    if (asleep) y += Math.floor(t / 1600) % 2;
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    rect(ctx, x - 5, y - 10, 10, 2, V.capRib);
    for (let k = 0; k < 10; k += 2) rect(ctx, x - 5 + k, y - 10, 1, 2, V.cap);
    rect(ctx, x - 3 + tilt, y - 13, 6, 3, V.cap);
    rect(ctx, x - 2 + tilt, y - 16, 4, 3, V.capStripe);
    rect(ctx, x - 1 + tilt, y - 18, 3, 2, V.cap);
    // The tip flops over to one side, its pompom hanging.
    rect(ctx, x + tilt, y - 19, 3, 1, V.cap);
    rect(ctx, x + 3 + tilt, y - 19, 2, 2, V.capPompom);
  }

  /** Willy flat on the carpet, his knit cap off beside him and his tea spilled. */
  function knitCapDunceFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    const shirt = '#8fa3bf';
    at(-11, 6, 5, 2, P.pants); at(-11, 8, 5, 1, P.pants); at(-12, 6, 1, 3, P.shoe);
    at(-6, 5, 8, 5, shirt); at(-6, 7, 8, 1, '#7a8fad');
    at(2, 4, 7, 6, '#f1c9a5'); at(2, 4, 1, 6, '#d9a982');
    at(5, 5, 1, 1, P.eye); at(7, 7, 1, 1, P.eye); at(7, 5, 1, 1, P.eye); at(5, 7, 1, 1, P.eye); at(6, 6, 1, 1, P.eye);
    // The cap on its side, its pompom rocking.
    const rock = Math.round(Math.sin(t / 200));
    at(10, 6, 2, 5, V.capRib);
    at(12, 7, 3, 3, V.cap); at(15, 8, 2, 2, V.capStripe); at(17, 8, 1, 2, V.cap);
    at(18, 8 + (rock > 0 ? 1 : 0), 2, 2, V.capPompom);
    // The tea cup tipped over, a puddle spreading from it.
    at(21, 7, 3, 4, V.cup); at(20, 8, 1, 2, V.cup); at(24, 8, 1, 2, V.tea);
    at(25, 9, 5, 2, V.puddle); at(26, 8, 3, 1, V.puddle);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Dim office: a lavender letter with a sage seal; read, it lies open and greyed. */
  function softLetter(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    rect(ctx, x, top, 9, 6, INK);
    if (read) {
      rect(ctx, x + 1, top + 1, 7, 4, '#8e8a96');
      rect(ctx, x + 2, top + 2, 4, 1, '#b2aeb8'); rect(ctx, x + 2, top + 3, 3, 1, '#b2aeb8');
      rect(ctx, x + 7, top + 1, 1, 1, '#6e6a76'); // a corner folded down
      return;
    }
    rect(ctx, x + 1, top + 1, 7, 4, '#c4b6d6');
    rect(ctx, x + 1, top + 1, 1, 1, '#9c8cb4'); rect(ctx, x + 2, top + 2, 1, 1, '#9c8cb4');
    rect(ctx, x + 7, top + 1, 1, 1, '#9c8cb4'); rect(ctx, x + 6, top + 2, 1, 1, '#9c8cb4');
    rect(ctx, x + 3, top + 3, 3, 1, '#7fa88a'); rect(ctx, x + 4, top + 2, 1, 2, '#7fa88a');
    sparkle(ctx, x, top, t);
  }

  S.addTheme('dim', {
    floor: dimFloor, wall: dimWall, aquarium: dimAquarium, plant: dimPlant, door: dimDoor,
    chair: dimChair, desk: dimDesk, rug: dimRug, lamp: dimLamp, night: '#0a0d16',
    characters: { elephant: cardiganElephant, goldfish: cosyGoldfish, dunce: knitCapDunce, dunceFallen: knitCapDunceFallen },
    envelope: softLetter,
  });
}());
