// EGM Office room theme « modern » (Modern office): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Modern office: a bright open-plan office. White walls with a wide window band on a soft city
  // skyline (lit windows across the street at night), sage felt panels flanking a rimless
  // aquarium on its white cabinet, a light oak floor with only faint plank joints. White
  // sit-stand desks on graphite legs with a thin-bezel monitor (a soft glow while the reviewer
  // works), mesh chairs, pendant lamps, a light woven rug, potted plants in white and concrete
  // pots, a glass door. The Elephant is the team lead in a steel-blue blazer, the Goldfish wear
  // headphones around the neck, Willy keeps his cone (a sticky note stuck on it) and wears a
  // badge on a lanyard.
  const K = {
    oak: '#dcc8a6', joint: '#cdb793', skirting: '#c2aa84', aisle: '#e2d1b2', aisleEdge: '#cbb48f',
    wall: '#eeefec', ceiling: '#dcdfdc', base: '#d0d3cf', baseLine: '#bcc0bc',
    frame: '#3b424a', sky: '#a9d3ec', skyLow: '#cbe6f4', skyNight: '#0f1a33', skyLowNight: '#1b2846', cloud: '#f4fafd',
    towerA: '#a3b6c6', towerB: '#8fa5b8', towerC: '#b7c6d2', towerNightA: '#1d283c', towerNightB: '#172133', towerNightC: '#232f45',
    lit: '#f3d58a', sill: '#c9a87a', sillDark: '#a88a5e',
    sage: '#9bb59a', sageDark: '#83a083', sageLight: '#b2c8b0', terracotta: '#d9805a',
    white: '#f7f7f4', whiteShade: '#d9dad5', whiteEdge: '#bfc1bc', graphite: '#2f343a', graphiteLight: '#5a626b',
    glass: '#cfe9f2', glassEdge: '#9cc3d0', water: '#8fd0e6', waterTop: '#c6ecf7', sand: '#ecdcb6', sandDark: '#d7c294',
    leaf: '#4f9a5c', leafDark: '#2f7444', leafLight: '#79b97a', snake: '#5c8f4a', snakeEdge: '#cfc56c',
    concrete: '#b9b8b2', concreteDark: '#9e9d97',
    screen: '#cfe6f7', screenLine: '#7fb3e0', screenGlow: '#e4f2fc', screenOff: '#3a434e', keys: '#e6e6e2', keysLine: '#c4c6c4',
    mesh: '#4a525c', meshDot: '#5f6873', rugBody: '#ebe4d6', rugWeave: '#e1d8c6',
    doorGlass: '#bfdde8', doorShine: '#e6f4f9', alu: '#c9ccd0', aluDark: '#9aa0a6', bulbOff: '#dcd8cc',
  };

  /** Light oak planks, no grain: only faint joints. A lighter oak walkway runs to the door. */
  function modernFloor(ctx, w, h, top) {
    rect(ctx, 0, top, w, h - top, K.oak);
    for (let y = top; y < h; y += 8) {
      rect(ctx, 0, y + 7, w, 1, K.joint);
      const off = hash(5, y) % 48;
      for (let x = -off; x < w; x += 48) rect(ctx, x, y, 1, 7, K.joint);
    }
    rect(ctx, 0, top, w, 1, K.skirting);
    const mid = w / 2, from = top + 36;
    rect(ctx, mid - 10, from, 20, h - from, K.aisle);
    rect(ctx, mid - 11, from, 1, h - from, K.aisleEdge); rect(ctx, mid + 10, from, 1, h - from, K.aisleEdge);
  }

  /** A row of towers across the street, in one window; lit windows show at night. */
  function skyline(ctx, x0, x1, night) {
    const tones = night ? [mix(K.towerA, K.towerNightA, night), mix(K.towerB, K.towerNightB, night), mix(K.towerC, K.towerNightC, night)]
      : [K.towerA, K.towerB, K.towerC];
    let x = x0;
    for (let i = 0; x < x1; i += 1) {
      const r = hash(x0 + i, 41);
      const bw = Math.min(6 + (r % 9), x1 - x);
      const bh = 6 + ((r >>> 4) % 11);
      rect(ctx, x, 27 - bh, bw, bh, tones[i % 3]);
      if (night > 0.3) {
        ctx.globalAlpha = Math.min(1, (night - 0.3) * 1.6);
        for (let wy = 27 - bh + 2; wy < 26; wy += 3) {
          for (let wx = x + 1; wx < x + bw - 1; wx += 2) if (hash(wx, wy) % 3 === 0) rect(ctx, wx, wy, 1, 1, K.lit);
        }
        ctx.globalAlpha = 1;
      }
      x += bw + ((r >>> 9) % 2);
    }
  }

  /**
   * White wall, a band of tall windows on the city (sky and towers, lit windows after dark), sage
   * felt panels on either side of the aquarium, an oak sill and a light skirting.
   */
  function modernWall(ctx, w, height, night = 0) {
    rect(ctx, 0, 0, w, height, K.wall);
    rect(ctx, 0, 0, w, 3, K.ceiling);
    for (const [x0, x1] of [[8, 128], [192, 312]]) {
      rect(ctx, x0 - 1, 5, x1 - x0 + 2, 23, K.frame);
      rect(ctx, x0, 6, x1 - x0, 21, night ? mix(K.sky, K.skyNight, night) : K.sky);
      rect(ctx, x0, 15, x1 - x0, 12, night ? mix(K.skyLow, K.skyLowNight, night) : K.skyLow);
      if (night < 1) {
        ctx.globalAlpha = 1 - night;
        const cx = x0 + 12 + (hash(x0, 7) % 60);
        rect(ctx, cx, 9, 12, 2, K.cloud); rect(ctx, cx + 3, 8, 5, 1, K.cloud);
        ctx.globalAlpha = 1;
      }
      if (night > 0.5) {
        ctx.globalAlpha = (night - 0.5) * 2;
        for (let i = 0; i < 5; i += 1) rect(ctx, x0 + 2 + (hash(x0 + i, 3) % (x1 - x0 - 4)), 7 + (hash(i, x0) % 5), 1, 1, '#e8ecff');
        ctx.globalAlpha = 1;
      }
      skyline(ctx, x0, x1, night);
      for (let mx = x0 + 30; mx < x1; mx += 30) rect(ctx, mx, 6, 1, 21, K.frame);
      rect(ctx, x0 - 2, 27, x1 - x0 + 4, 2, K.sill); rect(ctx, x0 - 2, 29, x1 - x0 + 4, 1, K.sillDark);
    }
    // Felt panels beside the aquarium (x 140-180 stays free).
    for (const px of [130, 182]) {
      rect(ctx, px, 7, 8, 23, K.sage);
      rect(ctx, px, 7, 8, 1, K.sageLight);
      rect(ctx, px + 2, 8, 1, 22, K.sageDark); rect(ctx, px + 5, 8, 1, 22, K.sageDark);
    }
    rect(ctx, 0, height - 3, w, 3, K.base);
    rect(ctx, 0, height - 3, w, 1, K.baseLine);
  }

  /** A rimless glass tank on a white cabinet: light sand, a few plants, bubbles rising. */
  function modernAquarium(ctx, x, y, t) {
    rect(ctx, x - 1, y - 1, 42, 18, K.glassEdge);
    rect(ctx, x, y, 40, 16, K.water);
    rect(ctx, x, y, 40, 2, K.glass); rect(ctx, x, y + 2, 40, 1, K.waterTop);
    rect(ctx, x, y + 13, 40, 3, K.sand); rect(ctx, x + 22, y + 12, 7, 1, K.sand); rect(ctx, x + 4, y + 15, 30, 1, K.sandDark);
    rect(ctx, x + 24, y + 10, 4, 3, K.concreteDark); rect(ctx, x + 25, y + 10, 2, 1, K.concrete);
    rect(ctx, x + 5, y + 6, 2, 7, K.leaf); rect(ctx, x + 8, y + 4, 2, 9, K.leafDark); rect(ctx, x + 33, y + 8, 2, 5, K.leafLight);
    rect(ctx, x + 35, y + 6, 2, 7, K.leaf);
    S.swimmer(ctx, x + 16, y + 7, t);
    for (let k = 0; k < 2; k += 1) {
      const by = y + 11 - (Math.floor(t / 140 + k * 5) % 9);
      rect(ctx, x + 9 + k * 25, by, 1, 1, K.waterTop);
    }
    rect(ctx, x + 1, y + 1, 1, 6, K.cloud); // reflection on the glass
    // The cabinet.
    rect(ctx, x - 1, y + 17, 42, 5, K.whiteEdge);
    rect(ctx, x, y + 17, 40, 4, K.white);
    rect(ctx, x + 19, y + 18, 1, 3, K.whiteShade);
    rect(ctx, x + 16, y + 19, 2, 1, K.graphiteLight); rect(ctx, x + 22, y + 19, 2, 1, K.graphiteLight);
  }

  /** Plants vary by corner: monstera, snake plant, fiddle-leaf fig; white or concrete pots. */
  function modernPlant(ctx, x, y) {
    const kind = (x > 160 ? 1 : 0) + (y > 100 ? 2 : 0);
    const concrete = kind === 1 || kind === 2;
    const pot = concrete ? K.concrete : K.white, potShade = concrete ? K.concreteDark : K.whiteShade;
    if (kind === 1) {
      // Snake plant: upright blades with yellow edges.
      for (const [dx, top] of [[2, 3], [4, 0], [6, 2], [8, 4]]) {
        rect(ctx, x + dx, y + top, 2, 12 - top, K.snake); rect(ctx, x + dx, y + top, 1, 12 - top, K.snakeEdge);
      }
      rect(ctx, x + 5, y + 2, 1, 10, K.leafDark);
    } else if (kind === 2) {
      // Fiddle-leaf fig: a slim trunk, big leaves along it.
      rect(ctx, x + 5, y + 4, 1, 8, '#7a5a3c');
      for (const [dx, dy] of [[1, 3], [6, 1], [2, 7], [7, 5], [4, 0]]) {
        rect(ctx, x + dx, y + dy, 4, 3, K.leafDark); rect(ctx, x + dx + 1, y + dy, 2, 1, K.leaf);
      }
    } else {
      // Monstera: wide split leaves.
      rect(ctx, x + 1, y + 4, 5, 5, K.leaf); rect(ctx, x + 6, y + 2, 5, 5, K.leafDark); rect(ctx, x + 3, y, 5, 4, K.leafLight);
      rect(ctx, x, y + 7, 4, 3, K.leafDark); rect(ctx, x + 8, y + 6, 4, 4, K.leaf);
      rect(ctx, x + 2, y + 6, 2, 1, K.leafDark); rect(ctx, x + 8, y + 4, 2, 1, K.leaf); rect(ctx, x + 5, y + 1, 2, 1, K.leaf);
      rect(ctx, x + 5, y + 8, 1, 4, K.leafDark);
    }
    rect(ctx, x + 1, y + 11, 10, 8, potShade);
    rect(ctx, x + 2, y + 11, 8, 7, pot);
    rect(ctx, x + 2, y + 11, 8, 1, K.whiteEdge);
    rect(ctx, x + 2, y + 19, 8, 1, potShade);
  }

  /** A glass double door in a light aluminium frame. */
  function modernDoor(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, K.aluDark);
    rect(ctx, x - 1, y - 1, 26, 13, K.alu);
    rect(ctx, x, y, 11, 12, K.doorGlass); rect(ctx, x + 13, y, 11, 12, K.doorGlass);
    rect(ctx, x + 2, y + 6, 1, 4, K.doorShine); rect(ctx, x + 3, y + 3, 1, 4, K.doorShine); rect(ctx, x + 4, y + 1, 1, 3, K.doorShine);
    rect(ctx, x + 15, y + 6, 1, 4, K.doorShine); rect(ctx, x + 16, y + 3, 1, 4, K.doorShine);
    rect(ctx, x + 9, y + 3, 1, 6, K.graphite); rect(ctx, x + 14, y + 3, 1, 6, K.graphite);
  }

  /** A mesh office chair back, rounded, with a lumbar band. */
  function modernChair(ctx, x, y) {
    rect(ctx, x - 5, y - 15, 10, 1, K.graphite);
    rect(ctx, x - 6, y - 14, 12, 8, K.graphite);
    rect(ctx, x - 5, y - 14, 10, 7, K.mesh);
    for (let k = 0; k < 10; k += 2) rect(ctx, x - 5 + k, y - 13 + (k % 4 ? 1 : 0), 1, 1, K.meshDot);
    rect(ctx, x - 5, y - 10, 10, 1, K.graphiteLight);
  }

  /**
   * A white sit-stand desk on graphite legs: a thin-bezel monitor on the right (a soft glow while
   * the reviewer works), a keyboard, a terracotta mug and a notebook in the lens colour.
   */
  function modernDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, K.graphite);
    rect(ctx, x - 12, y + 11, 24, 2, K.sage); rect(ctx, x - 12, y + 13, 24, 1, K.sageDark);
    rect(ctx, x - 14, y - 1, 28, 12, K.whiteEdge);
    rect(ctx, x - 13, y, 26, 10, K.white);
    rect(ctx, x - 13, y + 9, 26, 1, K.whiteShade);
    // Monitor: soft glow behind, thin bezel, a slim stand.
    if (lit) {
      ctx.globalAlpha = 0.35;
      rect(ctx, x + 1, y - 10, 15, 11, K.screenGlow);
      ctx.globalAlpha = 1;
    }
    rect(ctx, x + 3, y - 8, 11, 8, K.graphite);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? K.screen : K.screenOff);
    if (lit) {
      const s = Math.floor(t / 400) % 3;
      rect(ctx, x + 5, y - 6, 6, 1, K.screenLine); rect(ctx, x + 5, y - 4, 3 + s, 1, K.screenLine);
      rect(ctx, x + 5, y - 2, 4, 1, K.terracotta);
    }
    rect(ctx, x + 8, y, 1, 2, K.graphiteLight); rect(ctx, x + 6, y + 2, 5, 1, K.graphiteLight);
    // Keyboard, mug and notebook.
    rect(ctx, x - 5, y + 4, 10, 3, K.keysLine);
    rect(ctx, x - 5, y + 4, 10, 2, K.keys);
    rect(ctx, x + 9, y + 3, 3, 3, K.terracotta); rect(ctx, x + 12, y + 4, 1, 1, K.terracotta); rect(ctx, x + 9, y + 3, 3, 1, '#6b4128');
    rect(ctx, x - 13, y + 2, 6, 5, accent);
    rect(ctx, x - 13, y + 6, 6, 1, K.white); rect(ctx, x - 9, y + 2, 1, 4, K.white);
  }

  /** A light woven rug with a thin sage border. */
  function modernRug(ctx, x, y, w, h) {
    rect(ctx, x, y, w, h, K.rugBody);
    for (let ry = y + 4; ry < y + h - 3; ry += 3) rect(ctx, x + 3, ry, w - 6, 1, K.rugWeave);
    rect(ctx, x + 2, y + 2, w - 4, 1, K.sage); rect(ctx, x + 2, y + h - 3, w - 4, 1, K.sage);
    rect(ctx, x + 2, y + 2, 1, h - 4, K.sage); rect(ctx, x + w - 3, y + 2, 1, h - 4, K.sage);
  }

  /** A pendant lamp: white dome with a brass cap on a thin cord; it takes the stage colour. */
  function modernLamp(ctx, x, light) {
    rect(ctx, x, 22, 1, 8, K.graphite);
    rect(ctx, x - 1, 29, 3, 1, '#c9a25a');
    rect(ctx, x - 3, 30, 7, 2, K.white); rect(ctx, x - 4, 32, 9, 2, K.white);
    rect(ctx, x - 4, 33, 9, 1, K.whiteEdge);
    rect(ctx, x - 2, 34, 5, 1, light ? light.color : K.bulbOff);
    if (!light) return;
    ctx.globalAlpha = 0.2 * light.strength;
    rect(ctx, x - 5, 35, 11, 3, light.color);
    ctx.globalAlpha = 0.08 * light.strength;
    rect(ctx, x - 9, 38, 19, 4, light.color);
    ctx.globalAlpha = 1;
  }

  // Costumes (same footprints as the classic characters).
  const V = {
    blazer: '#3f5a78', blazerDark: '#2f4560', shirt: '#f1f0ea', pocket: '#d9805a',
    phones: '#2f343a', cushion: '#9bb59a', strap: '#d9805a', badge: '#fbfbf8', note: '#f4d462', noteDark: '#d9b640',
    coffee: '#6b4128', spill: '#8a5a3a', cup: '#f4f1ea', noteBlue: '#a8d5e6',
  };

  /** The team lead: a steel-blue blazer over a white shirt, a terracotta pocket square. */
  function leadElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    const bob = mode === 'typing' ? Math.floor(t / 180) % 2 : 0;
    const step = walk?.moving ? Math.floor(t / 200) % 2 : 0;
    rect(ctx, x - 6, h + 4, 12, 7, V.blazer);
    if (walk) {
      rect(ctx, x - 7, h + 5 + step, 2, 3, V.blazer); rect(ctx, x + 5, h + 6 - step, 2, 3, V.blazer);
    }
    if (dir === 'up') {
      rect(ctx, x - 4, h + 3, 8, 1, V.blazerDark); rect(ctx, x, h + 6, 1, 5, V.blazerDark);
    } else {
      // Shirt and lapels, then the trunk and tusks in front of them.
      rect(ctx, x - 2, h + 4, 4, 2, V.shirt); rect(ctx, x - 1, h + 6, 2, 1, V.shirt);
      rect(ctx, x - 3, h + 4, 1, 3, V.blazerDark); rect(ctx, x + 2, h + 4, 1, 3, V.blazerDark);
      rect(ctx, x + 3, h + 6, 2, 1, V.pocket);
      rect(ctx, x, h + 8, 1, 1, V.blazerDark);
      rect(ctx, x - 1 + ex, h + 1, 2, 5 + bob, P.elephantShade);
      rect(ctx, x - 3 + ex, h + 2, 1, 2, P.tusk); rect(ctx, x + 2 + ex, h + 2, 1, 2, P.tusk);
    }
    // Seated, the hands rest on the desk, over the blazer.
    if (!walk) { rect(ctx, x - 7, h + 6 - bob, 3, 3, P.elephantShade); rect(ctx, x + 4, h + 6 - (1 - bob), 3, 3, P.elephantShade); }
  }

  /** A Goldfish at the office: headphones resting around the neck, over its lens-colour shirt. */
  function headphonesGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    if (dir === 'up') rect(ctx, x - 4, y, 8, 1, V.phones);
    else rect(ctx, x - 2, y + 1, 4, 1, V.phones);
    rect(ctx, x - 4, y, 2, 2, V.phones); rect(ctx, x + 2, y, 2, 2, V.phones);
    rect(ctx, x - 4, y, 1, 1, V.cushion); rect(ctx, x + 3, y, 1, 1, V.cushion);
    ctx.globalAlpha = 1;
  }

  /** Willy keeps his cone, a sticky note stuck on it, and wears a visitor badge on a lanyard. */
  function badgeDunce(ctx, x, y, dir, walking, seated, t, asleep = false) {
    C.dunce(ctx, x, y, dir, walking, seated, t, asleep);
    if (asleep) y += Math.floor(t / 1600) % 2;
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    if (dir === 'up') rect(ctx, x - 3, y, 6, 1, V.strap);
    else {
      // The cord makes a V from the collar to the badge.
      rect(ctx, x - 3, y, 1, 1, V.strap); rect(ctx, x - 2, y + 1, 1, 1, V.strap);
      rect(ctx, x + 2, y, 1, 1, V.strap); rect(ctx, x + 1, y + 1, 1, 1, V.strap);
      rect(ctx, x - 2, y + 2, 4, 3, V.badge); rect(ctx, x - 1, y + 2, 2, 1, V.strap); rect(ctx, x - 1, y + 4, 2, 1, '#9aa1a8');
    }
    rect(ctx, x - 2 + tilt, y - 13, 3, 2, V.note); rect(ctx, x - 2 + tilt, y - 12, 3, 1, V.noteDark);
  }

  /** Willy flat on the floor: his cone rolled off, his coffee spilt, sticky notes scattered. */
  function badgeDunceFallen(ctx, x, y, dir, t) {
    C.dunceFallen(ctx, x, y, dir, t);
    const at = mirrored(ctx, x, y, dir === 'left');
    at(-2, 5, 1, 2, V.strap); at(-4, 6, 3, 3, V.badge);
    at(13, 8, 2, 2, V.note);
    // The cup on its side past his feet, a puddle of coffee spreading from it.
    at(-21, 10, 7, 1, V.spill); at(-20, 11, 5, 1, V.spill);
    at(-19, 6, 5, 4, P.outline); at(-18, 7, 3, 2, V.cup); at(-15, 7, 1, 2, V.coffee);
    // Sticky notes on the floor around him.
    at(-8, 11, 2, 2, V.note); at(3, 11, 2, 2, V.noteBlue);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Modern office: a sage folder with a terracotta tab; read, it lies open and greyed. */
  function folder(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    if (read) {
      rect(ctx, x, top, 9, 6, INK);
      rect(ctx, x + 1, top + 1, 7, 4, '#c8ccc6');
      rect(ctx, x + 4, top + 1, 1, 4, '#a7ada5');
      rect(ctx, x + 5, top + 2, 2, 1, '#eceee9'); rect(ctx, x + 5, top + 3, 2, 1, '#eceee9');
      return;
    }
    rect(ctx, x + 1, top - 1, 4, 1, INK); rect(ctx, x + 2, top - 1, 2, 1, K.terracotta);
    rect(ctx, x, top, 9, 6, INK);
    rect(ctx, x + 1, top + 1, 7, 4, K.sage);
    rect(ctx, x + 2, top + 1, 5, 1, K.white);
    rect(ctx, x + 1, top + 2, 7, 1, K.sageLight);
    rect(ctx, x + 6, top + 3, 1, 1, K.terracotta);
    sparkle(ctx, x, top, t);
  }

  S.addTheme('modern', {
    floor: modernFloor, wall: modernWall, aquarium: modernAquarium, plant: modernPlant, door: modernDoor,
    chair: modernChair, desk: modernDesk, rug: modernRug, lamp: modernLamp, night: '#14203a',
    characters: { elephant: leadElephant, goldfish: headphonesGoldfish, dunce: badgeDunce, dunceFallen: badgeDunceFallen },
    envelope: folder,
  });
}());
