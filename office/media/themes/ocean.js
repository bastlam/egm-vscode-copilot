// EGM Office room theme « ocean » (Under the sea): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Under the sea: the Goldfish are at home. Water and light rays behind reefs, sand on the
  // floor, rock tables with a jellyfish lantern, sponges for chairs, a giant clam for their home.
  // The Elephant wears a diving mask and flippers, the Goldfish get their fish tail back, the
  // dunce is a hermit crab living in a cone shell (its cap).
  const O = {
    water: '#2f86b8', deep: '#1b507e', night: '#06142a', ray: '#9fdcf2', glow: '#9ff0ff', bubble: '#dff6ff',
    sand: '#d8c08a', sandDark: '#c8ae78', sandLight: '#ead6a6', rock: '#5f6a76', rockDark: '#3f4852', rockLight: '#7a8692',
    kelp: '#3f8f5a', kelpDark: '#2a6a42', coral: ['#ff7a6b', '#f2a0d0', '#ffb347'], shell: '#f4e6d0', shellLine: '#d9c4a6',
    pearl: '#fff6f0', inside: '#f2b8c6', jelly: '#f3a6e6', sponge: '#e8c94a', spongeDark: '#c2a332',
    mask: '#ffe14d', lens: '#bfe9ff', snorkel: '#ff7a3d', crab: '#e2553a', crabDark: '#b23a25',
  };

  function oceanFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const r = hash(x + 7, y + 11);
        rect(ctx, x, y, 8, 8, r % 4 ? O.sand : O.sandDark);
        if (r % 3 === 0) rect(ctx, x + (r % 3), y + 2 + ((r >>> 4) % 4), 5, 1, O.sandLight);
        if (r % 23 === 0) { rect(ctx, x + 3, y + 3, 2, 2, O.shell); rect(ctx, x + 3, y + 3, 1, 1, O.shellLine); }
        if (r % 47 === 0) { rect(ctx, x + 2, y + 4, 3, 1, O.coral[2]); rect(ctx, x + 3, y + 3, 1, 3, O.coral[2]); }
      }
    }
  }

  /** Water with light rays from the surface (glowing specks at night), reefs and kelp at its foot. */
  function oceanWall(ctx, w, height, night = 0) {
    const shade = (c) => (night ? mix(c, O.night, night * 0.85) : c);
    rect(ctx, 0, 0, w, height, shade(O.water));
    rect(ctx, 0, Math.floor(height / 2), w, Math.ceil(height / 2), shade(O.deep));
    if (night < 1) {
      ctx.globalAlpha = 0.14 * (1 - night);
      for (const rx of [20, 96, 196, 268]) for (let k = 0; k < height - 6; k += 2) rect(ctx, rx + Math.floor(k / 3), k, 7, 2, O.ray);
      ctx.globalAlpha = 1;
    }
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 20; i += 1) rect(ctx, hash(i, 53) % w, 4 + (hash(i, 59) % 24), 1, 1, i % 3 ? O.glow : O.jelly);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 14; i += 1) rect(ctx, hash(i, 61) % w, 3 + (hash(i, 67) % 26), 1, 1, O.bubble);
    for (let x = 0; x < w; x += 4) {
      const top = height - 9 - (hash(x >> 2, 71) % 7);
      rect(ctx, x, top, 4, height - top, shade(O.rockDark));
    }
    for (let x = 3; x < w; x += 11) {
      const r = hash(x, 73);
      if (r % 3 === 0) for (let k = 0; k < 14; k += 2) rect(ctx, x + ((k / 2) % 2), height - 4 - k, 1, 2, shade(O.kelp));
      else if (r % 3 === 1) { rect(ctx, x, height - 8, 1, 6, shade(O.coral[r % 3])); rect(ctx, x + 2, height - 7, 1, 5, shade(O.coral[r % 3])); rect(ctx, x - 1, height - 6, 4, 1, shade(O.coral[r % 3])); }
    }
    rect(ctx, 0, height - 2, w, 2, shade('#16384f'));
  }

  /** A giant clam, open, with its pearl, on a rock: the Goldfish's home, one swimming above. */
  function oceanClam(ctx, x, y, t) {
    rect(ctx, x + 2, y + 17, 36, 3, O.rock); rect(ctx, x, y + 19, 40, 2, O.rockDark);
    rect(ctx, x + 10, y + 5, 20, 2, O.shell); rect(ctx, x + 8, y + 7, 24, 3, O.shell);
    rect(ctx, x + 8, y + 10, 24, 3, O.inside);
    rect(ctx, x + 6, y + 13, 28, 4, O.shell);
    for (let i = 0; i < 6; i += 1) { rect(ctx, x + 10 + i * 4, y + 6, 1, 4, O.shellLine); rect(ctx, x + 8 + i * 5, y + 13, 1, 4, O.shellLine); }
    rect(ctx, x + 18, y + 10, 4, 3, O.pearl); rect(ctx, x + 18, y + 10, 1, 1, '#ffffff');
    S.swimmer(ctx, x + 14, y + 1, t);
  }

  function oceanPlant(ctx, x, y) {
    for (let k = 0; k < 14; k += 2) { rect(ctx, x + 2 + ((k / 2) % 2), y + k, 1, 2, O.kelp); rect(ctx, x + 5 - ((k / 2) % 2), y + 3 + k, 1, 2, O.kelpDark); }
    rect(ctx, x + 8, y + 7, 1, 8, O.coral[0]); rect(ctx, x + 10, y + 9, 1, 6, O.coral[0]); rect(ctx, x + 7, y + 9, 4, 1, O.coral[0]); rect(ctx, x + 11, y + 8, 1, 2, O.coral[0]);
    rect(ctx, x, y + 14, 12, 3, O.rock); rect(ctx, x + 1, y + 14, 4, 1, O.rockLight);
  }

  /** A rock arch hung with seaweed, a starfish on top, where the Goldfish swim in. */
  function oceanDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 2, 4, 14, O.rock); rect(ctx, x + 23, y - 2, 4, 14, O.rock);
    rect(ctx, x - 5, y - 6, 34, 5, O.rockDark);
    for (let i = 0; i < 34; i += 5) rect(ctx, x - 5 + i, y - 7 + (hash(i, 79) % 2), 4, 2, O.rock);
    rect(ctx, x + 2, y - 1, 1, 4, O.kelp); rect(ctx, x + 21, y - 1, 1, 3, O.kelp); rect(ctx, x + 9, y - 1, 1, 2, O.kelpDark);
    rect(ctx, x + 12, y - 5, 3, 1, O.coral[2]); rect(ctx, x + 13, y - 6, 1, 3, O.coral[2]);
  }

  /** A sea sponge, seen from the front, behind the seated character. */
  function oceanChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, O.sponge);
    for (const [hx, hy] of [[-3, -12], [1, -10], [3, -13], [-2, -8], [2, -8]]) rect(ctx, x + hx, y + hy, 1, 1, O.spongeDark);
  }

  /**
   * A rock table: a jellyfish lantern glows and pulses while the reviewer works (the office's
   * monitor), a shell on the table, a note marked with the lens colour.
   */
  function oceanDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, O.rockDark);
    rect(ctx, x - 14, y, 28, 11, O.rock); rect(ctx, x - 14, y, 28, 1, O.rockLight); rect(ctx, x - 14, y + 10, 28, 1, O.rockDark);
    rect(ctx, x - 9, y + 7, 2, 1, O.rockDark); rect(ctx, x + 9, y + 4, 2, 1, O.rockLight);
    rect(ctx, x + 4, y - 8, 9, 8, P.outline);
    rect(ctx, x + 5, y - 7, 7, 6, lit ? (Math.floor(t / 400) % 2 ? '#1f6f86' : '#2a85a0') : '#1d3c4f');
    if (lit) {
      const p = Math.floor(t / 400) % 2;
      rect(ctx, x + 6, y - 6 + p, 5, 2, O.jelly); rect(ctx, x + 6, y - 4 + p, 1, 2, O.jelly); rect(ctx, x + 8, y - 4 + p, 1, 2, O.jelly); rect(ctx, x + 10, y - 4 + p, 1, 2, O.jelly);
    }
    rect(ctx, x - 4, y + 4, 4, 3, O.shell); rect(ctx, x - 3, y + 4, 1, 3, O.shellLine); rect(ctx, x - 1, y + 4, 1, 3, O.shellLine);
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** Light sand in front of the lead desk, edged with sea anemones, a starfish in a corner. */
  function oceanRug(ctx, x, y, w, h) {
    rect(ctx, x + 1, y, w - 2, h, O.sandLight); rect(ctx, x, y + 1, w, h - 2, O.sandLight);
    for (let i = 2; i < w - 2; i += 6) { rect(ctx, x + i, y, 2, 1, O.coral[1]); rect(ctx, x + i + 3, y + h - 1, 2, 1, O.coral[(i / 6) % 3 | 0]); }
    rect(ctx, x + 4, y + h - 5, 3, 1, O.coral[2]); rect(ctx, x + 5, y + h - 6, 1, 3, O.coral[2]);
  }

  /** A jellyfish floating where the lamps hang; it takes the stage colour like them. */
  function oceanLamp(ctx, x, light, t) {
    const bob = Math.round(Math.sin(t / 600 + x));
    const c = light ? light.color : O.jelly;
    rect(ctx, x - 1, 27 + bob, 3, 1, c); rect(ctx, x - 2, 28 + bob, 5, 3, c);
    ctx.globalAlpha = 0.7;
    rect(ctx, x - 2, 31 + bob, 1, 3, c); rect(ctx, x, 31 + bob, 1, 4, c); rect(ctx, x + 2, 31 + bob, 1, 3, c);
    ctx.globalAlpha = 1;
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  function diverElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    rect(ctx, x - 5, h - 6, 10, 1, P.outline); // the mask's strap
    if (dir !== 'up') {
      ctx.globalAlpha = 0.4;
      rect(ctx, x - 4 + ex, h - 4, 8, 3, O.lens);
      ctx.globalAlpha = 1;
      rect(ctx, x - 5 + ex, h - 5, 10, 1, O.mask); rect(ctx, x - 5 + ex, h - 1, 10, 1, O.mask);
      rect(ctx, x - 5 + ex, h - 4, 1, 3, O.mask); rect(ctx, x + 4 + ex, h - 4, 1, 3, O.mask);
    }
    rect(ctx, x + 6, h - 12, 1, 8, O.snorkel); rect(ctx, x + 5, h - 12, 1, 1, O.snorkel);
    if (Math.floor(t / 700) % 3 === 0) rect(ctx, x + 6, h - 14 - (Math.floor(t / 200) % 3), 1, 1, O.bubble);
    if (walk) {
      const step = walk.moving ? Math.floor(t / 200) % 2 : 0;
      rect(ctx, x - 6, y + 14 - step, 6, 1, O.mask); rect(ctx, x + 1, y + 13 + step, 6, 1, O.mask);
    }
  }

  function merGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, true, t, alpha);
    if (seated) return;
    ctx.globalAlpha = alpha;
    const swish = walking ? (Math.floor(t / 160) % 2 ? 1 : -1) : 0;
    rect(ctx, x - 3, y + 6, 6, 2, P.fish); rect(ctx, x - 2, y + 8, 4, 1, P.fishShade);
    rect(ctx, x - 4 + swish, y + 9, 3, 2, P.fishFin); rect(ctx, x + 1 + swish, y + 9, 3, 2, P.fishFin);
    ctx.globalAlpha = 1;
  }

  /** The hermit crab's cone shell (the dunce's cap), with its spiral. */
  function coneShell(ctx, x, y, tilt) {
    rect(ctx, x - 5, y - 7, 10, 7, O.shell);
    rect(ctx, x - 3 + tilt, y - 11, 6, 4, O.shell); rect(ctx, x - 2 + tilt, y - 14, 4, 3, O.shell); rect(ctx, x - 1 + tilt, y - 17, 2, 3, O.shell); rect(ctx, x + tilt, y - 19, 1, 2, O.shell);
    rect(ctx, x - 4, y - 4, 8, 1, O.shellLine); rect(ctx, x - 3 + tilt, y - 9, 6, 1, O.shellLine); rect(ctx, x - 2 + tilt, y - 13, 4, 1, O.shellLine); rect(ctx, x - 1 + tilt, y - 16, 2, 1, O.shellLine);
  }

  function hermitCrab(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2;
    const step = stepOf(walking, t, 120);
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    if (!seated) for (let i = 0; i < 3; i += 1) {
      const up = (i + step) % 2;
      rect(ctx, x - 6 + i, y + 6 + i * 1 - up, 2, 1, O.crabDark); rect(ctx, x + 4 - i, y + 6 + i * 1 - up, 2, 1, O.crabDark);
      rect(ctx, x - 6 + i, y + 7 + i - up, 1, 2, O.crabDark); rect(ctx, x + 5 - i, y + 7 + i - up, 1, 2, O.crabDark);
    }
    if (dir !== 'up') coneShell(ctx, x, y, tilt);
    rect(ctx, x - 4, y, 8, 7, O.crab); rect(ctx, x - 4, y + 5, 8, 2, O.crabDark);
    rect(ctx, x - 8, y + 1 + step, 4, 3, O.crab); rect(ctx, x - 8, y + 2 + step, 1, 1, O.crabDark);
    rect(ctx, x + 4, y + 1 - step, 4, 3, O.crab); rect(ctx, x + 7, y + 2 - step, 1, 1, O.crabDark);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      const stalk = asleep ? 1 : 3;
      rect(ctx, x - 2 + ex, y + 1 - stalk, 1, stalk, O.crabDark); rect(ctx, x + 1 + ex, y + 1 - stalk, 1, stalk, O.crabDark);
      if (asleep) { rect(ctx, x - 3 + ex, y, 2, 1, P.eye); rect(ctx, x + 1 + ex, y, 2, 1, P.eye); }
      else { rect(ctx, x - 3 + ex, y - 3, 2, 2, '#ffffff'); rect(ctx, x + 1 + ex, y - 3, 2, 2, '#ffffff'); rect(ctx, x - 2 + ex, y - 2, 1, 1, P.eye); rect(ctx, x + 1 + ex, y - 2, 1, 1, P.eye); }
      rect(ctx, x - 1 + ex, y + 3, 2, 1, O.crabDark);
    } else coneShell(ctx, x, y + 2, tilt);
  }

  function hermitCrabFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    const kick = Math.floor(t / 150) % 2;
    at(-4, 4, 10, 5, O.crab); at(-4, 8, 10, 1, O.crabDark);
    for (let i = 0; i < 4; i += 1) at(-3 + i * 3, 1 + ((i + kick) % 2), 1, 3, O.crabDark); // legs in the air
    at(-8, 5, 4, 3, O.crab); at(6, 5, 4, 3, O.crab);
    at(1, 6, 1, 1, P.eye); at(3, 6, 1, 1, P.eye);
    // The shell, rolled away, rocking.
    const rock = Math.round(Math.sin(t / 200));
    at(12, 7 + rock, 3, 3, O.shell); at(15, 8, 3, 2, O.shell); at(18, 8 - rock, 2, 2, O.shell); at(14, 7, 1, 3, O.shellLine);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Under the sea: a closed clam with a pearl glinting at its lip; read, it lies open on a note. */
  function pearlClam(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    const shell = read ? '#cdb8bf' : '#e8a0b4';
    const ridge = read ? '#a8949b' : '#c97a92';
    if (read) {
      rect(ctx, x + 1, top - 1, 7, 3, INK); rect(ctx, x + 2, top, 5, 1, shell); // upper shell, lifted
      rect(ctx, x, top + 2, 9, 4, INK); rect(ctx, x + 1, top + 3, 7, 2, shell);
      rect(ctx, x + 2, top + 3, 4, 1, '#fffdf4'); rect(ctx, x + 6, top + 3, 1, 1, '#ffffff'); // the note and the pearl
      return;
    }
    rect(ctx, x + 1, top + 1, 7, 5, INK); rect(ctx, x, top + 2, 9, 3, INK);
    rect(ctx, x + 2, top + 2, 5, 2, shell); rect(ctx, x + 1, top + 3, 7, 1, shell);
    rect(ctx, x + 3, top + 2, 1, 2, ridge); rect(ctx, x + 5, top + 2, 1, 2, ridge);
    rect(ctx, x + 1, top + 4, 7, 1, ridge);
    rect(ctx, x + 4, top + 4, 1, 1, Math.floor(t / 500) % 2 ? '#ffffff' : '#f0e6ff');
    sparkle(ctx, x, top, t);
  }

  S.addTheme('ocean', {
    floor: oceanFloor, wall: oceanWall, aquarium: oceanClam, plant: oceanPlant, door: oceanDoor,
    chair: oceanChair, desk: oceanDesk, rug: oceanRug, lamp: oceanLamp, night: '#020a1e',
    characters: { elephant: diverElephant, goldfish: merGoldfish, dunce: hermitCrab, dunceFallen: hermitCrabFallen },
    envelope: pearlClam,
  });
}());
