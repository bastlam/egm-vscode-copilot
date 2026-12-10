// EGM Office room theme « fair » (Funfair): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Funfair: a big top and a Ferris wheel behind a fence, the desks are game booths with a
  // marquee of bulbs, a ring of sawdust in front of the Elephant; the Goldfish home is the prize
  // bowl of a stand. The Elephant is a clown, the Goldfish hold a balloon, the dunce has spilt
  // an ice cream on its head (the cone where its cap was).
  const Z = {
    sky: '#8fd0f0', skyNight: '#141a3a', red: '#d9383a', redDark: '#a82a2c', white: '#f4efe2', gold: '#e0b45a',
    wood: '#8a5a34', woodLight: '#c98a4a', woodDark: '#5e3b20', sand: '#e2c48c', sandDark: '#d4b47a', sandLight: '#efd9a6',
    confetti: ['#ff5fa2', '#5fd3ff', '#ffe14d', '#7be07b'], wheel: '#c9c4d6', wheelDark: '#8a86a0', purple: '#3b2a5c',
    bulbOn: '#fff1a8', bulbOff: '#8a8270', water: '#74c7ec', glass: '#cfeffa', string: '#e8e8e8',
    pink: '#f59ac0', waffle: '#d9a55a', waffleDark: '#b07a35', nose: '#e5484d',
    teal: '#1f5f6b', tealLight: '#2c7a87', tealDark: '#163f48', counter: '#5a3420', counterLight: '#7a4a2c',
  };

  /** Sawdust of one tone with a few grains (the confetti are in the ring only). */
  function fairFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const r = hash(x + 3, y + 5);
        rect(ctx, x, y, 8, 8, Z.sand);
        // A few grains only: a calm ground, so the characters and the booths stand out.
        if (r % 5 === 0) rect(ctx, x + (r % 6), y + ((r >>> 3) % 6), 1, 1, Z.sandDark);
      }
    }
  }

  /** Sky over the fair (stars at night): a big top on the left, a Ferris wheel on the right, bunting, a fence. */
  function fairWall(ctx, w, height, night = 0) {
    const sky = night ? mix(Z.sky, Z.skyNight, night) : Z.sky;
    rect(ctx, 0, 0, w, height, sky);
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 24; i += 1) rect(ctx, hash(i, 41) % w, 4 + (hash(i, 43) % 16), 1, 1, '#e8ecff');
      ctx.globalAlpha = 1;
    }
    // Ferris wheel: legs, rim, spokes, gondolas; its bulbs light up at night.
    const cx = 262, cy = 19, r = 14;
    for (let k = 0; k < height - cy - 4; k += 1) { rect(ctx, cx - Math.round(k / 2), cy + k, 1, 1, Z.wheelDark); rect(ctx, cx + Math.round(k / 2), cy + k, 1, 1, Z.wheelDark); }
    for (let a = 0; a < 8; a += 1) {
      const ang = (a / 8) * Math.PI * 2;
      for (let k = 3; k < r; k += 3) rect(ctx, cx + Math.round(Math.cos(ang) * k), cy + Math.round(Math.sin(ang) * k), 1, 1, Z.wheel);
    }
    for (let a = 0; a < 40; a += 1) {
      const ang = (a / 40) * Math.PI * 2;
      const lit = night > 0.3 && a % 3 === 0;
      rect(ctx, cx + Math.round(Math.cos(ang) * r), cy + Math.round(Math.sin(ang) * r), 1, 1, lit ? Z.bulbOn : Z.wheelDark);
    }
    for (let a = 0; a < 8; a += 1) {
      const ang = (a / 8) * Math.PI * 2 + 0.2;
      rect(ctx, cx + Math.round(Math.cos(ang) * r) - 1, cy + Math.round(Math.sin(ang) * r) + 1, 3, 2, Z.confetti[a % 4]);
    }
    rect(ctx, cx - 1, cy - 1, 3, 3, Z.gold);
    // Big top: striped roof, striped walls, a dark entrance, a pennant.
    const tx = 60;
    for (let y = 7; y < 20; y += 1) {
      const half = (y - 6) * 2 + 1;
      for (let x = -half; x < half; x += 2) rect(ctx, tx + x, y, 2, 1, Math.floor(((x + half) / (2 * half)) * 8) % 2 ? Z.white : Z.red);
    }
    for (let x = -26; x < 26; x += 4) rect(ctx, tx + x, 20, 4, height - 26, (x / 4) % 2 ? Z.white : Z.red);
    rect(ctx, tx - 26, 20, 52, 1, Z.redDark);
    rect(ctx, tx - 4, height - 14, 8, 8, '#2b1d2e'); rect(ctx, tx - 3, height - 15, 6, 1, '#2b1d2e');
    rect(ctx, tx, 1, 1, 6, Z.woodDark); rect(ctx, tx + 1, 1, 4, 3, Z.confetti[0]);
    // Bunting along the top: one string, spaced pennants.
    for (let x = 0; x < w; x += 16) {
      const y = 3 + Math.round(Math.sin(x / 26) * 1.5);
      rect(ctx, x, y - 1, 16, 1, Z.string);
      rect(ctx, x + 6, y, 4, 2, Z.confetti[(x / 16) % 4]); rect(ctx, x + 7, y + 2, 2, 1, Z.confetti[(x / 16) % 4]);
    }
    // Fence.
    rect(ctx, 0, height - 6, w, 6, Z.wood);
    for (let x = 0; x < w; x += 8) rect(ctx, x, height - 6, 1, 6, Z.woodDark);
    rect(ctx, 0, height - 6, w, 1, Z.woodLight); rect(ctx, 0, height - 2, w, 2, Z.woodDark);
  }

  /** The prize stand: a striped awning, a counter and a big bowl with the Goldfish swimming in it. */
  function fairPrizeStand(ctx, x, y, t) {
    rect(ctx, x, y + 2, 40, 16, Z.purple);
    for (let i = 0; i < 42; i += 6) {
      const c = (i / 6) % 2 ? Z.white : Z.red;
      rect(ctx, x - 1 + i, y - 2, 6, 4, c); rect(ctx, x + i, y + 2, 4, 1, c);
    }
    for (let i = 0; i < 5; i += 1) rect(ctx, x + 3 + i * 8, y + 4, 1, 1, (Math.floor(t / 300) + i) % 2 ? Z.bulbOn : Z.bulbOff);
    rect(ctx, x + 8, y + 5, 24, 1, Z.glass); rect(ctx, x + 6, y + 6, 28, 10, Z.glass); rect(ctx, x + 8, y + 16, 24, 1, Z.glass);
    rect(ctx, x + 7, y + 8, 26, 7, Z.water);
    S.swimmer(ctx, x + 16, y + 10, t);
    rect(ctx, x - 1, y + 17, 42, 4, Z.woodLight); rect(ctx, x - 1, y + 17, 42, 1, Z.gold); rect(ctx, x - 1, y + 20, 42, 1, Z.woodDark);
  }

  /** A bunch of balloons tied to a weight. */
  function fairPlant(ctx, x, y) {
    rect(ctx, x + 2, y + 6, 1, 9, Z.string); rect(ctx, x + 6, y + 5, 1, 10, Z.string); rect(ctx, x + 9, y + 6, 1, 9, Z.string);
    rect(ctx, x, y + 1, 5, 5, Z.confetti[0]); rect(ctx, x + 4, y - 1, 5, 6, Z.confetti[1]); rect(ctx, x + 7, y + 2, 5, 5, Z.confetti[2]);
    rect(ctx, x + 1, y + 2, 1, 1, '#ffffff'); rect(ctx, x + 5, y, 1, 1, '#ffffff'); rect(ctx, x + 8, y + 3, 1, 1, '#ffffff');
    rect(ctx, x + 3, y + 14, 6, 3, Z.woodDark);
  }

  /** The entrance of a tent, its striped flaps tied open. */
  function fairDoor(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, Z.redDark);
    rect(ctx, x + 4, y, 16, 12, '#2b1d2e');
    for (let i = 0; i < 6; i += 2) { rect(ctx, x - 2 + i, y - 2, 1, 14, Z.white); rect(ctx, x + 20 + i, y - 2, 1, 14, Z.white); }
    rect(ctx, x - 3, y - 4, 30, 3, Z.red);
    for (let i = 0; i < 30; i += 4) rect(ctx, x - 2 + i, y - 1, 2, 1, Z.red);
    rect(ctx, x + 3, y + 5, 2, 1, Z.gold); rect(ctx, x + 19, y + 5, 2, 1, Z.gold);
  }

  /** A circus drum in deep teal with gold rims, seen from the front, behind the seated character. */
  function fairChair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, Z.teal); rect(ctx, x - 5, y - 13, 2, 6, Z.tealLight);
    rect(ctx, x - 5, y - 14, 10, 1, Z.gold); rect(ctx, x - 5, y - 7, 10, 1, Z.gold);
  }

  /**
   * A game booth, dark so it stands out on the sawdust: a dark wood counter on a deep teal front
   * with a gold trim, a small sign under a red and white awning (the office's monitor) whose three
   * bulbs blink while the reviewer works, a rubber duck to win, a ticket marked with the lens colour.
   */
  function fairDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, Z.tealDark);
    rect(ctx, x - 14, y + 11, 28, 3, Z.teal); rect(ctx, x - 14, y + 11, 28, 1, Z.gold);
    rect(ctx, x - 14, y, 28, 11, Z.counter); rect(ctx, x - 14, y + 10, 28, 1, Z.woodDark); rect(ctx, x - 14, y, 28, 1, Z.counterLight);
    // Sign on two posts, under a striped awning with a scalloped edge.
    rect(ctx, x + 3, y - 8, 11, 3, Z.redDark);
    for (let i = 0; i < 11; i += 2) rect(ctx, x + 3 + i, y - 8, 1, 3, Z.white);
    for (let i = 0; i < 11; i += 2) rect(ctx, x + 3 + i, y - 5, 1, 1, i % 4 ? Z.white : Z.red);
    rect(ctx, x + 4, y - 4, 9, 4, Z.woodDark); rect(ctx, x + 5, y - 4, 7, 3, Z.white);
    [5, 8, 11].forEach((bx, k) => rect(ctx, x + bx, y - 3, 1, 1, lit ? ((Math.floor(t / 250) + k) % 2 ? Z.bulbOn : Z.gold) : Z.bulbOff));
    rect(ctx, x - 4, y + 4, 4, 3, Z.confetti[2]); rect(ctx, x - 3, y + 3, 2, 1, Z.confetti[2]); rect(ctx, x, y + 4, 1, 1, '#f08a24'); rect(ctx, x - 2, y + 3, 1, 1, P.eye);
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** A circus ring of sawdust, its edge red with white studs, confetti inside. */
  function fairRug(ctx, x, y, w, h) {
    rect(ctx, x + 1, y, w - 2, h, Z.red); rect(ctx, x, y + 1, w, h - 2, Z.red);
    rect(ctx, x + 2, y + 2, w - 4, h - 4, Z.sandLight);
    // Confetti fallen in the ring.
    for (let i = 0; i < 14; i += 1) {
      const r = hash(x + i * 7, y + i * 3);
      rect(ctx, x + 3 + (r % (w - 6)), y + 3 + ((r >>> 5) % (h - 6)), 1, 1, Z.confetti[(r >>> 9) % 4]);
    }
    for (let i = 3; i < w - 3; i += 4) { rect(ctx, x + i, y, 1, 1, Z.white); rect(ctx, x + i, y + h - 1, 1, 1, Z.white); }
  }

  /** A garland bulb; it takes the stage colour like the office lamps. */
  function fairLamp(ctx, x, light, t) {
    rect(ctx, x - 7, 26, 15, 1, '#3a3640');
    rect(ctx, x - 6, 27, 1, 1, (Math.floor(t / 400) % 2) ? Z.bulbOn : Z.confetti[0]); rect(ctx, x + 6, 27, 1, 1, (Math.floor(t / 400) % 2) ? Z.confetti[1] : Z.bulbOn);
    rect(ctx, x, 27, 1, 3, '#3a3640');
    rect(ctx, x - 2, 30, 5, 4, light ? light.color : Z.bulbOff); rect(ctx, x - 1, 34, 3, 1, light ? light.color : Z.bulbOff);
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  function clownElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    // Ruff at the neck (the trunk and tusks stay in front of it).
    rect(ctx, x - 7, h + 3, 14, 2, '#ffffff');
    rect(ctx, x - 5, h + 3, 1, 1, Z.confetti[0]); rect(ctx, x - 1, h + 4, 1, 1, Z.confetti[1]); rect(ctx, x + 3, h + 3, 1, 1, Z.confetti[2]);
    if (dir !== 'up') {
      rect(ctx, x - 1 + ex, h + 3, 2, 2, P.elephantShade);
      rect(ctx, x - 3 + ex, h + 3, 1, 1, P.tusk); rect(ctx, x + 2 + ex, h + 3, 1, 1, P.tusk);
      rect(ctx, x - 1 + ex, h - 1, 2, 2, Z.nose); rect(ctx, x - 1 + ex, h - 1, 1, 1, '#ff9a9a');
    }
    // Rainbow wig tufts and a little hat with a flower.
    rect(ctx, x - 9, h - 8, 3, 3, Z.confetti[0]); rect(ctx, x - 10, h - 6, 2, 2, Z.confetti[2]);
    rect(ctx, x + 6, h - 8, 3, 3, Z.confetti[1]); rect(ctx, x + 8, h - 6, 2, 2, Z.confetti[3]);
    rect(ctx, x - 3, h - 9, 6, 2, Z.purple); rect(ctx, x - 2, h - 11, 4, 2, Z.purple); rect(ctx, x - 2, h - 9, 4, 1, Z.confetti[0]);
    rect(ctx, x + 1, h - 12, 1, 1, Z.confetti[2]);
  }

  function balloonGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    rect(ctx, x - 4, y + 2, 8, 1, '#ffffff'); rect(ctx, x - 4, y + 5, 8, 1, '#ffffff'); // striped shirt
    if (dir !== 'up') { rect(ctx, x - 2, y, 1, 1, Z.nose); rect(ctx, x + 1, y, 1, 1, Z.nose); } // bow tie
    // A balloon of its lens colour on a string, bobbing.
    const bx = x + 7 + Math.round(Math.sin(t / 500 + x));
    rect(ctx, x + 5, y - 6, 1, 9, Z.string); rect(ctx, Math.min(bx, x + 6), y - 7, Math.abs(bx - x - 5) + 1, 1, Z.string);
    rect(ctx, bx - 1, y - 14, 4, 6, shirt); rect(ctx, bx, y - 15, 2, 1, shirt); rect(ctx, bx, y - 8, 2, 1, shirt);
    rect(ctx, bx, y - 13, 1, 2, '#ffffff');
    ctx.globalAlpha = 1;
  }

  function iceCreamDunce(ctx, x, y, dir, walking, seated, t, asleep = false) {
    C.dunce(ctx, x, y, dir, walking, seated, t, asleep);
    if (asleep) y += Math.floor(t / 1600) % 2;
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    // The cap was a cone: here an ice cream cone upside down, its scoop melting on the head.
    rect(ctx, x - 2 + tilt, y - 13, 4, 3, Z.waffle); rect(ctx, x - 1 + tilt, y - 16, 2, 3, Z.waffle); rect(ctx, x + tilt, y - 18, 1, 2, Z.waffle);
    rect(ctx, x - 1 + tilt, y - 12, 1, 1, Z.waffleDark); rect(ctx, x + 1 + tilt, y - 13, 1, 1, Z.waffleDark); rect(ctx, x + tilt, y - 15, 1, 1, Z.waffleDark);
    rect(ctx, x - 4, y - 10, 8, 2, Z.pink); rect(ctx, x - 3, y - 11, 6, 1, Z.pink);
    rect(ctx, x - 3, y - 8, 1, 1, Z.pink); rect(ctx, x + 2, y - 8, 1, 2, Z.pink);
    rect(ctx, x - 2, y - 10, 1, 1, Z.confetti[1]); rect(ctx, x + 1, y - 9, 1, 1, Z.confetti[2]);
  }

  function iceCreamDunceFallen(ctx, x, y, dir, t) {
    C.dunceFallen(ctx, x, y, dir, t);
    const at = mirrored(ctx, x, y, dir === 'left');
    const rock = Math.round(Math.sin(t / 200));
    at(11, 8 + rock, 2, 2, Z.waffle); at(13, 8, 3, 2, Z.waffle); at(16, 8 - rock, 2, 2, Z.waffle); at(14, 8, 1, 2, Z.waffleDark);
    at(9, 10, 7, 1, Z.pink); at(10, 9, 3, 1, Z.pink);
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Funfair: an ice cream cone, a pink scoop with sprinkles and a cherry; read, the scoop is eaten. */
  function iceCream(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    const wafer = read ? '#cdb89a' : '#e0a85a';
    const pink = read ? '#e8c8d4' : '#f7a8c8';
    // The cone, point down.
    rect(ctx, x + 1, top + 2, 7, 2, INK); rect(ctx, x + 2, top + 4, 5, 1, INK); rect(ctx, x + 3, top + 5, 3, 1, INK); rect(ctx, x + 4, top + 6, 1, 1, INK);
    rect(ctx, x + 2, top + 2, 5, 1, wafer); rect(ctx, x + 3, top + 3, 3, 1, wafer); rect(ctx, x + 4, top + 4, 1, 1, wafer);
    rect(ctx, x + 3, top + 2, 1, 1, read ? '#a8957a' : '#b07a30'); rect(ctx, x + 5, top + 2, 1, 1, read ? '#a8957a' : '#b07a30');
    if (read) {
      rect(ctx, x + 1, top + 1, 7, 1, INK); rect(ctx, x + 2, top + 1, 5, 1, pink); // what is left of the scoop
      return;
    }
    rect(ctx, x + 2, top - 4, 5, 1, INK); rect(ctx, x + 1, top - 3, 7, 5, INK);
    rect(ctx, x + 3, top - 3, 3, 1, pink); rect(ctx, x + 2, top - 2, 5, 4, pink);
    rect(ctx, x + 2, top + 2, 1, 1, pink); // a drip over the cone
    rect(ctx, x + 3, top - 1, 1, 1, '#5fe0ff'); rect(ctx, x + 5, top - 2, 1, 1, '#f5d03d'); rect(ctx, x + 4, top + 1, 1, 1, '#3fbf4f');
    rect(ctx, x + 4, top - 5, 1, 1, '#c0392b'); // cherry
    sparkle(ctx, x, top, t);
  }

  S.addTheme('fair', {
    floor: fairFloor, wall: fairWall, aquarium: fairPrizeStand, plant: fairPlant, door: fairDoor,
    chair: fairChair, desk: fairDesk, rug: fairRug, lamp: fairLamp, night: '#140a24',
    characters: { elephant: clownElephant, goldfish: balloonGoldfish, dunce: iceCreamDunce, dunceFallen: iceCreamDunceFallen },
    envelope: iceCream,
  });
}());
