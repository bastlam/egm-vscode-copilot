// EGM Office room theme « forest » (Forest): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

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

  // Costumes (same footprints as the classic characters).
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

  // The report waiting on a desk (same footprint as the envelope).
  /** Forest: a folded leaf tied with twine and an acorn; read, the leaf lies open, written on. */
  function leafNote(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    const leaf = read ? '#b9c79a' : '#5fae4a';
    const vein = read ? '#8d9a6e' : '#3f8a35';
    rect(ctx, x + 2, top, 6, 1, INK); rect(ctx, x + 1, top + 1, 8, 4, INK); rect(ctx, x + 2, top + 5, 6, 1, INK);
    rect(ctx, x + 3, top + 1, 4, 1, leaf); rect(ctx, x + 2, top + 2, 6, 2, leaf); rect(ctx, x + 3, top + 4, 4, 1, leaf);
    rect(ctx, x, top + 3, 1, 1, '#6b4a2a'); // stem
    if (read) {
      rect(ctx, x + 3, top + 2, 4, 1, vein); rect(ctx, x + 3, top + 3, 3, 1, vein);
      rect(ctx, x + 9, top + 5, 2, 1, '#c9a76a'); // the twine, untied
      return;
    }
    rect(ctx, x + 2, top + 3, 6, 1, vein);
    rect(ctx, x + 5, top + 1, 1, 4, '#c9a76a'); // twine
    rect(ctx, x + 4, top + 2, 3, 1, '#5e3b1d'); rect(ctx, x + 4, top + 3, 3, 1, '#a0682e'); rect(ctx, x + 5, top + 4, 1, 1, '#a0682e'); // acorn
    sparkle(ctx, x, top, t);
  }

  S.addTheme('forest', {
    floor: forestFloor, wall: forestWall, aquarium: forestSpring, plant: forestPlant, door: forestDoor,
    chair: forestChair, desk: forestDesk, rug: forestRug, lamp: forestLamp, night: '#04160e',
    characters: { elephant: outlawElephant, goldfish: archer, dunce: squirrel, dunceFallen: squirrelFallen },
    envelope: leafNote,
  });
}());
