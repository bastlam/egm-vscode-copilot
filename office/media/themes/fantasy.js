// EGM Office room theme « fantasy » (Medieval fantasy): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Fantasy: the hall of a school of magic. Stone walls with stained glass, lecterns lit by a
  // candle while the reviewer works, floating candles, an enchanted basin for the Goldfish.
  const M = {
    stone: '#7d7a86', stoneLight: '#8d8a96', stoneDark: '#615e6b', mortar: '#4f4c58', beam: '#4a3020',
    // Mostly pale clear glass with a few muted tints, so the windows stay in the background.
    glass: ['#a9b8c6', '#b8c4cf', '#9fb0c0', '#b8c4cf', '#8597b3', '#a98579', '#c2b282', '#a9b8c6'], lead: '#2b2233', glassNight: '#141a3a',
    flagA: '#8a8478', flagB: '#7f796e', flagC: '#958f82', flagLine: '#5e594f',
    carpet: '#7a2f3e', carpetEdge: '#d9a94a',
    wood: '#6b4226', woodLight: '#8a5a34', woodDark: '#432816', iron: '#3a3640',
    wax: '#efe6cf', flame: '#ffd35c', flameCore: '#fff6c9', flameOff: '#c9a24a',
    book: '#efe3c3', bookLine: '#b8a67e', cover: '#5a2a3a', ink: '#2b2233',
    magic: '#7fe0d0', magicLight: '#d4fff6', basin: '#3b6f8f', rune: '#b48cf0',
    tapestry: '#3e2a5e', star: '#e0b45a', leaf: '#4f8a4a', bloom: '#b86fe0',
    banner: ['#3f5fb0', '#a0343a', '#2f7a4a', '#b8862f'],
  };

  /** Flagstones in staggered rows, with a red carpet along the central aisle. */
  function fantasyFloor(ctx, w, h, top) {
    for (let y = top, row = 0; y < h; y += 12, row += 1) {
      for (let x = row % 2 ? -10 : 0; x < w; x += 20) {
        rect(ctx, x, y, 20, 12, [M.flagA, M.flagB, M.flagC][hash(x + 40, y) % 3]);
        rect(ctx, x, y + 11, 20, 1, M.flagLine); rect(ctx, x + 19, y, 1, 11, M.flagLine);
        if (hash(x, y) % 7 === 0) rect(ctx, x + 5, y + 4, 3, 1, M.flagLine);
      }
    }
    const mid = w / 2;
    rect(ctx, mid - 11, top + 38, 22, h - top - 38, M.carpet);
    rect(ctx, mid - 11, top + 38, 1, h - top - 38, M.carpetEdge); rect(ctx, mid + 10, top + 38, 1, h - top - 38, M.carpetEdge);
    for (let y = top + 42; y < h; y += 10) rect(ctx, mid - 1, y, 2, 2, M.carpetEdge);
  }

  /** Stone wall with stained-glass windows (dimmer at night, with a star or two) and banners. */
  function fantasyWall(ctx, w, height, night = 0) {
    rect(ctx, 0, 0, w, height, M.stone);
    for (let y = 6, row = 0; y < height - 3; y += 6, row += 1) {
      for (let x = row % 2 ? -6 : 0; x < w; x += 12) {
        if (hash(x + 12, y) % 4 === 0) rect(ctx, x, y, 12, 6, hash(x, y) % 2 ? M.stoneLight : M.stoneDark);
        rect(ctx, x, y + 5, 12, 1, M.mortar); rect(ctx, x + 11, y, 1, 5, M.mortar);
      }
    }
    rect(ctx, 0, 0, w, 6, M.beam);
    rect(ctx, 0, 5, w, 1, M.woodDark);
    for (const wx of [24, 76, 228, 280]) {
      // Pointed arch: frame, then panes of coloured glass between lead lines.
      rect(ctx, wx - 1, 11, 30, 18, M.lead); rect(ctx, wx + 3, 9, 22, 2, M.lead); rect(ctx, wx + 8, 7, 12, 2, M.lead);
      const panes = [[wx, 12, 28, 16], [wx + 4, 10, 20, 2], [wx + 9, 8, 10, 2]];
      for (const [px, py, pw, ph] of panes) {
        for (let gx = px; gx < px + pw; gx += 7) {
          for (let gy = py; gy < py + ph; gy += 6) {
            const c = M.glass[hash(gx, gy) % M.glass.length];
            rect(ctx, gx, gy, Math.min(6, px + pw - gx), Math.min(5, py + ph - gy), night ? mix(c, M.glassNight, night * 0.75) : c);
          }
        }
      }
      rect(ctx, wx + 13, 8, 2, 20, M.lead);
      if (night > 0.5 && wx === 228) {
        ctx.globalAlpha = (night - 0.5) * 2;
        rect(ctx, wx + 4, 14, 1, 1, '#e8ecff'); rect(ctx, wx + 22, 20, 1, 1, '#e8ecff');
        ctx.globalAlpha = 1;
      }
      rect(ctx, wx - 2, 28, 32, 2, M.stoneDark);
    }
    // Banners of the four houses of the school, between the windows.
    [8, 112, 204, 308].forEach((bx, i) => {
      rect(ctx, bx - 4, 7, 9, 1, M.woodDark);
      rect(ctx, bx - 3, 8, 7, 16, M.banner[i]);
      rect(ctx, bx - 3, 24, 3, 2, M.banner[i]); rect(ctx, bx + 1, 24, 3, 2, M.banner[i]);
      rect(ctx, bx - 1, 13, 3, 3, M.star); rect(ctx, bx, 12, 1, 5, M.star);
    });
    rect(ctx, 0, height - 3, w, 3, M.stoneDark);
  }

  /** Enchanted basin in a stone arch: glowing water, rising sparkles, a rune that pulses. */
  function fantasyBasin(ctx, x, y, t) {
    rect(ctx, x - 2, y - 1, 44, 23, M.stoneDark);
    rect(ctx, x + 6, y - 4, 28, 3, M.stoneDark); rect(ctx, x + 14, y - 6, 12, 2, M.stoneDark);
    rect(ctx, x, y + 1, 40, 19, M.basin);
    rect(ctx, x, y + 4, 40, 16, mix(M.basin, M.magic, 0.35 + 0.15 * Math.sin(t / 600)));
    rect(ctx, x, y + 4, 40, 1, M.magicLight);
    for (let i = 0; i < 5; i += 1) {
      const sy = y + 18 - (Math.floor(t / 140 + i * 5) % 16);
      rect(ctx, x + 4 + ((i * 9 + 3) % 34), sy, 1, 1, i % 2 ? M.magicLight : M.star);
    }
    rect(ctx, x - 2, y + 19, 44, 3, M.stone);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t / 400);
    rect(ctx, x + 18, y - 3, 4, 1, M.rune); rect(ctx, x + 19, y - 4, 2, 3, M.rune);
    ctx.globalAlpha = 1;
    S.swimmer(ctx, x + 14, y + 10, t);
  }

  /** Magical plant with glowing purple buds in a stone urn. */
  function fantasyPlant(ctx, x, y) {
    rect(ctx, x + 2, y + 11, 8, 6, M.stoneDark); rect(ctx, x + 1, y + 11, 10, 2, M.stoneLight); rect(ctx, x + 4, y + 16, 4, 1, M.mortar);
    rect(ctx, x + 5, y + 2, 2, 9, M.leaf);
    rect(ctx, x + 1, y + 5, 4, 2, M.leaf); rect(ctx, x + 7, y + 4, 4, 2, M.leaf); rect(ctx, x + 2, y + 8, 3, 2, M.leaf);
    rect(ctx, x + 1, y + 4, 2, 2, M.bloom); rect(ctx, x + 9, y + 3, 2, 2, M.bloom); rect(ctx, x + 5, y, 2, 2, M.bloom);
    rect(ctx, x + 5, y, 1, 1, '#f0d4ff');
  }

  /** Arched oak door with iron bands and a ring. */
  function fantasyDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 2, 30, 14, M.stoneDark);
    rect(ctx, x + 1, y - 5, 22, 3, M.stoneDark); rect(ctx, x + 6, y - 7, 12, 2, M.stoneDark);
    rect(ctx, x, y, 24, 12, M.wood); rect(ctx, x + 2, y - 3, 20, 3, M.wood); rect(ctx, x + 7, y - 5, 10, 2, M.wood);
    for (let i = 4; i < 24; i += 5) rect(ctx, x + i, y - 3, 1, 15, M.woodDark);
    rect(ctx, x, y + 2, 24, 1, M.iron); rect(ctx, x, y + 8, 24, 1, M.iron);
    rect(ctx, x + 11, y + 4, 2, 2, M.star);
  }

  /** High-backed wooden chair with a pointed top. */
  function fantasyChair(ctx, x, y) {
    rect(ctx, x - 6, y - 16, 12, 10, P.outline);
    rect(ctx, x - 5, y - 15, 10, 9, M.woodLight);
    rect(ctx, x - 3, y - 18, 6, 3, M.woodLight); rect(ctx, x - 1, y - 19, 2, 1, M.woodLight);
    rect(ctx, x - 3, y - 13, 6, 6, M.cover);
    rect(ctx, x - 1, y - 12, 2, 2, M.star);
  }

  /**
   * Wooden lectern: a candle burns while the reviewer works (the monitor of the office), with
   * an open spellbook, a quill in its inkpot and a scroll tied with the lens colour.
   */
  function fantasyDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, M.woodDark);
    rect(ctx, x - 14, y, 28, 11, M.woodLight);
    rect(ctx, x - 14, y + 10, 28, 1, M.wood);
    rect(ctx, x - 12, y + 11, 2, 3, M.wood); rect(ctx, x + 10, y + 11, 2, 3, M.wood);
    // Candle on its holder.
    rect(ctx, x + 6, y - 1, 6, 1, M.iron);
    rect(ctx, x + 8, y - 7, 2, 6, M.wax);
    if (lit) {
      const f = Math.floor(t / 160) % 3;
      ctx.globalAlpha = 0.25;
      rect(ctx, x + 4, y - 13, 10, 8, M.flame);
      ctx.globalAlpha = 1;
      rect(ctx, x + 8 + (f === 2 ? 1 : 0), y - 11 + (f === 1 ? 1 : 0), 2, 3, M.flame);
      rect(ctx, x + 8, y - 9, 1, 1, M.flameCore);
    } else rect(ctx, x + 8, y - 8, 1, 1, M.ink);
    // Inkpot and quill.
    rect(ctx, x + 3, y + 3, 3, 3, M.ink); rect(ctx, x + 5, y - 1, 1, 4, M.wax); rect(ctx, x + 6, y - 3, 1, 3, M.wax);
    // Open spellbook.
    rect(ctx, x - 6, y + 2, 12, 5, M.cover);
    rect(ctx, x - 5, y + 2, 10, 4, M.book);
    rect(ctx, x, y + 2, 1, 4, M.bookLine);
    rect(ctx, x - 4, y + 3, 3, 1, M.bookLine); rect(ctx, x + 2, y + 3, 2, 1, M.rune); rect(ctx, x - 4, y + 5, 2, 1, M.bookLine);
    // Scroll tied with the lens colour.
    rect(ctx, x - 13, y + 2, 6, 5, P.paper); rect(ctx, x - 13, y + 2, 6, 1, '#d8ceb4'); rect(ctx, x - 13, y + 6, 6, 1, '#d8ceb4');
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** Round tapestry with a gold star in front of the lead desk. */
  function fantasyRug(ctx, x, y, w, h) {
    rect(ctx, x + 3, y, w - 6, h, M.carpetEdge); rect(ctx, x, y + 3, w, h - 6, M.carpetEdge); rect(ctx, x + 1, y + 1, w - 2, h - 2, M.carpetEdge);
    rect(ctx, x + 4, y + 1, w - 8, h - 2, M.tapestry); rect(ctx, x + 1, y + 4, w - 2, h - 8, M.tapestry); rect(ctx, x + 2, y + 2, w - 4, h - 4, M.tapestry);
    const cx = x + w / 2;
    const cy = y + h / 2;
    rect(ctx, cx - 1, cy - 6, 2, 12, M.star); rect(ctx, cx - 6, cy - 1, 12, 2, M.star); rect(ctx, cx - 3, cy - 3, 6, 6, M.star);
    for (const [dx, dy] of [[-16, -7], [14, -6], [-14, 7], [15, 6]]) rect(ctx, cx + dx, cy + dy, 1, 1, M.magicLight);
  }

  /** Floating candle, bobbing; its glow takes the stage colour like the office lamps. */
  function fantasyLamp(ctx, x, light, t) {
    const y = 28 + Math.round(Math.sin(t / 700 + x) * 1.5);
    rect(ctx, x - 1, y, 3, 6, M.wax);
    rect(ctx, x, y - 1, 1, 1, M.ink);
    const f = Math.floor(t / 180 + x) % 3;
    rect(ctx, x - (f === 2 ? 1 : 0), y - 4, 2, 3, light ? light.color : M.flame);
    rect(ctx, x, y - 2, 1, 1, M.flameCore);
    const glow = light ? light.color : M.flame;
    const strength = light ? light.strength : 0.5;
    ctx.globalAlpha = 0.2 * strength;
    rect(ctx, x - 4, y - 6, 10, 8, glow);
    ctx.globalAlpha = 0.1 * strength;
    rect(ctx, x - 8, y + 6, 18, 6, glow);
    ctx.globalAlpha = 1;
  }

  // Costumes (same footprints as the classic characters).
  // Fantasy: a crowned elephant, Goldfish knights, and the dunce as a ragged vagabond.
  const K = { steel: '#b8c0cc', steelLight: '#e4e8ee', steelDark: '#7d8796', crown: '#f2c94c', crownDark: '#c99a2e',
    rag: '#7a5b3a', ragDark: '#5e4429', patchA: '#a0784a', patchB: '#5e7a4a', rope: '#c9b27a', felt: '#5a4632', feltDark: '#3f3022',
    skin: '#e8bf9a', skinShade: '#c99a76', stubble: '#8a7560', trousers: '#4e4a3c' };

  function kingElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    rect(ctx, x - 4, h - 9, 8, 2, K.crown); rect(ctx, x - 4, h - 8, 8, 1, K.crownDark);
    rect(ctx, x - 4, h - 11, 1, 2, K.crown); rect(ctx, x - 1, h - 12, 2, 3, K.crown); rect(ctx, x + 3, h - 11, 1, 2, K.crown);
    rect(ctx, x - 2, h - 9, 1, 1, '#e5484d'); rect(ctx, x + 1, h - 9, 1, 1, '#4f8fe8'); rect(ctx, x - 1, h - 12, 1, 1, '#fff6c9');
  }

  function knight(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, K.steel, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    const step = stepOf(walking, t, 140);
    if (!seated) { rect(ctx, x - 3, y + 6, 2, 4 - step, K.steel); rect(ctx, x + 1, y + 6, 2, 3 + step, K.steel); }
    rect(ctx, x - 1, y, 2, 1, K.steelDark); // mail at the neck
    rect(ctx, x - 5, y, 2, 2, K.steelLight); rect(ctx, x + 3, y, 2, 2, K.steelLight); // pauldrons
    rect(ctx, x - 2, y + 1, 4, 6, shirt); rect(ctx, x - 2, y + 4, 4, 1, K.steelDark); // tabard and belt
    // Helmet over the top of the head, a plume of the lens colour above the fin.
    rect(ctx, x - 4, y - 9, 8, 2, K.steel); rect(ctx, x - 3, y - 10, 6, 1, K.steel); rect(ctx, x - 3, y - 10, 2, 1, K.steelLight);
    rect(ctx, x - 1, y - 13, 2, 3, shirt);
    ctx.globalAlpha = 1;
  }

  /** The vagabond's floppy felt hat; `tilt` sways it. */
  function feltHat(ctx, x, y, tilt) {
    rect(ctx, x - 5, y - 9, 10, 1, K.feltDark); rect(ctx, x - 6 + tilt, y - 8, 2, 1, K.feltDark);
    rect(ctx, x - 3, y - 12, 6, 3, K.felt); rect(ctx, x - 2 + tilt, y - 13, 3, 1, K.felt);
    rect(ctx, x - 3, y - 10, 6, 1, K.ragDark); rect(ctx, x + 1, y - 12, 1, 1, K.patchB);
  }

  function vagabond(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2;
    const step = stepOf(walking, t, 180);
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, K.trousers); rect(ctx, x + 1, y + 6, 2, 3 + step, K.trousers);
      rect(ctx, x - 3, y + 10 - step, 2, 1, K.skinShade); rect(ctx, x + 1, y + 9 + step, 2, 1, K.skinShade); // bare feet
      rect(ctx, x + 1, y + 7, 1, 1, K.patchA);
    }
    // Patched tunic with a ragged hem and a rope belt.
    rect(ctx, x - 4, y, 8, 7, K.rag);
    rect(ctx, x - 3, y + 1, 2, 2, K.patchA); rect(ctx, x + 1, y + 4, 2, 2, K.patchB);
    rect(ctx, x - 4, y + 4, 8, 1, K.rope);
    rect(ctx, x - 4, y + 7, 1, 1, K.rag); rect(ctx, x - 1, y + 7, 1, 1, K.rag); rect(ctx, x + 2, y + 7, 1, 1, K.rag);
    rect(ctx, x - 5, y + 1 + step, 1, 4, K.ragDark); rect(ctx, x + 4, y + 2 - step, 1, 4, K.ragDark);
    rect(ctx, x - 4, y - 7, 8, 7, K.skin); rect(ctx, x - 3, y - 8, 6, 1, K.skin);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      if (asleep) { rect(ctx, x - 3, y - 4, 2, 1, P.eye); rect(ctx, x + 1, y - 4, 2, 1, P.eye); }
      else { rect(ctx, x - 2 + ex, y - 4, 1, 1, P.eye); rect(ctx, x + 1 + ex, y - 4, 1, 1, P.eye); }
      // Stubble around the mouth, a red nose.
      rect(ctx, x - 3 + ex, y - 2, 1, 1, K.stubble); rect(ctx, x - 2 + ex, y - 1, 4, 1, K.stubble); rect(ctx, x + 2 + ex, y - 2, 1, 1, K.stubble);
      rect(ctx, x - 1 + ex, y - 2, 2, 1, '#8a4a3a'); rect(ctx, x + ex, y - 3, 1, 1, '#d9786a');
    }
    feltHat(ctx, x, y, asleep ? 1 : Math.round(Math.sin(t / 500)));
  }

  function vagabondFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    at(-11, 6, 5, 2, K.trousers); at(-11, 8, 5, 1, K.trousers); at(-12, 6, 1, 3, K.skinShade);
    at(-6, 5, 8, 5, K.rag); at(-4, 6, 2, 2, K.patchA); at(-6, 7, 8, 1, K.rope);
    at(2, 4, 7, 6, K.skin); at(2, 4, 1, 6, K.skinShade); at(3, 8, 5, 1, K.stubble);
    at(5, 5, 1, 1, P.eye); at(7, 7, 1, 1, P.eye); at(7, 5, 1, 1, P.eye); at(5, 7, 1, 1, P.eye); at(6, 6, 1, 1, P.eye);
    const rock = Math.round(Math.sin(t / 200));
    at(11, 7 + rock, 5, 3, K.felt); at(10, 10, 7, 1, K.feltDark); at(12, 8 + rock, 2, 1, K.ragDark);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Medieval fantasy: a rolled scroll with a ribbon and a wax seal; read, the parchment unrolled. */
  function sealedScroll(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    if (read) {
      rect(ctx, x + 1, top - 2, 7, 8, INK);
      rect(ctx, x + 2, top - 1, 5, 6, '#e3d6b0');
      rect(ctx, x, top - 2, 9, 1, '#b8a46e'); rect(ctx, x, top + 5, 9, 1, '#b8a46e');
      rect(ctx, x + 3, top, 3, 1, '#9a8a6a'); rect(ctx, x + 3, top + 2, 2, 1, '#9a8a6a'); rect(ctx, x + 3, top + 3, 3, 1, '#9a8a6a');
      return;
    }
    rect(ctx, x, top + 1, 9, 4, INK);
    rect(ctx, x + 1, top + 2, 7, 2, '#efe0b0');
    rect(ctx, x, top, 2, 6, INK); rect(ctx, x + 7, top, 2, 6, INK);
    rect(ctx, x + 1, top + 1, 1, 4, '#d9c48a'); rect(ctx, x + 7, top + 1, 1, 4, '#d9c48a');
    rect(ctx, x + 4, top + 1, 1, 4, '#7a4fc0'); // ribbon
    rect(ctx, x + 3, top + 4, 3, 2, '#c0392b'); rect(ctx, x + 4, top + 4, 1, 1, '#e5484d'); // wax seal
    sparkle(ctx, x, top, t);
  }

  S.addTheme('fantasy', {
    floor: fantasyFloor, wall: fantasyWall, aquarium: fantasyBasin, plant: fantasyPlant, door: fantasyDoor,
    chair: fantasyChair, desk: fantasyDesk, rug: fantasyRug, lamp: fantasyLamp, night: '#120a24',
    characters: { elephant: kingElephant, goldfish: knight, dunce: vagabond, dunceFallen: vagabondFallen },
    envelope: sealedScroll,
  });
}());
