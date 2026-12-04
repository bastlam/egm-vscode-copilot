// EGM Office room themes other than the classic office (egmOffice.theme): forest, spaceship and fantasy. Each theme redraws the
// decor with the footprints of sprites.js (same desks, chairs, door and lamps positions), so the
// scene and its characters do not change.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;

  /** Stable pseudo-random number from a position, for decor details that must not flicker. */
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  };

  // ---------------------------------------------------------------------------------------------
  // Forest: the desks stand in a clearing, under the trees; a spring replaces the aquarium.
  const F = {
    sky: '#a8dcef', far: '#4f8f6a', farNight: '#0f2a26',
    grassA: '#5f9e4a', grassB: '#579345', grassC: '#64a64f', tuft: '#7cbf5a', flower: ['#f2e35c', '#f2f2f2', '#e86fa8', '#a98ff0'],
    dirt: '#a07a4c', dirtDark: '#86643c', pebble: '#c6b08a',
    trunk: '#6b4a2e', bark: '#4e341e', ring: '#c49a64', plank: '#b08550', plankLine: '#94693d',
    leaf: '#2f6e35', leafLight: '#4a9a45', leafDark: '#1f4f28', moss: '#3d7234', mossLight: '#548f42',
    stone: '#9a9d92', stoneDark: '#6b6e66', water: '#6cc2d8', foam: '#e2f6fb',
    cap: '#d9483b', stem: '#efe3c8', glass: '#cfe8d9', glow: '#f1f77e', glowDim: '#c9dc63', jarOff: '#34453a',
  };

  function forestFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const r = hash(x, y);
        rect(ctx, x, y, 8, 8, [F.grassA, F.grassB, F.grassC][r % 3]);
        if (r % 5 === 0) { rect(ctx, x + 2, y + 3, 1, 2, F.tuft); rect(ctx, x + 4, y + 2, 1, 3, F.tuft); }
        if (r % 29 === 0) rect(ctx, x + 5, y + 5, 1, 1, F.flower[(r >>> 5) % F.flower.length]);
      }
    }
    // Dirt path from the door to the clearing, with a ragged edge and a few pebbles.
    const mid = w / 2;
    for (let y = top + 36; y < h; y += 4) {
      const l = hash(1, y) % 3;
      const r = hash(2, y) % 3;
      rect(ctx, mid - 11 - l, y, 22 + l + r, 4, F.dirt);
      if (hash(3, y) % 4 === 0) rect(ctx, mid - 6 + (hash(4, y) % 12), y + 1, 2, 1, F.pebble);
      if (hash(5, y) % 3 === 0) rect(ctx, mid - 11 - l, y + 2, 2, 1, F.dirtDark);
    }
  }

  /** Edge of the forest: sky between the trunks (stars and moon at night), foliage above, a hedge below. */
  function forestWall(ctx, w, height, night = 0) {
    rect(ctx, 0, 0, w, height, night ? mix(F.sky, '#141a3a', night) : F.sky);
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 26; i += 1) rect(ctx, hash(i, 7) % w, 8 + (hash(i, 9) % 18), 1, 1, '#e8ecff');
      rect(ctx, 232, 12, 5, 5, '#f4f1d0'); rect(ctx, 235, 12, 2, 2, mix(F.sky, '#141a3a', night));
      ctx.globalAlpha = 1;
    }
    // Distant trees.
    const far = night ? mix(F.far, F.farNight, night) : F.far;
    for (let x = 0; x < w; x += 4) {
      const top = height - 14 - (hash(x >> 3, 11) % 8);
      rect(ctx, x, top, 4, height - top, far);
    }
    // Trunks.
    for (const tx of [10, 58, 104, 198, 246, 296]) {
      rect(ctx, tx, 0, 9, height, F.trunk);
      rect(ctx, tx, 0, 1, height, F.bark);
      rect(ctx, tx + 3, 14 + (tx % 7), 1, 5, F.bark); rect(ctx, tx + 6, 24 - (tx % 5), 1, 4, F.bark);
    }
    // Foliage above, with a ragged lower edge.
    rect(ctx, 0, 0, w, 6, F.leafDark);
    for (let x = 0; x < w; x += 6) {
      const r = hash(x, 13);
      rect(ctx, x, 5, 6, 2 + (r % 5), F.leaf);
      if (r % 3 === 0) rect(ctx, x + 2, 2 + (r % 3), 2, 2, F.leafLight);
    }
    // Hedge at the foot of the trees.
    for (let x = 0; x < w; x += 8) {
      const r = hash(x, 17);
      rect(ctx, x, height - 8 + (r % 3), 8, 8, F.leafDark);
      rect(ctx, x + 2, height - 6 + (r % 3), 2, 1, F.leaf);
    }
    rect(ctx, 0, height - 2, w, 2, '#26401f');
  }

  /** Spring falling from the foliage into a stone basin: the Goldfish's home. */
  function forestSpring(ctx, x, y, t) {
    rect(ctx, x + 18, 0, 4, y + 5, F.water);
    for (let i = 0; i < 4; i += 1) rect(ctx, x + 19 + (i % 2), Math.floor(t / 70 + i * 4) % (y + 4), 1, 2, F.foam);
    rect(ctx, x - 1, y + 3, 42, 18, F.stoneDark);
    rect(ctx, x, y + 4, 40, 15, F.water);
    rect(ctx, x, y + 4, 40, 1, F.foam);
    const ripple = Math.floor(t / 250) % 3;
    rect(ctx, x + 16 - ripple, y + 6, 8 + ripple * 2, 1, F.foam);
    // Stones on the rim, reeds and a lily pad.
    for (let sx = 0; sx < 42; sx += 6) rect(ctx, x - 2 + sx, y + 1 + (hash(sx, 19) % 2), 6, 3, sx % 12 ? F.stone : F.stoneDark);
    rect(ctx, x - 1, y + 18, 42, 3, F.stone);
    rect(ctx, x + 3, y + 9, 1, 9, F.leafLight); rect(ctx, x + 5, y + 11, 1, 7, F.leaf); rect(ctx, x + 35, y + 10, 1, 8, F.leafLight);
    rect(ctx, x + 28, y + 14, 5, 2, F.leafLight); rect(ctx, x + 29, y + 14, 1, 1, F.flower[2]);
    S.swimmer(ctx, x + 12, y + 10, t);
  }

  function forestPlant(ctx, x, y) {
    rect(ctx, x + 1, y + 12, 10, 5, F.leafDark);
    rect(ctx, x + 5, y, 2, 13, F.leaf);
    rect(ctx, x + 1, y + 3, 4, 2, F.leafLight); rect(ctx, x + 7, y + 2, 4, 2, F.leafLight);
    rect(ctx, x, y + 7, 5, 2, F.leaf); rect(ctx, x + 7, y + 6, 5, 2, F.leaf);
    rect(ctx, x + 2, y + 10, 3, 2, F.leafLight);
    // A mushroom at its foot.
    rect(ctx, x + 8, y + 11, 4, 2, F.cap); rect(ctx, x + 9, y + 13, 2, 4, F.stem); rect(ctx, x + 9, y + 11, 1, 1, F.stem);
  }

  /** Arch of branches over the path where the Goldfish come in. */
  function forestDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 2, 4, 14, F.trunk); rect(ctx, x + 23, y - 2, 4, 14, F.trunk);
    rect(ctx, x - 3, y - 2, 1, 14, F.bark); rect(ctx, x + 26, y - 2, 1, 14, F.bark);
    rect(ctx, x - 5, y - 6, 34, 5, F.leafDark);
    for (let i = 0; i < 34; i += 4) rect(ctx, x - 5 + i, y - 7 + (hash(i, 23) % 2), 3, 2, i % 8 ? F.leaf : F.leafLight);
    rect(ctx, x + 5, y - 3, 1, 1, F.flower[0]); rect(ctx, x + 17, y - 4, 1, 1, F.flower[2]);
  }

  /** Log seat, seen from the front, behind the seated character. */
  function forestChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, F.trunk);
    rect(ctx, x - 5, y - 14, 10, 2, F.ring);
    rect(ctx, x - 3, y - 12, 1, 6, F.bark); rect(ctx, x + 2, y - 11, 1, 5, F.bark);
  }

  /**
   * Plank table on a stump: a jar of fireflies glows while the reviewer works (the monitor of the
   * office), an open book in front, a leaf note marked with the lens colour.
   */
  function forestDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, F.bark);
    rect(ctx, x - 14, y, 28, 11, F.plank);
    rect(ctx, x - 14, y + 4, 28, 1, F.plankLine); rect(ctx, x - 14, y + 7, 28, 1, F.plankLine);
    rect(ctx, x - 14, y + 10, 28, 1, F.trunk);
    // Firefly jar.
    rect(ctx, x + 5, y - 9, 7, 2, F.trunk);
    rect(ctx, x + 4, y - 7, 9, 7, P.outline);
    rect(ctx, x + 5, y - 6, 7, 5, lit ? (Math.floor(t / 300) % 2 ? F.glow : F.glowDim) : F.jarOff);
    if (lit) {
      for (let i = 0; i < 3; i += 1) {
        rect(ctx, x + 5 + Math.floor(t / 180 + i * 3) % 7, y - 6 + Math.floor(t / 260 + i * 2) % 5, 1, 1, '#fffde0');
      }
    } else rect(ctx, x + 6, y - 5, 1, 1, F.glass);
    // Open book and leaf note.
    rect(ctx, x - 5, y + 3, 10, 3, P.paper);
    rect(ctx, x, y + 3, 1, 3, '#b3ad9f');
    rect(ctx, x - 4, y + 4, 3, 1, '#c9c2b1'); rect(ctx, x + 2, y + 4, 2, 1, '#c9c2b1');
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** Clearing of moss in front of the lead desk, edged with small flowers. */
  function forestRug(ctx, x, y, w, h) {
    rect(ctx, x + 1, y, w - 2, h, F.moss);
    rect(ctx, x, y + 1, w, h - 2, F.moss);
    for (let i = 3; i < w - 3; i += 5) {
      rect(ctx, x + i, y + 1, 1, 1, F.flower[(i / 5) % 4 | 0]);
      rect(ctx, x + i + 2, y + h - 2, 1, 1, F.flower[((i / 5) + 2) % 4 | 0]);
    }
    for (let i = 0; i < 8; i += 1) rect(ctx, x + 4 + (hash(i, 29) % (w - 8)), y + 4 + (hash(i, 31) % (h - 8)), 2, 1, F.mossLight);
  }

  /** Lantern hanging from a vine; it takes the stage colour like the office lamps. */
  function forestLamp(ctx, x, light, t) {
    rect(ctx, x, 22, 1, 10, F.leafDark);
    rect(ctx, x - 1, 25, 1, 1, F.leaf); rect(ctx, x + 1, 28, 1, 1, F.leaf);
    rect(ctx, x - 2, 31, 5, 1, F.trunk);
    rect(ctx, x - 2, 32, 5, 3, light ? light.color : F.glowDim);
    rect(ctx, x - 1, 35, 3, 1, F.trunk);
    if (!light) {
      // A firefly wandering around the unlit lantern.
      rect(ctx, x + Math.round(Math.sin(t / 700 + x) * 5), 30 + Math.round(Math.cos(t / 500 + x) * 3), 1, 1, F.glow);
      return;
    }
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  S.addTheme('forest', {
    floor: forestFloor, wall: forestWall, aquarium: forestSpring, plant: forestPlant, door: forestDoor,
    chair: forestChair, desk: forestDesk, rug: forestRug, lamp: forestLamp, night: '#04160e',
  });

  // ---------------------------------------------------------------------------------------------
  // Spaceship: the desks are consoles on a deck, portholes open on space, the Goldfish live in a
  // glowing tank.
  const V = {
    hull: '#5a6478', hullTop: '#3a4152', seam: '#454d5f', rivet: '#8a93a6', frame: '#2a2f3c', space: '#0b0e24',
    star: '#e8ecff', planet: '#d98a4e', planetShade: '#a8603a', ring: '#e8cf9a', nebula: '#3a2a5e',
    deckA: '#6b7385', deckB: '#646c7e', deckLine: '#4c5466', tread: '#7b8496', guide: '#4fd6e8', guideDim: '#2f7f8f',
    hazard: '#e8c23a', neonOff: '#5a7f8f',
    console: '#3b4252', consoleTop: '#566075', consoleEdge: '#262b36', holo: '#59e3f0', holoLight: '#b8f6fb', holoOff: '#1d2a38',
    seat: '#2e3444', seatTrim: '#4fd6e8', tank: '#3fa8d8', tankLight: '#9ae0f5', pod: '#bfe9f2',
    led: ['#5fe08a', '#e5484d', '#f5b83d', '#59e3f0'],
  };

  /** Deck plates, with a lit guide line along the central aisle. */
  function spaceFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        rect(ctx, x, y, 16, 16, ((x + y) / 16) % 2 ? V.deckA : V.deckB);
        rect(ctx, x, y + 15, 16, 1, V.deckLine); rect(ctx, x + 15, y, 1, 15, V.deckLine);
        rect(ctx, x + 2, y + 2, 1, 1, V.tread); rect(ctx, x + 12, y + 2, 1, 1, V.tread);
        rect(ctx, x + 2, y + 12, 1, 1, V.tread); rect(ctx, x + 12, y + 12, 1, 1, V.tread);
      }
    }
    const mid = w / 2;
    rect(ctx, mid - 13, top + 38, 26, h - top - 38, V.deckLine);
    rect(ctx, mid - 12, top + 38, 24, h - top - 38, V.deckB);
    for (let y = top + 40; y < h; y += 6) { rect(ctx, mid - 11, y, 2, 3, V.guide); rect(ctx, mid + 9, y, 2, 3, V.guide); }
  }

  /** Hull with portholes on space (stars, a ringed planet, a nebula) and status lights along the bottom. */
  function spaceWall(ctx, w, height) {
    rect(ctx, 0, 0, w, height, V.hull);
    rect(ctx, 0, 0, w, 6, V.hullTop);
    for (let x = 0; x < w; x += 32) {
      rect(ctx, x, 6, 1, height - 9, V.seam);
      rect(ctx, x + 3, 8, 1, 1, V.rivet); rect(ctx, x + 3, height - 7, 1, 1, V.rivet);
    }
    for (const wx of [24, 76, 228, 280]) {
      rect(ctx, wx - 1, 9, 30, 20, V.frame);
      rect(ctx, wx + 1, 8, 26, 22, V.frame);
      rect(ctx, wx + 1, 10, 26, 18, V.space);
      rect(ctx, wx, 11, 28, 16, V.space);
      if (wx === 228) { rect(ctx, wx + 4, 13, 10, 5, V.nebula); rect(ctx, wx + 8, 16, 12, 6, V.nebula); }
      for (let i = 0; i < 6; i += 1) rect(ctx, wx + 1 + (hash(wx, i) % 26), 11 + (hash(i, wx) % 16), 1, 1, V.star);
      if (wx === 76) {
        rect(ctx, wx + 10, 14, 8, 8, V.planet); rect(ctx, wx + 9, 15, 10, 6, V.planet);
        rect(ctx, wx + 14, 15, 4, 6, V.planetShade);
        rect(ctx, wx + 6, 18, 16, 1, V.ring);
      }
    }
    rect(ctx, 0, height - 3, w, 3, V.frame);
    for (let x = 6; x < w; x += 22) rect(ctx, x, height - 2, 2, 1, V.led[hash(x, 41) % V.led.length]);
  }

  /** Tank of the Goldfish, lit from inside, with a scan line going down. */
  function spaceTank(ctx, x, y, t) {
    rect(ctx, x - 2, y - 2, 44, 24, V.frame);
    rect(ctx, x, y, 40, 20, V.tank);
    rect(ctx, x, y, 40, 2, V.tankLight);
    rect(ctx, x - 2, y + 20, 44, 2, V.console);
    for (let i = 0; i < 5; i += 1) rect(ctx, x + 6 + i * 7, y + 20, 2, 1, V.led[(i + Math.floor(t / 500)) % V.led.length]);
    ctx.globalAlpha = 0.35;
    rect(ctx, x, y + 2 + (Math.floor(t / 90) % 18), 40, 1, V.holoLight);
    ctx.globalAlpha = 1;
    rect(ctx, x + 4, y + 12, 2, 6, P.plant); rect(ctx, x + 33, y + 15, 3, 3, V.frame);
    for (let i = 0; i < 3; i += 1) rect(ctx, x + 34, y + 13 - (Math.floor(t / 120 + i * 4) % 10), 1, 1, V.tankLight);
    S.swimmer(ctx, x + 14, y + 8, t);
  }

  /** Hydroponic pod: a plant under a glass dome. */
  function spacePlant(ctx, x, y) {
    rect(ctx, x + 1, y + 13, 10, 4, V.console); rect(ctx, x + 1, y + 13, 10, 1, V.consoleTop);
    rect(ctx, x + 5, y + 15, 2, 1, V.led[0]);
    rect(ctx, x + 2, y + 2, 8, 11, V.pod); rect(ctx, x + 3, y + 1, 6, 1, V.pod);
    rect(ctx, x + 3, y + 3, 6, 10, '#7fc6a8');
    rect(ctx, x + 5, y + 5, 2, 8, P.plant); rect(ctx, x + 3, y + 7, 3, 2, P.plantDark); rect(ctx, x + 6, y + 6, 3, 2, P.plant);
    rect(ctx, x + 3, y + 3, 1, 4, '#e8fbff');
  }

  /** Sliding airlock door under hazard stripes. */
  function spaceDoor(ctx, x, y) {
    rect(ctx, x - 3, y - 3, 30, 15, V.frame);
    for (let i = 0; i < 30; i += 4) rect(ctx, x - 3 + i, y - 3, 2, 2, V.hazard);
    rect(ctx, x, y, 24, 12, V.consoleTop);
    rect(ctx, x + 11, y, 2, 12, V.consoleEdge);
    rect(ctx, x + 3, y + 3, 6, 1, V.seam); rect(ctx, x + 15, y + 3, 6, 1, V.seam);
    rect(ctx, x + 25, y + 2, 1, 2, V.led[0]);
  }

  /** Pilot seat, behind the seated character. */
  function spaceChair(ctx, x, y) {
    rect(ctx, x - 6, y - 16, 12, 10, P.outline);
    rect(ctx, x - 5, y - 15, 10, 9, V.seat);
    rect(ctx, x - 3, y - 17, 6, 2, V.seat);
    rect(ctx, x - 5, y - 15, 1, 9, V.seatTrim); rect(ctx, x + 4, y - 15, 1, 9, V.seatTrim);
  }

  /** Console: a hologram lights up while the reviewer works; a datapad marked with the lens colour. */
  function spaceDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, V.consoleEdge);
    rect(ctx, x - 14, y, 28, 11, V.consoleTop);
    rect(ctx, x - 14, y + 10, 28, 1, V.console);
    rect(ctx, x - 14, y, 28, 1, V.guideDim);
    // Hologram above its projector.
    rect(ctx, x + 6, y - 1, 5, 1, V.frame);
    if (lit) {
      ctx.globalAlpha = 0.85;
      rect(ctx, x + 3, y - 9, 11, 8, Math.floor(t / 300) % 2 ? V.holo : V.holoLight);
      ctx.globalAlpha = 1;
      rect(ctx, x + 4, y - 8 + (Math.floor(t / 150) % 6), 9, 1, '#ffffff');
      rect(ctx, x + 5, y - 6, 5, 1, V.frame); rect(ctx, x + 5, y - 4, 3, 1, V.frame);
    } else rect(ctx, x + 4, y - 3, 9, 2, V.holoOff);
    // Control panel and datapad.
    rect(ctx, x - 5, y + 3, 10, 3, V.console);
    for (let i = 0; i < 4; i += 1) rect(ctx, x - 4 + i * 2, y + 4, 1, 1, V.led[i]);
    rect(ctx, x - 13, y + 2, 6, 5, V.frame); rect(ctx, x - 12, y + 3, 4, 3, lit ? V.holo : V.holoOff);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** Teleport pad in front of the lead desk. */
  function spaceRug(ctx, x, y, w, h) {
    rect(ctx, x, y, w, h, V.frame);
    rect(ctx, x + 2, y + 2, w - 4, h - 4, V.console);
    rect(ctx, x + w / 2 - 8, y + h / 2 - 4, 16, 8, V.guideDim);
    rect(ctx, x + w / 2 - 6, y + h / 2 - 2, 12, 4, V.consoleEdge);
    for (let i = 4; i < w - 4; i += 6) { rect(ctx, x + i, y + 1, 2, 1, V.guide); rect(ctx, x + i, y + h - 2, 2, 1, V.guide); }
  }

  /** Neon tube on the ceiling; it takes the stage colour like the office lamps. */
  function spaceLamp(ctx, x, light) {
    rect(ctx, x - 5, 30, 10, 2, V.frame);
    rect(ctx, x - 4, 32, 8, 2, light ? light.color : V.neonOff);
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 7, 34, 14, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 11, 37, 22, 5, light.color);
    ctx.globalAlpha = 1;
  }

  S.addTheme('space', {
    floor: spaceFloor, wall: spaceWall, aquarium: spaceTank, plant: spacePlant, door: spaceDoor,
    chair: spaceChair, desk: spaceDesk, rug: spaceRug, lamp: spaceLamp, night: '#05071a',
  });

  // ---------------------------------------------------------------------------------------------
  // Fantasy: the hall of a school of magic. Stone walls with stained glass, lecterns lit by a
  // candle while the reviewer works, floating candles, an enchanted basin for the Goldfish.
  const M = {
    stone: '#7d7a86', stoneLight: '#8d8a96', stoneDark: '#615e6b', mortar: '#4f4c58', beam: '#4a3020',
    glass: ['#3f6fd0', '#c8423f', '#e0b45a', '#4f9e5a', '#8a5fd0'], lead: '#2b2233', glassNight: '#141a3a',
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

  S.addTheme('fantasy', {
    floor: fantasyFloor, wall: fantasyWall, aquarium: fantasyBasin, plant: fantasyPlant, door: fantasyDoor,
    chair: fantasyChair, desk: fantasyDesk, rug: fantasyRug, lamp: fantasyLamp, night: '#120a24',
  });

  // ---------------------------------------------------------------------------------------------
  // Costumes: each theme dresses the characters over the classic drawings (same footprints). The
  // Goldfish keep their lens colour (tabard, tunic, chest panel), as it tells them apart.
  const C = S.characters;
  /** The elephant's head moves down one pixel on each slow breath when asleep (as in sprites.js). */
  const headY = (y, mode, t) => (mode === 'sleep' ? y + (Math.floor(t / 1400) % 2) : y);
  const stepOf = (walking, t, period) => (walking ? Math.floor(t / period) % 2 : 0);
  /** Draws with x mirrored around `x` when `flip` (lying characters, head left or right). */
  const mirrored = (ctx, x, y, flip) => (dx, dy, w, h, c) => rect(ctx, flip ? x - dx - w : x + dx, y + dy, w, h, c);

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

  S.THEMES.fantasy.characters = { elephant: kingElephant, goldfish: knight, dunce: vagabond, dunceFallen: vagabondFallen };

  // Forest: an outlaw's hat on the elephant, the Goldfish as hooded archers, the dunce a squirrel.
  const W = { hat: '#3f7d3a', hatDark: '#2c5a29', feather: '#d9483b', hood: '#4f7a3a', hoodDark: '#36572a',
    leather: '#7a4a24', fletch: '#f2f2f2', fur: '#b5653a', furDark: '#8a4626', belly: '#f0d2a8',
    tail: '#c97a45', tailDark: '#9a5530', acorn: '#8a5a2a', acornCap: '#5e3b1c', nose: '#3a2020' };

  function outlawElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    rect(ctx, x - 5, h - 9, 10, 2, W.hat); rect(ctx, x - 5, h - 8, 10, 1, W.hatDark);
    rect(ctx, x - 4, h - 11, 7, 2, W.hat); rect(ctx, x - 2, h - 12, 4, 1, W.hat);
    rect(ctx, x + 3, h - 10, 3, 1, W.hat); rect(ctx, x + 5, h - 11, 2, 1, W.hat); // the brim's peak
    rect(ctx, x - 7, h - 8, 2, 1, W.hatDark);
    const sway = Math.round(Math.sin(t / 400));
    rect(ctx, x + 2, h - 14, 1, 4, W.feather); rect(ctx, x + 3 + sway, h - 16, 1, 3, W.feather);
  }

  function archer(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    if (!seated) {
      const step = stepOf(walking, t, 140);
      rect(ctx, x - 3, y + 9 - step, 2, 1, W.leather); rect(ctx, x + 1, y + 8 + step, 2, 1, W.leather); // boot tops
    }
    rect(ctx, x - 4, y + 4, 8, 1, W.leather); // belt
    rect(ctx, x - 5, y, 10, 2, W.hood); rect(ctx, x - 4, y + 2, 1, 1, W.hood); rect(ctx, x + 3, y + 2, 1, 1, W.hood); // hood's cape
    // The hood over the head, its long tail hanging at the back.
    rect(ctx, x - 4, y - 10, 8, 2, W.hood); rect(ctx, x - 3, y - 11, 6, 1, W.hood); rect(ctx, x - 4, y - 8, 1, 2, W.hoodDark); rect(ctx, x + 3, y - 8, 1, 2, W.hoodDark);
    rect(ctx, x + 4, y - 10, 2, 1, W.hood); rect(ctx, x + 5, y - 9, 1, 3, W.hood);
    // The quiver: on the back when walking away, over the shoulder otherwise.
    if (dir === 'up') { rect(ctx, x + 1, y - 1, 2, 6, W.leather); rect(ctx, x + 1, y - 2, 1, 1, W.fletch); rect(ctx, x + 2, y - 3, 1, 2, W.feather); }
    else { rect(ctx, x - 5, y - 2, 1, 3, W.leather); rect(ctx, x - 6, y - 3, 1, 1, W.fletch); }
    ctx.globalAlpha = 1;
  }

  /** The squirrel's tail, behind (or, seen from the back, in front of) its body; `wag` sways it. */
  function squirrelTail(ctx, x, y, side, wag) {
    const at = mirrored(ctx, x, y, side < 0);
    at(3, 1, 3, 7, W.tail); at(4, -5 + wag, 4, 7, W.tail); at(2, -8 + wag, 5, 3, W.tail);
    at(6, -4 + wag, 2, 5, W.tailDark); at(2, -8 + wag, 2, 1, W.tailDark);
  }

  function squirrel(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2;
    const step = stepOf(walking, t, 180);
    const wag = asleep ? 0 : Math.round(Math.sin(t / 300));
    const side = dir === 'right' ? -1 : 1; // the tail away from where it looks
    if (dir !== 'up') squirrelTail(ctx, x, y, side, wag);
    if (!seated) { rect(ctx, x - 3, y + 7, 2, 3 - step, W.furDark); rect(ctx, x + 1, y + 7, 2, 2 + step, W.furDark); }
    rect(ctx, x - 4, y, 8, 7, W.fur); rect(ctx, x - 2, y + 1, 4, 5, W.belly);
    rect(ctx, x - 5, y + 2 + step, 1, 3, W.furDark); rect(ctx, x + 4, y + 3 - step, 1, 3, W.furDark);
    // Head with tufted ears.
    rect(ctx, x - 4, y - 7, 8, 7, W.fur); rect(ctx, x - 3, y - 8, 6, 1, W.fur);
    rect(ctx, x - 4, y - 10, 2, 3, W.fur); rect(ctx, x + 2, y - 10, 2, 3, W.fur);
    rect(ctx, x - 4, y - 11, 1, 1, W.furDark); rect(ctx, x + 3, y - 11, 1, 1, W.furDark);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      rect(ctx, x - 2 + ex, y - 3, 4, 3, W.belly);
      if (asleep) { rect(ctx, x - 3, y - 5, 2, 1, P.eye); rect(ctx, x + 1, y - 5, 2, 1, P.eye); }
      else { rect(ctx, x - 2 + ex, y - 6, 1, 2, P.eye); rect(ctx, x + 1 + ex, y - 6, 1, 2, P.eye); }
      rect(ctx, x - 1 + ex, y - 3, 2, 1, W.nose); rect(ctx, x - 1 + ex, y - 1, 2, 1, '#ffffff');
      // An acorn held in its paws when it stands or sits.
      if (!walking) { rect(ctx, x - 1, y + 2, 2, 2, W.acorn); rect(ctx, x - 1, y + 1, 2, 1, W.acornCap); }
    } else squirrelTail(ctx, x, y, 1, wag);
  }

  function squirrelFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    at(-13, 2, 6, 3, W.tail); at(-15, 0, 4, 3, W.tail); at(-15, 0, 2, 1, W.tailDark);
    at(-8, 7, 3, 2, W.furDark); at(-6, 5, 8, 5, W.fur); at(-4, 6, 5, 3, W.belly);
    at(2, 4, 7, 6, W.fur); at(2, 2, 2, 2, W.fur); at(6, 2, 2, 2, W.fur); at(7, 8, 2, 2, W.belly);
    at(4, 5, 1, 1, P.eye); at(6, 7, 1, 1, P.eye); at(6, 5, 1, 1, P.eye); at(4, 7, 1, 1, P.eye); at(5, 6, 1, 1, P.eye);
    const rock = Math.round(Math.sin(t / 200));
    at(12 + rock, 8, 2, 2, W.acorn); at(12 + rock, 7, 2, 1, W.acornCap);
  }

  S.THEMES.forest.characters = { elephant: outlawElephant, goldfish: archer, dunce: squirrel, dunceFallen: squirrelFallen };

  // Spaceship: a commander's helmet on the elephant, the Goldfish as spacefarers in a glass
  // helmet (a fishbowl), and the dunce a little maintenance robot with a cone antenna.
  const A = { helmet: '#2a2d3a', helmetLight: '#4a5066', visor: '#38e0ff', visorDim: '#1f6f80',
    suit: '#e8ecf2', suitShade: '#c3c9d3', boot: '#5a6478', glass: '#cfefff', glassEdge: '#9fd3e8',
    bot: '#d9dde3', botShade: '#a9b0bb', botLight: '#f2f4f7', orange: '#f08a24', screen: '#1d2330', tread: '#3a3f4a', treadLight: '#6b7280' };

  function commanderElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    rect(ctx, x - 6, h - 9, 12, 4, A.helmet); rect(ctx, x - 5, h - 10, 10, 1, A.helmet); rect(ctx, x - 3, h - 10, 3, 1, A.helmetLight);
    rect(ctx, x - 6, h - 5, 2, 3, A.helmet); rect(ctx, x + 4, h - 5, 2, 3, A.helmet);
    if (walk?.dir !== 'up') rect(ctx, x - 4, h - 4, 8, 2, mode === 'sleep' ? A.visorDim : A.visor);
    rect(ctx, x + 4, h - 13, 1, 3, A.helmetLight); rect(ctx, x + 4, h - 14, 1, 1, Math.floor(t / 600) % 2 ? '#ff5a5a' : '#6b1f1f');
  }

  function spacefarer(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, A.suit, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    const step = stepOf(walking, t, 140);
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, A.suitShade); rect(ctx, x + 1, y + 6, 2, 3 + step, A.suitShade);
      rect(ctx, x - 3, y + 10 - step, 2, 1, A.boot); rect(ctx, x + 1, y + 9 + step, 2, 1, A.boot);
    }
    rect(ctx, x - 2, y + 1, 4, 3, shirt); rect(ctx, x - 5, y + 1 + step, 1, 1, shirt); rect(ctx, x + 4, y + 2 - step, 1, 1, shirt);
    rect(ctx, x - 5, y - 1, 10, 1, A.suitShade); // helmet ring
    // The glass helmet: a light tint over the head, its rim and a glint.
    ctx.globalAlpha = alpha * 0.18;
    rect(ctx, x - 6, y - 12, 12, 11, A.glass);
    ctx.globalAlpha = alpha;
    rect(ctx, x - 5, y - 13, 10, 1, A.glassEdge); rect(ctx, x - 7, y - 11, 1, 9, A.glassEdge); rect(ctx, x + 6, y - 11, 1, 9, A.glassEdge);
    rect(ctx, x - 6, y - 12, 1, 1, A.glassEdge); rect(ctx, x + 5, y - 12, 1, 1, A.glassEdge);
    rect(ctx, x - 5, y - 11, 1, 3, '#ffffff');
    ctx.globalAlpha = 1;
  }

  function robot(ctx, x, y, dir, walking, seated, t, asleep = false) {
    const roll = walking ? Math.floor(t / 120) % 3 : 0;
    if (!seated) {
      rect(ctx, x - 5, y + 7, 10, 3, A.tread);
      for (let k = roll; k < 10; k += 3) rect(ctx, x - 5 + k, y + 8, 1, 1, A.treadLight);
    }
    rect(ctx, x - 4, y - 1, 8, 8, A.bot); rect(ctx, x - 4, y + 5, 8, 2, A.botShade);
    if (dir !== 'up') { rect(ctx, x - 2, y + 1, 4, 2, A.orange); rect(ctx, x + 2, y + 4, 1, 1, Math.floor(t / 500) % 2 ? A.visor : A.screen); }
    else { rect(ctx, x - 3, y + 1, 6, 1, A.botShade); rect(ctx, x - 3, y + 3, 6, 1, A.botShade); }
    const arm = walking ? Math.floor(t / 180) % 2 : 0;
    rect(ctx, x - 6, y + 1 + arm, 2, 3, A.botShade); rect(ctx, x + 4, y + 2 - arm, 2, 3, A.botShade);
    // Square head with a visor and one eye that looks around.
    rect(ctx, x - 4, y - 8, 8, 6, A.bot); rect(ctx, x - 4, y - 8, 8, 1, A.botLight);
    if (dir !== 'up') {
      rect(ctx, x - 3, y - 6, 6, 3, A.screen);
      if (asleep) rect(ctx, x - 2, y - 5, 4, 1, A.visorDim);
      else {
        const look = dir === 'left' ? -2 : dir === 'right' ? 2 : Math.round(Math.sin(t / 700) * 2);
        rect(ctx, x - 1 + look, y - 5, 2, 1, A.visor);
      }
    }
    // The cone antenna (its dunce cap), a light blinking on top.
    rect(ctx, x - 2, y - 10, 4, 2, A.orange); rect(ctx, x - 1, y - 12, 2, 2, A.orange); rect(ctx, x, y - 13, 1, 1, A.botLight);
    rect(ctx, x, y - 14, 1, 1, asleep || Math.floor(t / 600) % 2 ? '#6b1f1f' : '#ff5a5a');
  }

  function robotFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    at(-10, 3, 3, 8, A.tread); at(-9, 4, 1, 1, A.treadLight); at(-9, 7, 1, 1, A.treadLight);
    at(-7, 3, 8, 8, A.bot); at(-7, 3, 2, 8, A.botShade); at(-3, 5, 2, 4, A.orange);
    at(1, 4, 6, 7, A.bot); at(2, 5, 3, 5, A.screen);
    at(3, 6, 1, 1, A.visor); at(3, 8, 1, 1, A.visor); // crossed eye
    if (Math.floor(t / 250) % 2) { at(8, 2, 1, 1, '#ffd35c'); at(6, 1, 1, 1, '#ffffff'); }
    const rock = Math.round(Math.sin(t / 200));
    at(11 + rock, 8, 3, 2, A.orange); at(14 + rock, 8, 1, 1, '#6b1f1f');
  }

  S.THEMES.space.characters = { elephant: commanderElephant, goldfish: spacefarer, dunce: robot, dunceFallen: robotFallen };
}());
