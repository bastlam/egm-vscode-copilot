// EGM Office room theme « farwest » (Far West): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Far West: the dusty main street of a frontier town. Behind the wooden fence, red mesas and
  // saguaros under the desert sky (the sun by day, the moon and stars at night); wagon ruts in
  // the dirt lead to the saloon's swinging doors. Plank tables with an oil lamp that lights up
  // while the reviewer works, hay bales for chairs, a cowhide in front of the Elephant, hanging
  // lanterns, saguaros in the corners and a horse trough for the Goldfish. The Elephant is the
  // sheriff (hat and star), the Goldfish are cowhands (hat, neckerchief, boots), the dunce is a
  // little burro wearing its paper cone.
  const W = {
    skyTop: '#7fbfe3', skyMid: '#a9d4e6', skyLow: '#f1d9a6', skyNight: '#141a3a', sun: '#fff1a8', sunEdge: '#f7c95c', moon: '#f4f1d0', star: '#e8ecff',
    mesa: '#c0643a', mesaShade: '#97482a', mesaFar: '#d98d5c', mesaTop: '#d4774a', ground: '#d6a86a',
    sand: '#d8b277', sandDark: '#c39a5e', sandLight: '#e6c78f', pebble: '#9c7a4c', rut: '#b98e55', rutDark: '#a67c47', tumble: '#a88a52',
    wood: '#8a5a34', woodLight: '#a8743f', woodDark: '#5e3b20', woodDeep: '#432816',
    cactus: '#4f8f4a', cactusDark: '#3a6e38', cactusLight: '#78b36a', flower: '#e86f8f', rock: '#9a8a78',
    hay: '#dcc06a', hayDark: '#b99a3f', hayLight: '#eed68a', twine: '#8a5a34',
    iron: '#4a4a52', ironLight: '#6e6e78', glassOff: '#56606a', glassLit: '#ffd77a', flame: '#ff9f2e', flameHot: '#fff3b0', glow: '#ffcf6a',
    hide: '#f2ede2', hideSpot: '#4a3426', hideSpot2: '#7a5236', hideEdge: '#c9bfae',
    trough: '#7a5232', troughDark: '#553620', water: '#74c7ec', waterLight: '#cfeffa',
    hat: '#7a4f2c', hatShade: '#5c3a1f', hatBand: '#2b1d12', cowHat: '#c79a5e', cowHatShade: '#a57a44', cowBand: '#6b4426',
    star: '#f2c94c', starShine: '#fff1a8', red: '#c0392b', redDark: '#8f2a20', boot: '#5a3620', spur: '#d9d4c7', belt: '#3a2416', buckle: '#e0b45a',
    burro: '#9a8f86', burroDark: '#6f655e', burroLight: '#c9c0b6', muzzle: '#e2d9cc', hoof: '#3a302a', earIn: '#d9a0a8',
  };

  /** The dirt street: sand with pebbles and tufts, two wagon ruts down to the saloon's doors. */
  function westFloor(ctx, w, h, top) {
    rect(ctx, 0, top, w, h - top, W.sand);
    for (let y = top; y < h; y += 6) {
      for (let x = 0; x < w; x += 8) {
        const n = hash(x, y);
        const px = x + (n % 7);
        const py = y + ((n >>> 3) % 5);
        if (n % 5 === 0) rect(ctx, px, py, 2, 1, W.sandDark);
        else if (n % 5 === 1) rect(ctx, px, py, 1, 1, W.pebble);
        else if (n % 5 === 2) rect(ctx, px, py, 3, 1, W.sandLight);
      }
    }
    // Wagon ruts, a little wavy, from the fence down to the doors.
    for (let y = top; y < h; y += 4) {
      const sway = (hash(7, y) % 3) - 1;
      rect(ctx, 150 + sway, y, 3, 4, W.rut); rect(ctx, 150 + sway, y + 3, 3, 1, W.rutDark);
      rect(ctx, 167 - sway, y, 3, 4, W.rut); rect(ctx, 167 - sway, y + 3, 3, 1, W.rutDark);
    }
    // A few dry tufts, away from the desks' lanes.
    for (const [tx, ty] of [[24, 70], [92, 132], [230, 80], [300, 128], [70, 170], [250, 170]]) {
      rect(ctx, tx, ty, 1, 2, W.tumble); rect(ctx, tx + 2, ty - 1, 1, 3, W.tumble); rect(ctx, tx + 4, ty, 1, 2, W.tumble); rect(ctx, tx, ty + 2, 5, 1, W.sandDark);
    }
  }

  /** A saguaro's silhouette on the horizon (decor of the wall only). */
  function farCactus(ctx, x, y, color) {
    rect(ctx, x, y, 2, 10, color);
    rect(ctx, x - 3, y + 3, 1, 4, color); rect(ctx, x - 3, y + 6, 3, 1, color);
    rect(ctx, x + 3, y + 2, 1, 4, color); rect(ctx, x + 2, y + 5, 2, 1, color);
  }

  /** The desert behind the fence: sky in bands, sun or moon and stars, mesas, saguaros, the fence. */
  function westWall(ctx, w, height, night = 0) {
    const sky = (c) => (night ? mix(c, W.skyNight, night) : c);
    rect(ctx, 0, 0, w, 7, sky(W.skyTop)); rect(ctx, 0, 7, w, 6, sky(W.skyMid)); rect(ctx, 0, 13, w, 17, sky(W.skyLow));
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 28; i += 1) rect(ctx, hash(i, 131) % w, 1 + (hash(i, 137) % 12), 1, 1, W.star);
      rect(ctx, 262, 3, 6, 6, W.moon); rect(ctx, 265, 3, 3, 3, sky(W.skyTop));
      ctx.globalAlpha = 1;
    }
    if (night < 0.5) {
      ctx.globalAlpha = 1 - night * 2;
      rect(ctx, 261, 2, 8, 8, W.sunEdge); rect(ctx, 262, 3, 6, 6, W.sun);
      ctx.globalAlpha = 1;
    }
    // Mesas: a far, pale one, then nearer red ones, flat-topped, with a shaded side.
    const far = night ? mix(W.mesaFar, W.skyNight, night * 0.7) : W.mesaFar;
    const near = night ? mix(W.mesa, W.skyNight, night * 0.65) : W.mesa;
    const shade = night ? mix(W.mesaShade, W.skyNight, night * 0.65) : W.mesaShade;
    const top = night ? mix(W.mesaTop, W.skyNight, night * 0.65) : W.mesaTop;
    rect(ctx, 0, 18, 136, 12, far); rect(ctx, 24, 15, 60, 3, far); rect(ctx, 184, 19, 136, 11, far); rect(ctx, 236, 16, 50, 3, far);
    rect(ctx, 8, 14, 46, 16, near); rect(ctx, 8, 14, 46, 1, top); rect(ctx, 44, 14, 10, 16, shade);
    rect(ctx, 100, 17, 24, 13, near); rect(ctx, 100, 17, 24, 1, top); rect(ctx, 118, 17, 6, 13, shade);
    rect(ctx, 196, 12, 30, 18, near); rect(ctx, 196, 12, 30, 1, top); rect(ctx, 218, 12, 8, 18, shade); rect(ctx, 192, 22, 4, 8, near);
    rect(ctx, 286, 16, 34, 14, near); rect(ctx, 286, 16, 34, 1, top); rect(ctx, 286, 16, 5, 14, shade);
    const cactus = night ? mix(W.cactusDark, W.skyNight, night * 0.6) : W.cactusDark;
    farCactus(ctx, 72, 20, cactus); farCactus(ctx, 252, 19, cactus); farCactus(ctx, 132, 22, cactus);
    // The ground behind the fence, then the fence: posts and two rails.
    rect(ctx, 0, 28, w, height - 28, night ? mix(W.ground, W.skyNight, night * 0.5) : W.ground);
    rect(ctx, 0, 31, w, 2, W.woodLight); rect(ctx, 0, 33, w, 1, W.woodDark);
    rect(ctx, 0, 36, w, 2, W.woodLight); rect(ctx, 0, 38, w, 1, W.woodDark);
    for (let x = 4; x < w; x += 18) { rect(ctx, x, 29, 3, height - 29, W.wood); rect(ctx, x, 29, 3, 1, W.woodLight); rect(ctx, x + 2, 30, 1, height - 30, W.woodDark); }
    rect(ctx, 0, height - 1, w, 1, W.woodDeep);
  }

  /** A wooden horse trough on two legs, water to the brim: the Goldfish's home, one swimming in it. */
  function westTrough(ctx, x, y, t) {
    rect(ctx, x + 3, y + 18, 3, 4, W.troughDark); rect(ctx, x + 34, y + 18, 3, 4, W.troughDark);
    rect(ctx, x, y + 6, 40, 13, W.troughDark);
    rect(ctx, x + 1, y + 7, 38, 11, W.trough);
    for (let i = 4; i < 38; i += 9) rect(ctx, x + 1, y + 7 + (i % 3), 38, 1, W.woodLight);
    rect(ctx, x + 1, y + 11, 38, 1, W.troughDark); rect(ctx, x + 1, y + 15, 38, 1, W.troughDark);
    rect(ctx, x + 2, y + 9, 2, 2, W.iron); rect(ctx, x + 36, y + 9, 2, 2, W.iron); rect(ctx, x + 2, y + 14, 2, 2, W.iron); rect(ctx, x + 36, y + 14, 2, 2, W.iron);
    rect(ctx, x + 2, y + 3, 36, 4, W.water); rect(ctx, x + 2, y + 3, 36, 1, W.waterLight);
    rect(ctx, x, y + 2, 2, 5, W.troughDark); rect(ctx, x + 38, y + 2, 2, 5, W.troughDark);
    S.swimmer(ctx, x + 16, y + 3, t);
  }

  /** A saguaro in the corner, on a few rocks, with a pink flower. */
  function westPlant(ctx, x, y) {
    rect(ctx, x, y + 17, 12, 3, W.rock); rect(ctx, x + 2, y + 16, 4, 1, W.rock); rect(ctx, x + 8, y + 16, 3, 1, mix(W.rock, '#ffffff', 0.25));
    rect(ctx, x + 4, y + 1, 4, 17, W.cactus); rect(ctx, x + 5, y, 2, 1, W.cactus);
    rect(ctx, x + 4, y + 1, 1, 16, W.cactusDark); rect(ctx, x + 6, y + 2, 1, 14, W.cactusLight);
    rect(ctx, x, y + 5, 2, 7, W.cactus); rect(ctx, x, y + 11, 4, 2, W.cactus); rect(ctx, x, y + 5, 1, 7, W.cactusDark);
    rect(ctx, x + 10, y + 3, 2, 6, W.cactus); rect(ctx, x + 8, y + 8, 4, 2, W.cactus); rect(ctx, x + 11, y + 3, 1, 6, W.cactusDark);
    rect(ctx, x + 5, y - 1, 2, 1, W.flower);
  }

  /** The saloon's swinging doors, louvered, the dark room showing above and below. */
  function westDoor(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, W.woodDeep);
    rect(ctx, x, y, 24, 12, '#1d140e');
    for (const [dx, flip] of [[1, false], [13, true]]) {
      rect(ctx, x + dx, y + 2, 10, 7, W.wood);
      rect(ctx, x + dx + (flip ? 0 : 2), y + 1, 8, 1, W.wood); rect(ctx, x + dx + (flip ? 0 : 5), y, 5, 1, W.wood);
      for (let j = 3; j < 9; j += 2) rect(ctx, x + dx + 1, y + j, 8, 1, W.woodDark);
      rect(ctx, x + dx, y + 2, 10, 1, W.woodLight);
    }
    rect(ctx, x - 2, y + 3, 2, 2, W.iron); rect(ctx, x + 24, y + 3, 2, 2, W.iron);
  }

  /** A hay bale, tied with twine, behind the seated character. */
  function westChair(ctx, x, y) {
    rect(ctx, x - 7, y - 15, 14, 10, W.hayDark);
    rect(ctx, x - 6, y - 14, 12, 8, W.hay);
    for (let i = 0; i < 12; i += 3) rect(ctx, x - 6 + i, y - 14 + (i % 2), 2, 1, W.hayLight);
    rect(ctx, x - 6, y - 10, 12, 1, W.hayDark);
    rect(ctx, x - 3, y - 15, 1, 10, W.twine); rect(ctx, x + 2, y - 15, 1, 10, W.twine);
    rect(ctx, x - 8, y - 12, 1, 1, W.hayLight); rect(ctx, x + 7, y - 9, 1, 1, W.hayLight);
  }

  /**
   * A plank table: an oil lamp on the right (the office's monitor) lit while the reviewer works,
   * its flame flickering; a hand of cards, and a note marked with the lens colour.
   */
  function westDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, W.woodDark);
    rect(ctx, x - 14, y, 28, 11, W.wood);
    rect(ctx, x - 14, y, 28, 1, W.woodLight); rect(ctx, x - 14, y + 4, 28, 1, W.woodDark); rect(ctx, x - 14, y + 8, 28, 1, W.woodDark);
    rect(ctx, x - 14, y + 10, 28, 1, W.woodDeep);
    rect(ctx, x - 11, y + 1, 1, 1, W.woodDeep); rect(ctx, x + 9, y + 5, 1, 1, W.woodDeep);
    // The oil lamp: iron base and frame, glass, a flame when lit.
    if (lit) {
      ctx.globalAlpha = 0.22;
      rect(ctx, x + 3, y - 11, 12, 11, W.glow);
      ctx.globalAlpha = 1;
    }
    rect(ctx, x + 5, y - 1, 7, 2, W.iron); rect(ctx, x + 6, y - 2, 5, 1, W.ironLight);
    rect(ctx, x + 6, y - 9, 5, 7, W.iron);
    rect(ctx, x + 7, y - 8, 3, 6, lit ? W.glassLit : W.glassOff);
    if (lit) {
      const flick = Math.floor(t / 160) % 2;
      rect(ctx, x + 8, y - 6 - flick, 1, 3 + flick, flick ? W.flameHot : W.flame);
    }
    rect(ctx, x + 7, y - 10, 3, 1, W.iron); rect(ctx, x + 8, y - 12, 1, 2, W.iron);
    // A hand of cards, fanned.
    rect(ctx, x - 5, y + 3, 3, 4, P.paper); rect(ctx, x - 3, y + 2, 3, 4, P.paper); rect(ctx, x - 1, y + 3, 3, 4, P.paper);
    rect(ctx, x - 2, y + 3, 1, 1, W.red); rect(ctx, x, y + 5, 1, 1, P.outline); rect(ctx, x - 4, y + 5, 1, 1, W.red);
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** A cowhide in front of the Elephant's desk: white, brown patches, a ragged edge. */
  function westRug(ctx, x, y, w, h) {
    rect(ctx, x + 2, y, w - 4, h, W.hideEdge); rect(ctx, x, y + 3, w, h - 6, W.hideEdge);
    rect(ctx, x + 3, y + 1, w - 6, h - 2, W.hide); rect(ctx, x + 1, y + 4, w - 2, h - 8, W.hide);
    rect(ctx, x + 6, y + 4, 9, 6, W.hideSpot); rect(ctx, x + 8, y + 10, 5, 3, W.hideSpot);
    rect(ctx, x + 24, y + 12, 11, 7, W.hideSpot2); rect(ctx, x + 22, y + 15, 3, 3, W.hideSpot2);
    rect(ctx, x + 34, y + 3, 6, 5, W.hideSpot); rect(ctx, x + 12, y + 18, 6, 4, W.hideSpot2);
    rect(ctx, x - 1, y + 1, 3, 2, W.hideEdge); rect(ctx, x + w - 2, y + 1, 3, 2, W.hideEdge);
    rect(ctx, x - 1, y + h - 3, 3, 2, W.hideEdge); rect(ctx, x + w - 2, y + h - 3, 3, 2, W.hideEdge);
  }

  /** A lantern hanging from an iron hook on the fence; it takes the stage colour. */
  function westLamp(ctx, x, light) {
    rect(ctx, x - 3, 27, 4, 1, W.iron); rect(ctx, x, 27, 1, 3, W.iron);
    rect(ctx, x - 1, 29, 3, 1, W.ironLight);
    rect(ctx, x - 2, 30, 5, 1, W.iron); rect(ctx, x - 2, 35, 5, 1, W.iron);
    rect(ctx, x - 2, 31, 1, 4, W.iron); rect(ctx, x + 2, 31, 1, 4, W.iron);
    rect(ctx, x - 1, 31, 3, 4, light ? light.color : '#9a8f78');
    rect(ctx, x, 32, 1, 2, light ? W.flameHot : '#7a705c');
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  /** A five-pointed star, the sheriff's badge, centred on (cx, cy). */
  function badge(ctx, cx, cy) {
    rect(ctx, cx - 1, cy - 1, 3, 3, W.star);
    rect(ctx, cx, cy - 2, 1, 1, W.star); rect(ctx, cx - 2, cy, 1, 1, W.star); rect(ctx, cx + 2, cy, 1, 1, W.star);
    rect(ctx, cx - 2, cy + 2, 1, 1, W.star); rect(ctx, cx + 2, cy + 2, 1, 1, W.star);
    rect(ctx, cx, cy, 1, 1, W.starShine);
  }

  function sheriffElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    // The star on the chest, on the side away from the trunk.
    if (dir !== 'up') badge(ctx, dir === 'left' ? x + 3 : x - 4, y + 7);
    // Wide-brimmed hat, its crown dented in the middle, a dark band.
    rect(ctx, x - 9, h - 9, 18, 2, W.hat); rect(ctx, x - 9, h - 8, 18, 1, W.hatShade);
    rect(ctx, x - 10, h - 10, 2, 1, W.hat); rect(ctx, x + 8, h - 10, 2, 1, W.hat);
    rect(ctx, x - 5, h - 13, 10, 4, W.hat); rect(ctx, x - 4, h - 14, 3, 1, W.hat); rect(ctx, x + 1, h - 14, 3, 1, W.hat);
    rect(ctx, x - 1, h - 13, 2, 1, W.hatShade);
    rect(ctx, x - 5, h - 10, 10, 1, W.hatBand);
  }

  function cowhandGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    if (!seated) {
      // Boots with a spur, over the classic shoes.
      const step = stepOf(walking, t, 140);
      rect(ctx, x - 3, y + 8 - step, 2, 3, W.boot); rect(ctx, x + 1, y + 7 + step, 2, 3, W.boot);
      rect(ctx, x - 4, y + 10 - step, 1, 1, W.spur); rect(ctx, x + 3, y + 9 + step, 1, 1, W.spur);
    }
    rect(ctx, x - 4, y + 5, 8, 1, W.belt); rect(ctx, x - 1, y + 5, 2, 1, W.buckle);
    // A red neckerchief knotted at the collar (the shirt, its lens colour, stays in view).
    rect(ctx, x - 2, y, 4, 1, W.red); rect(ctx, x - 1, y + 1, 2, 1, W.redDark);
    // A pale cowboy hat over the tail fin.
    rect(ctx, x - 6, y - 10, 12, 2, W.cowHat); rect(ctx, x - 6, y - 9, 12, 1, W.cowHatShade);
    rect(ctx, x - 7, y - 11, 1, 1, W.cowHat); rect(ctx, x + 6, y - 11, 1, 1, W.cowHat);
    rect(ctx, x - 3, y - 13, 6, 3, W.cowHat); rect(ctx, x - 3, y - 11, 6, 1, W.cowBand);
    ctx.globalAlpha = 1;
  }

  /** Willy's paper cone between the burro's ears. */
  function cone(ctx, x, y, tilt) {
    rect(ctx, x - 2, y - 9, 4, 2, P.paper); rect(ctx, x - 1 + tilt, y - 12, 2, 3, P.paper); rect(ctx, x + tilt, y - 14, 1, 2, P.paper);
    rect(ctx, x - 1 + tilt, y - 11, 2, 1, P.bad); rect(ctx, x - 2, y - 8, 4, 1, '#c9c4b0');
  }

  function burro(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2;
    const step = stepOf(walking, t, 180);
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, W.burroDark); rect(ctx, x + 1, y + 6, 2, 3 + step, W.burroDark);
      rect(ctx, x - 3, y + 10 - step, 2, 1, W.hoof); rect(ctx, x + 1, y + 9 + step, 2, 1, W.hoof);
    }
    // Tail, on the side it walks away from.
    if (dir === 'left') { rect(ctx, x + 4, y + 4, 2, 1, W.burroDark); rect(ctx, x + 6, y + 4, 1, 2, W.hoof); }
    else if (dir === 'right') { rect(ctx, x - 6, y + 4, 2, 1, W.burroDark); rect(ctx, x - 7, y + 4, 1, 2, W.hoof); }
    else if (dir === 'up') { rect(ctx, x, y + 4, 1, 4, W.burroDark); rect(ctx, x, y + 8, 1, 1, W.hoof); }
    rect(ctx, x - 4, y, 8, 7, W.burro); rect(ctx, x - 3, y + 3, 6, 3, W.burroLight);
    rect(ctx, x - 5, y + 1 + step, 1, 4, W.burro); rect(ctx, x + 4, y + 2 - step, 1, 4, W.burro);
    rect(ctx, x - 5, y + 4 + step, 1, 1, W.hoof); rect(ctx, x + 4, y + 5 - step, 1, 1, W.hoof);
    // Head, long ears with a pink inside, a pale muzzle.
    rect(ctx, x - 3, y - 7, 6, 7, W.burro); rect(ctx, x - 4, y - 6, 8, 4, W.burro);
    rect(ctx, x - 4, y - 12, 2, 6, W.burro); rect(ctx, x + 2, y - 12, 2, 6, W.burro);
    rect(ctx, x - 3, y - 11, 1, 4, W.earIn); rect(ctx, x + 2, y - 11, 1, 4, W.earIn);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      rect(ctx, x - 3 + ex, y - 3, 6, 3, W.muzzle);
      rect(ctx, x - 2 + ex, y - 2, 1, 1, W.burroDark); rect(ctx, x + 1 + ex, y - 2, 1, 1, W.burroDark);
      if (asleep) { rect(ctx, x - 3 + ex, y - 5, 2, 1, P.eye); rect(ctx, x + 1 + ex, y - 5, 2, 1, P.eye); }
      else { rect(ctx, x - 2 + ex, y - 5, 1, 1, P.eye); rect(ctx, x + 1 + ex, y - 5, 1, 1, P.eye); }
    }
    rect(ctx, x - 2, y, 4, 1, W.red); rect(ctx, x - 1, y + 1, 2, 1, W.redDark);
    cone(ctx, x, y, asleep ? 1 : Math.round(Math.sin(t / 500)));
  }

  function burroFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    const kick = Math.floor(t / 180) % 2;
    at(-12, 6, 1, 3, W.hoof); at(-11, 7, 3, 1, W.burroDark); // tail
    at(-8, 5, 10, 5, W.burro); at(-7, 7, 7, 2, W.burroLight);
    at(-7, 1 + kick, 2, 4, W.burroDark); at(-2, 2 - kick, 2, 3, W.burroDark); // legs in the air
    at(-7, 1 + kick, 2, 1, W.hoof); at(-2, 2 - kick, 2, 1, W.hoof);
    at(1, 5, 1, 4, W.red);
    at(2, 4, 7, 6, W.burro); at(8, 5, 3, 4, W.muzzle); at(10, 6, 1, 1, W.burroDark);
    at(1, 10, 6, 1, W.burro); at(2, 11, 4, 1, W.earIn); // the ears flat on the ground
    at(4, 5, 1, 1, P.eye); at(6, 7, 1, 1, P.eye); at(6, 5, 1, 1, P.eye); at(4, 7, 1, 1, P.eye); at(5, 6, 1, 1, P.eye);
    // The paper cone, rolled away, rocking.
    const rock = Math.round(Math.sin(t / 200));
    at(13, 8 + rock, 2, 2, P.paper); at(15, 7, 3, 3, P.paper); at(18, 8 - rock, 2, 2, P.paper);
    at(15, 8, 1, 2, P.bad); at(13, 10, 7, 1, P.outline);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Far West: a « wanted » poster nailed up, its red header and a portrait; read, it fades. */
  function wantedPoster(ctx, x, y, read, t) {
    const top = y - 1 - bobOf(read, t);
    rect(ctx, x, top, 8, 8, INK);
    rect(ctx, x + 1, top + 1, 6, 6, read ? '#cfc8ba' : '#ecd5a0');
    rect(ctx, x + 1, top + 1, 6, 1, read ? '#9a948a' : '#b8342a');
    rect(ctx, x + 3, top + 3, 2, 2, read ? '#8a847a' : '#6b4426');
    rect(ctx, x + 2, top + 6, 4, 1, read ? '#aaa397' : '#a8865a');
    rect(ctx, x + 3, top, 2, 1, read ? '#8a847a' : '#8a8f9c'); // the nail
    if (read) {
      rect(ctx, x + 6, top + 6, 1, 1, '#b5aea2'); // a curled corner
      return;
    }
    sparkle(ctx, x, top, t);
  }

  S.addTheme('farwest', {
    floor: westFloor, wall: westWall, aquarium: westTrough, plant: westPlant, door: westDoor,
    chair: westChair, desk: westDesk, rug: westRug, lamp: westLamp, night: '#0f0b22',
    characters: { elephant: sheriffElephant, goldfish: cowhandGoldfish, dunce: burro, dunceFallen: burroFallen },
    envelope: wantedPoster,
  });
}());
