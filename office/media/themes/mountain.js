// EGM Office room theme « mountain » (Mountain): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Mountain: the terrace of a ski lodge. Snowy peaks behind a split-rail fence, a chairlift
  // climbing the slope on the left, the lodge chalet on the right, fir trees along the fence.
  // Fresh snow with a groomed track to a timber arch, heavy dark timber desks (a snow-report
  // screen lights up while the reviewer works), wooden chairs with a plaid, iron lanterns, a
  // Nordic knitted rug in front of the Elephant and a wooden hot tub for the Goldfish. The snow is
  // kept very light and calm, the furniture and the costumes dark, so that everything on it
  // stands out. The Elephant wears a bobble hat, a scarf, a navy anorak and mittens, the
  // Goldfish a beanie with goggles and a scarf, Willy a ski suit and a long striped stocking cap.
  const K = {
    sky: '#a9d3ec', skyNight: '#141a3a', skyLow: '#c6e2f2', skyLowNight: '#1c2448',
    rock: '#8c9bb0', rockShade: '#76869d', rockNight: '#2c3654', rockShadeNight: '#232c47',
    peak: '#f3f7fb', peakShade: '#d5dfea', peakNight: '#8e9cc0', peakShadeNight: '#76839f',
    snowA: '#e9eff4', snowB: '#e3eaf1', drift: '#d4dee8', glint: '#f8fbfd',
    groom: '#dae3eb', groomLine: '#cad5df', berm: '#b9c7d5', bank: '#cfd9e3',
    fir: '#2f5a46', firDark: '#234637', firNight: '#142a26', firSnow: '#eef3f6',
    log: '#6e4a2e', logDark: '#4e3320', logLight: '#8e6440', top: '#b07c4c', topLight: '#c8925e',
    steel: '#6f7a88', cable: '#3b3f48', seat: '#2e4466',
    glass: '#cfe6f2', glassLit: '#f3c97a', stone: '#6b6e76', smoke: '#e3e9ef', smokeNight: '#4a5470',
    frame: '#2b3442', screen: '#9fd0ea', screenAlt: '#b9def0', screenOff: '#3a4656',
    plaid: '#9c3d36', plaidDark: '#7c2e2a', rug: '#8e3b36', rugDark: '#73302c', wool: '#eadfc8',
    water: '#78b8cf', waterLight: '#a6d3e2', steam: '#f2f6f9', hoop: '#3b3f48',
    ski: '#b5443b', bulbOff: '#d8cfb4',
  };

  /** Fresh snow, a few drifts and glints; a groomed track (corduroy) leads from the arch to the room. */
  function mountainFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const r = hash(x + 3, y + 11);
        rect(ctx, x, y, 8, 8, r % 3 === 0 ? K.snowB : K.snowA);
        if (r % 6 === 0) rect(ctx, x + (r % 5), y + ((r >>> 3) % 6), 3, 1, K.drift);
        if (r % 13 === 0) rect(ctx, x + ((r >>> 4) % 7), y + ((r >>> 7) % 7), 1, 1, K.glint);
      }
    }
    const mid = w / 2;
    const from = top + 36;
    rect(ctx, mid - 12, from, 1, h - from, K.berm); rect(ctx, mid + 11, from, 1, h - from, K.berm);
    for (let y = from; y < h; y += 2) {
      rect(ctx, mid - 11, y, 22, 1, K.groom);
      rect(ctx, mid - 11, y + 1, 22, 1, K.groomLine);
    }
  }

  /** A fir tree, `size` rows tall, its foot at (cx, base); snow on its tip and on a few branches. */
  function fir(ctx, cx, base, size, colour, snow) {
    for (let k = 0; k < size; k += 1) {
      const half = Math.floor(k * 0.45);
      const row = base - size + k;
      rect(ctx, cx - half, row, half * 2 + 1, 1, colour);
      if (k === 0 || (k % 3 === 2 && half > 0)) { rect(ctx, cx - half, row, 1, 1, snow); rect(ctx, cx + half, row, 1, 1, snow); }
    }
    rect(ctx, cx, base, 1, 2, K.logDark);
  }

  /**
   * Behind the fence (stars and a moon at night): snowy peaks, a chairlift climbing to the left
   * with its bottom station, the lodge chalet on the right (its windows lit at night), firs.
   */
  function mountainWall(ctx, w, height, night = 0) {
    const dim = (day, dark) => (night ? mix(day, dark, night) : day);
    rect(ctx, 0, 0, w, height, dim(K.sky, K.skyNight));
    rect(ctx, 0, 14, w, height - 14, dim(K.skyLow, K.skyLowNight));
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 24; i += 1) rect(ctx, hash(i, 71) % w, 1 + (hash(i, 73) % 12), 1, 1, '#e8ecff');
      rect(ctx, 110, 3, 5, 5, '#f4f1d0'); rect(ctx, 113, 3, 2, 2, dim(K.sky, K.skyNight));
      ctx.globalAlpha = 1;
    }
    // The peaks: one column every 2 pixels, the side away from the sun in shade, snow on top.
    const peaks = [[30, 7], [84, 3], [128, 11], [206, 4], [262, 9], [304, 2]];
    const rock = dim(K.rock, K.rockNight), rockShade = dim(K.rockShade, K.rockShadeNight);
    const snow = dim(K.peak, K.peakNight), snowShade = dim(K.peakShade, K.peakShadeNight);
    for (let x = 0; x < w; x += 2) {
      let top = height, peak = peaks[0];
      for (const p of peaks) {
        const py = p[1] + Math.abs(x + 1 - p[0]) * 0.75;
        if (py < top) { top = py; peak = p; }
      }
      top = Math.round(top);
      const shade = x + 1 > peak[0];
      rect(ctx, x, top, 2, height - top, shade ? rockShade : rock);
      rect(ctx, x, top, 2, Math.max(1, peak[1] + 9 - top), shade ? snowShade : snow);
    }
    // The chairlift: pylons, the cable climbing to the left, chairs hanging from it.
    const cableY = (x) => Math.round(7 + x * 0.1);
    for (const px of [34, 84]) {
      rect(ctx, px, cableY(px), 1, height - 7 - cableY(px), K.steel);
      rect(ctx, px - 2, cableY(px) - 1, 5, 1, K.steel);
    }
    for (let x = 0; x < 120; x += 1) rect(ctx, x, cableY(x), 1, 1, K.cable);
    for (const cx of [14, 58, 104]) {
      const cy = cableY(cx);
      rect(ctx, cx, cy + 1, 1, 4, K.cable);
      rect(ctx, cx - 3, cy + 4, 1, 3, K.seat); rect(ctx, cx - 3, cy + 7, 6, 1, K.seat);
      rect(ctx, cx + 2, cy + 8, 1, 1, K.cable);
    }
    // The bottom station of the lift.
    rect(ctx, 114, 18, 22, 2, snow);
    rect(ctx, 116, 20, 18, 12, K.log); rect(ctx, 116, 25, 18, 1, K.logDark);
    rect(ctx, 120, 22, 4, 3, K.logDark); rect(ctx, 121, 23, 2, 2, dim(K.glass, K.glassLit));
    // The lodge chalet: snowy roof, log walls, chimney.
    const ch = 258;
    rect(ctx, ch + 10, 5, 4, 7, K.stone); rect(ctx, ch + 10, 4, 4, 1, snow);
    rect(ctx, ch + 11, 1, 2, 2, dim(K.smoke, K.smokeNight)); rect(ctx, ch + 13, 0, 2, 1, dim(K.smoke, K.smokeNight));
    for (let k = 0; k < 9; k += 1) {
      const half = 5 + Math.round(k * 2.4);
      rect(ctx, ch - half, 9 + k, half * 2, 1, k < 7 ? snow : K.logDark);
    }
    rect(ctx, ch - 20, 18, 40, height - 24, K.log);
    for (let ly = 20; ly < height - 6; ly += 3) rect(ctx, ch - 20, ly, 40, 1, K.logDark);
    const pane = dim(K.glass, K.glassLit);
    for (const wx of [ch - 15, ch + 9]) {
      rect(ctx, wx - 1, 22, 8, 6, K.logDark); rect(ctx, wx, 23, 6, 4, pane); rect(ctx, wx + 3, 23, 1, 4, K.logDark);
    }
    rect(ctx, ch - 3, 25, 6, 9, K.logDark); rect(ctx, ch - 2, 26, 4, 8, K.logLight);
    // Firs along the fence (none in front of the hot tub).
    const firColour = dim(K.fir, K.firNight), firSnow = dim(K.firSnow, K.peakNight);
    for (const fx of [5, 16, 27, 46, 62, 74, 96, 108, 190, 201, 214, 226, 290, 301, 313]) {
      fir(ctx, fx, height - 6, 9 + (hash(fx, 5) % 5), firColour, firSnow);
    }
    // The split-rail fence, snow on its posts, a snow bank at its foot.
    rect(ctx, 0, height - 7, w, 1, K.log); rect(ctx, 0, height - 4, w, 1, K.log);
    for (let x = 4; x < w; x += 16) { rect(ctx, x, height - 9, 2, 8, K.logDark); rect(ctx, x, height - 10, 2, 1, snow); }
    rect(ctx, 0, height - 2, w, 2, K.bank);
  }

  /** A wooden hot tub steaming in the snow: the Goldfish's home. */
  function mountainHotTub(ctx, x, y, t) {
    // Steam rising from the water.
    ctx.globalAlpha = 0.7;
    for (let k = 0; k < 3; k += 1) {
      const rise = Math.floor(t / 160 + k * 5) % 8;
      rect(ctx, x + 8 + k * 11 + (rise % 3 === 0 ? 1 : 0), y - rise + 2, 2, 1, K.steam);
    }
    ctx.globalAlpha = 1;
    rect(ctx, x - 1, y + 1, 42, 2, K.logLight);
    rect(ctx, x + 28, y + 1, 9, 1, K.firSnow);
    rect(ctx, x, y + 3, 40, 10, K.water);
    const ripple = Math.floor(t / 300) % 3;
    rect(ctx, x + 4 + ripple * 2, y + 4, 6, 1, K.waterLight); rect(ctx, x + 26 - ripple, y + 11, 5, 1, K.waterLight);
    S.swimmer(ctx, x + 14, y + 7, t);
    // The staves in front, two iron hoops.
    rect(ctx, x, y + 13, 40, 8, K.log);
    for (let i = 4; i < 40; i += 5) rect(ctx, x + i, y + 13, 1, 8, K.logDark);
    rect(ctx, x, y + 14, 40, 1, K.hoop); rect(ctx, x, y + 19, 40, 1, K.hoop);
    rect(ctx, x - 1, y + 21, 42, 1, K.logDark);
  }

  /** A small fir in a corner, snow on its tiers, a drift at its foot. */
  function mountainPlant(ctx, x, y) {
    rect(ctx, x + 1, y + 18, 10, 2, K.drift);
    rect(ctx, x + 5, y + 16, 2, 3, K.logDark);
    rect(ctx, x + 5, y, 2, 2, K.fir); rect(ctx, x + 4, y + 2, 4, 2, K.fir); rect(ctx, x + 3, y + 4, 6, 2, K.fir);
    rect(ctx, x + 3, y + 6, 6, 1, K.fir); rect(ctx, x + 2, y + 7, 8, 2, K.fir); rect(ctx, x + 1, y + 9, 10, 2, K.fir);
    rect(ctx, x + 2, y + 11, 8, 1, K.fir); rect(ctx, x + 1, y + 12, 10, 2, K.fir); rect(ctx, x, y + 14, 12, 2, K.fir);
    rect(ctx, x + 7, y + 3, 1, 3, K.firDark); rect(ctx, x + 8, y + 8, 2, 3, K.firDark); rect(ctx, x + 9, y + 13, 2, 3, K.firDark);
    rect(ctx, x + 5, y, 2, 1, K.firSnow); rect(ctx, x + 3, y + 4, 2, 1, K.firSnow); rect(ctx, x + 2, y + 9, 3, 1, K.firSnow);
    rect(ctx, x + 8, y + 7, 2, 1, K.firSnow); rect(ctx, x, y + 14, 3, 1, K.firSnow); rect(ctx, x + 9, y + 12, 2, 1, K.firSnow);
  }

  /** A timber arch over the groomed track, snow on its beam, a pair of skis planted beside it. */
  function mountainDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 4, 3, 14, K.log); rect(ctx, x + 24, y - 4, 3, 14, K.log);
    rect(ctx, x - 3, y - 4, 1, 14, K.logDark); rect(ctx, x + 26, y - 4, 1, 14, K.logDark);
    rect(ctx, x - 5, y - 7, 34, 3, K.log); rect(ctx, x - 5, y - 5, 34, 1, K.logDark);
    rect(ctx, x - 4, y - 8, 32, 1, K.firSnow);
    rect(ctx, x + 29, y - 6, 1, 16, K.ski); rect(ctx, x + 31, y - 5, 1, 15, K.ski);
    rect(ctx, x + 29, y + 3, 3, 1, K.frame);
  }

  /** A wooden chair back with a plaid thrown over it, behind the seated character. */
  function mountainChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, K.log);
    rect(ctx, x - 5, y - 14, 10, 1, K.logLight);
    rect(ctx, x - 4, y - 12, 8, 5, K.plaid);
    rect(ctx, x - 4, y - 10, 8, 1, K.plaidDark); rect(ctx, x - 1, y - 12, 1, 5, K.plaidDark);
  }

  /**
   * A heavy timber desk, dark in front so it stands out on the snow: a snow-report screen on the
   * right (the office's monitor) lights up while the reviewer works, a trail map in front, a note
   * marked with the lens colour.
   */
  function mountainDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, K.logDark);
    rect(ctx, x - 14, y + 12, 28, 1, K.log);
    rect(ctx, x - 14, y, 28, 11, K.top); rect(ctx, x - 14, y, 28, 1, K.topLight); rect(ctx, x - 14, y + 10, 28, 1, K.log);
    // Snow-report screen: a peak and a line of text when lit.
    rect(ctx, x + 3, y - 8, 11, 8, K.frame);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? (Math.floor(t / 300) % 2 ? K.screen : K.screenAlt) : K.screenOff);
    if (lit) {
      rect(ctx, x + 7, y - 6, 1, 1, '#ffffff'); rect(ctx, x + 6, y - 5, 3, 1, '#ffffff'); rect(ctx, x + 5, y - 4, 5, 1, K.rockShade);
      rect(ctx, x + 10, y - 6, 2, 1, '#ffffff');
    }
    rect(ctx, x + 7, y, 3, 1, K.frame);
    // Trail map and the note.
    rect(ctx, x - 5, y + 3, 10, 3, P.paper);
    rect(ctx, x - 4, y + 4, 3, 1, '#4a86c0'); rect(ctx, x - 1, y + 4, 2, 1, K.ski); rect(ctx, x + 2, y + 4, 2, 1, INK);
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** A Nordic knitted rug in front of the lead desk: cream borders and snowflakes on red. */
  function mountainRug(ctx, x, y, w, h) {
    rect(ctx, x + 1, y, w - 2, h, K.rug); rect(ctx, x, y + 1, w, h - 2, K.rug);
    rect(ctx, x + 2, y + 2, w - 4, 1, K.wool); rect(ctx, x + 2, y + h - 3, w - 4, 1, K.wool);
    for (let i = 3; i < w - 3; i += 4) { rect(ctx, x + i, y + 4, 2, 1, K.rugDark); rect(ctx, x + i, y + h - 5, 2, 1, K.rugDark); }
    const cy = y + Math.floor(h / 2);
    for (const cx of [x + 10, x + 24, x + 38]) {
      rect(ctx, cx - 2, cy, 5, 1, K.wool); rect(ctx, cx, cy - 2, 1, 5, K.wool);
      rect(ctx, cx - 2, cy - 2, 1, 1, K.wool); rect(ctx, cx + 2, cy - 2, 1, 1, K.wool);
      rect(ctx, cx - 2, cy + 2, 1, 1, K.wool); rect(ctx, cx + 2, cy + 2, 1, 1, K.wool);
    }
  }

  /** An iron lantern hanging on its wire, snow on its cap; it takes the stage colour like the office lamps. */
  function mountainLamp(ctx, x, light) {
    rect(ctx, x, 24, 1, 6, K.cable);
    rect(ctx, x - 2, 29, 5, 1, K.firSnow);
    rect(ctx, x - 2, 30, 5, 1, K.cable);
    rect(ctx, x - 2, 31, 5, 4, light ? light.color : K.bulbOff);
    rect(ctx, x - 2, 31, 1, 4, K.cable); rect(ctx, x + 2, 31, 1, 4, K.cable); rect(ctx, x - 1, 35, 3, 1, K.cable);
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 36, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 39, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  // Costumes (same footprints as the classic characters).
  const V = {
    red: '#b5443b', redDark: '#8f332c', cream: '#efe7d6', anorak: '#2e4466', anorakLight: '#4a6286',
    beanie: '#4d6584', strap: '#1f2b40', lens: '#d9a441',
  };

  /** The lodge keeper: a red bobble hat, a cream scarf, a navy anorak and red mittens. */
  function lodgeElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    const bob = mode === 'typing' ? Math.floor(t / 180) % 2 : 0;
    const step = walk?.moving ? Math.floor(t / 200) % 2 : 0;
    // The anorak over the body, its sleeves over the swinging arms.
    rect(ctx, x - 6, h + 4, 12, 7, V.anorak); rect(ctx, x - 6, h + 8, 12, 1, V.anorakLight);
    if (walk) {
      rect(ctx, x - 7, h + 5 + step, 2, 3, V.anorak); rect(ctx, x - 7, h + 8 + step, 2, 1, V.red);
      rect(ctx, x + 5, h + 6 - step, 2, 3, V.anorak); rect(ctx, x + 5, h + 9 - step, 2, 1, V.red);
    }
    // The scarf, its end hanging in front (or behind, seen from the back).
    rect(ctx, x - 5, h + 3, 10, 2, V.cream);
    if (dir === 'up') rect(ctx, x - 3, h + 5, 2, 4, V.cream);
    else {
      rect(ctx, x + 3, h + 5, 2, 4, V.cream); rect(ctx, x + 3, h + 7, 2, 1, V.red);
      // The trunk and tusks stay in front of the scarf and the anorak.
      rect(ctx, x - 1 + ex, h + 1, 2, 5 + bob, P.elephantShade);
      rect(ctx, x - 3 + ex, h + 2, 1, 2, P.tusk); rect(ctx, x + 2 + ex, h + 2, 1, 2, P.tusk);
    }
    // Seated, the mittens rest on the desk.
    if (!walk) { rect(ctx, x - 7, h + 6 - bob, 3, 3, V.red); rect(ctx, x + 4, h + 6 - (1 - bob), 3, 3, V.red); }
    // The bobble hat: knitted crown, cream band, pompom.
    rect(ctx, x - 4, h - 11, 8, 1, V.red); rect(ctx, x - 5, h - 10, 10, 2, V.red);
    rect(ctx, x - 3, h - 10, 1, 2, V.redDark); rect(ctx, x, h - 11, 1, 3, V.redDark); rect(ctx, x + 3, h - 10, 1, 2, V.redDark);
    rect(ctx, x - 5, h - 8, 10, 2, V.cream);
    rect(ctx, x - 1, h - 13, 2, 2, V.cream);
  }

  /** A Goldfish on the slopes: a beanie with goggles on the forehead, a cream scarf over its lens-colour jacket. */
  function skierGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    rect(ctx, x - 4, y, 8, 1, V.cream);
    if (dir === 'up') rect(ctx, x - 3, y + 1, 2, 2, V.cream); else rect(ctx, x + 2, y + 1, 2, 2, V.cream);
    rect(ctx, x - 3, y - 11, 6, 1, V.beanie); rect(ctx, x - 4, y - 10, 8, 2, V.beanie);
    rect(ctx, x - 4, y - 8, 8, 1, V.strap);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -2 : dir === 'right' ? 1 : 0;
      rect(ctx, x - 2 + ex, y - 8, 4, 1, V.lens);
    }
    rect(ctx, x - 1, y - 13, 2, 2, V.cream);
    ctx.globalAlpha = 1;
  }

  /** Willy as a bear cub: brown fur, round ears, a light muzzle and a red scarf (drawn whole, same footprint). */
  const B = { fur: '#8a5a3a', furDark: '#6b4329', furLight: '#a5734d', muzzle: '#dcb98f', nose: '#2b2233' };
  function bearCub(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2; // nodding off
    const step = stepOf(walking, t, 180);
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, B.furDark); rect(ctx, x + 1, y + 6, 2, 3 + step, B.furDark);
    }
    // Round body, belly lighter from the front, short arms.
    rect(ctx, x - 4, y, 8, 7, B.fur); rect(ctx, x - 3, y + 7, 6, 1, B.fur);
    if (dir !== 'up') rect(ctx, x - 2, y + 2, 4, 4, B.furLight);
    rect(ctx, x - 5, y + 1 + step, 1, 4, B.furDark); rect(ctx, x + 4, y + 2 - step, 1, 4, B.furDark);
    // Red scarf, its end hanging on the side it faces.
    rect(ctx, x - 4, y, 8, 2, V.red);
    const tail = dir === 'left' ? x + 2 : x - 3;
    rect(ctx, tail, y + 2, 2, 3, V.redDark);
    // Round head and ears.
    rect(ctx, x - 4, y - 7, 8, 7, B.fur); rect(ctx, x - 3, y - 8, 6, 1, B.fur);
    rect(ctx, x - 5, y - 10, 3, 3, B.fur); rect(ctx, x + 2, y - 10, 3, 3, B.fur);
    rect(ctx, x - 4, y - 9, 1, 1, B.muzzle); rect(ctx, x + 3, y - 9, 1, 1, B.muzzle);
    if (dir === 'up') { rect(ctx, x - 4, y - 7, 8, 1, B.furDark); return; }
    const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    if (asleep) { rect(ctx, x - 3, y - 5, 2, 1, B.nose); rect(ctx, x + 1, y - 5, 2, 1, B.nose); }
    else { rect(ctx, x - 2 + ex, y - 5, 1, 1, B.nose); rect(ctx, x + 1 + ex, y - 5, 1, 1, B.nose); }
    rect(ctx, x - 2 + ex, y - 3, 4, 3, B.muzzle);
    rect(ctx, x - 1 + ex, y - 3, 2, 1, B.nose);
  }

  /** The bear cub on its back in the snow, head towards where it was going, eyes crossed out. */
  function bearCubFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    at(-11, 5, 4, 2, B.furDark); at(-11, 8, 4, 2, B.furDark); // paws up
    at(-7, 4, 9, 6, B.fur); at(-5, 5, 5, 4, B.furLight);
    at(1, 4, 2, 6, V.red);
    at(3, 3, 7, 8, B.fur); at(10, 2, 2, 3, B.fur); at(10, 9, 2, 3, B.fur);
    at(5, 5, 1, 1, B.nose); at(7, 7, 1, 1, B.nose); at(7, 5, 1, 1, B.nose); at(5, 7, 1, 1, B.nose); at(6, 6, 1, 1, B.nose);
    at(8, 5, 2, 3, B.muzzle);
    // A snowflake drifting down over it.
    const fall = Math.floor(t / 300) % 6;
    at(4, -6 + fall, 1, 1, V.cream);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Mountain: a ski pass on its red lanyard; read, it lies greyed, the lanyard undone beside it. */
  function skiPass(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    if (read) {
      rect(ctx, x, top, 9, 6, INK);
      rect(ctx, x + 1, top + 1, 7, 4, '#cdd3d9');
      rect(ctx, x + 1, top + 1, 7, 1, '#98a4b0');
      rect(ctx, x + 3, top + 3, 1, 1, '#98a4b0'); rect(ctx, x + 2, top + 4, 3, 1, '#98a4b0');
      rect(ctx, x + 9, top + 4, 2, 1, '#a88a84');
      return;
    }
    rect(ctx, x + 3, top - 1, 3, 1, '#c24a3c'); // lanyard clip
    rect(ctx, x, top, 9, 6, INK);
    rect(ctx, x + 1, top + 1, 7, 4, '#eef4f8');
    rect(ctx, x + 1, top + 1, 7, 1, '#3f7fbf');
    rect(ctx, x + 3, top + 3, 1, 1, '#3f7fbf'); rect(ctx, x + 2, top + 4, 3, 1, '#3f7fbf'); // a small peak
    rect(ctx, x + 6, top + 3, 1, 2, INK); // the chip
    sparkle(ctx, x, top, t);
  }

  S.addTheme('mountain', {
    floor: mountainFloor, wall: mountainWall, aquarium: mountainHotTub, plant: mountainPlant, door: mountainDoor,
    chair: mountainChair, desk: mountainDesk, rug: mountainRug, lamp: mountainLamp, night: '#0a1330',
    characters: { elephant: lodgeElephant, goldfish: skierGoldfish, dunce: bearCub, dunceFallen: bearCubFallen },
    envelope: skiPass,
  });
}());
