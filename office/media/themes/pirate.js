// EGM Office room theme « pirate » (Pirate ship): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Pirate ship: the deck of a ship at sea. The bulwark and the open sea behind (an island,
  // gulls, a mast with its sail), deck planks, sea chests for desks with a treasure map that
  // lights up while the reviewer works, barrels for chairs, ship's lanterns, a cargo grating
  // in front of the Elephant, and a water butt for the Goldfish. The Elephant is the captain
  // (tricorn, eyepatch), the Goldfish are sailors in a bandana, the dunce is the ship's parrot
  // in a folded paper hat (its cap).
  const R = {
    sky: '#9fd8f0', skyNight: '#101833', sea: '#2f7fb8', seaLight: '#5fb0dc', seaNight: '#0c2240', foam: '#e8f6ff',
    sand: '#e6cf93', palm: '#3f8f4a', trunk: '#7a5a34', gull: '#f4f4f4',
    plank: '#9a6a3e', plankDark: '#87592f', plankLine: '#5e3b20', nail: '#4a3a2a',
    rail: '#6b4226', railLight: '#8a5a34', railDark: '#432816', mast: '#5e3b20', sail: '#f2ead6', sailShade: '#d9cdb0', rope: '#c9b27a',
    black: '#2b2233', gold: '#e0b45a', red: '#c0392b', white: '#f4efe2', iron: '#4a4a52',
    barrel: '#8a5a34', barrelDark: '#6b4226', map: '#e8d7a8', mapLine: '#a8865a', water: '#74c7ec', glass: '#cfeffa',
    green: '#3fbf4f', greenDark: '#2c8f3a', parrotRed: '#e5484d', yellow: '#f5d03d', blue: '#3f7fd9', beak: '#f2e6c8',
  };

  /** Deck planks running across, staggered seams and nails. */
  function pirateFloor(ctx, w, h, top) {
    for (let y = top; y < h; y += 6) {
      const row = (y - top) / 6;
      rect(ctx, 0, y, w, 6, row % 2 ? R.plank : R.plankDark);
      rect(ctx, 0, y + 5, w, 1, R.plankLine);
      for (let x = (row % 3) * 13; x < w; x += 40) {
        rect(ctx, x, y, 1, 5, R.plankLine);
        rect(ctx, x + 2, y + 2, 1, 1, R.nail); rect(ctx, x - 3, y + 2, 1, 1, R.nail);
      }
    }
  }

  /** The open sea over the bulwark: sky (stars and moon at night), an island, gulls, a mast and its sail. */
  function pirateWall(ctx, w, height, night = 0) {
    const sky = night ? mix(R.sky, R.skyNight, night) : R.sky;
    rect(ctx, 0, 0, w, height, sky);
    if (night > 0.5) {
      ctx.globalAlpha = (night - 0.5) * 2;
      for (let i = 0; i < 24; i += 1) rect(ctx, hash(i, 83) % w, 2 + (hash(i, 89) % 14), 1, 1, '#e8ecff');
      rect(ctx, 232, 5, 5, 5, '#f4f1d0'); rect(ctx, 235, 5, 2, 2, sky);
      ctx.globalAlpha = 1;
    }
    const sea = night ? mix(R.sea, R.seaNight, night) : R.sea;
    rect(ctx, 0, 18, w, height - 18, sea);
    for (let x = 0; x < w; x += 9) rect(ctx, x + (hash(x, 97) % 5), 20 + (hash(x, 101) % 8), 4, 1, night ? mix(R.seaLight, R.seaNight, night * 0.7) : R.seaLight);
    // An island with a palm tree on the horizon, two gulls.
    rect(ctx, 96, 16, 22, 2, R.sand); rect(ctx, 100, 15, 14, 1, R.sand);
    rect(ctx, 106, 9, 1, 6, R.trunk); rect(ctx, 102, 8, 9, 1, R.palm); rect(ctx, 101, 9, 2, 1, R.palm); rect(ctx, 110, 9, 2, 1, R.palm);
    if (night < 0.5) {
      for (const [gx, gy] of [[210, 7], [222, 11]]) { rect(ctx, gx, gy, 2, 1, R.gull); rect(ctx, gx + 2, gy + 1, 1, 1, R.gull); rect(ctx, gx + 3, gy, 2, 1, R.gull); }
    }
    // Mast, yard and a furled sail on the left; ropes down to the bulwark.
    rect(ctx, 26, 0, 3, height - 6, R.mast);
    rect(ctx, 12, 4, 32, 2, R.mast);
    rect(ctx, 13, 6, 30, 9, R.sail); rect(ctx, 13, 12, 30, 3, R.sailShade); rect(ctx, 13, 6, 30, 1, R.sailShade);
    for (let k = 0; k < height - 12; k += 2) { rect(ctx, 12 - Math.floor(k / 4), 6 + k, 1, 1, R.rope); rect(ctx, 44 + Math.floor(k / 4), 6 + k, 1, 1, R.rope); }
    // Bulwark: rail, balusters, planking.
    rect(ctx, 0, height - 10, w, 2, R.railLight);
    for (let x = 2; x < w; x += 6) rect(ctx, x, height - 8, 2, 4, R.railDark);
    rect(ctx, 0, height - 4, w, 4, R.rail); rect(ctx, 0, height - 1, w, 1, R.railDark);
  }

  /** A water butt, open: the Goldfish's home on board, one swimming in it. */
  function pirateButt(ctx, x, y, t) {
    rect(ctx, x + 2, y + 4, 36, 17, R.barrel);
    rect(ctx, x, y + 6, 40, 13, R.barrel);
    for (let i = 4; i < 38; i += 5) rect(ctx, x + i, y + 6, 1, 14, R.barrelDark);
    rect(ctx, x, y + 9, 40, 2, R.iron); rect(ctx, x, y + 16, 40, 2, R.iron);
    rect(ctx, x + 2, y + 2, 36, 3, R.barrelDark); rect(ctx, x + 3, y + 3, 34, 3, R.water); rect(ctx, x + 3, y + 3, 34, 1, R.glass);
    S.swimmer(ctx, x + 16, y + 3, t);
  }

  /** A barrel with a coil of rope on top. */
  function piratePlant(ctx, x, y) {
    rect(ctx, x + 1, y + 6, 10, 11, R.barrel); rect(ctx, x, y + 8, 12, 7, R.barrel);
    rect(ctx, x + 4, y + 6, 1, 11, R.barrelDark); rect(ctx, x + 8, y + 6, 1, 11, R.barrelDark);
    rect(ctx, x, y + 8, 12, 1, R.iron); rect(ctx, x, y + 14, 12, 1, R.iron);
    rect(ctx, x + 1, y + 3, 10, 3, R.rope); rect(ctx, x + 2, y + 2, 8, 1, R.rope); rect(ctx, x + 3, y + 4, 6, 1, R.mapLine); rect(ctx, x + 5, y + 3, 2, 1, R.railDark);
  }

  /** The hatch down to the hold, a ladder in it. */
  function pirateDoor(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, R.railDark);
    rect(ctx, x, y, 24, 12, '#1d140e');
    rect(ctx, x + 8, y, 1, 12, R.railLight); rect(ctx, x + 15, y, 1, 12, R.railLight);
    for (let i = 2; i < 12; i += 3) rect(ctx, x + 8, y + i, 8, 1, R.railLight);
    rect(ctx, x - 2, y - 2, 28, 1, R.railLight);
  }

  /** A barrel, seen from the front, behind the seated character. */
  function pirateChair(ctx, x, y) {
    rect(ctx, x - 5, y - 15, 10, 9, P.outline); rect(ctx, x - 6, y - 14, 12, 7, P.outline);
    rect(ctx, x - 4, y - 14, 8, 7, R.railLight); rect(ctx, x - 5, y - 13, 10, 5, R.railLight);
    rect(ctx, x - 1, y - 14, 2, 7, R.barrel);
    rect(ctx, x - 5, y - 12, 10, 1, R.gold); rect(ctx, x - 5, y - 9, 10, 1, R.gold);
  }

  /**
   * A sea chest for a desk: dark lid, iron corners, a treasure map on a stand that lights up
   * while the reviewer works (the office's monitor; its X blinks), gold coins, a note marked
   * with the lens colour.
   */
  function pirateDesk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, R.railDark);
    rect(ctx, x - 14, y, 28, 11, R.rail); rect(ctx, x - 14, y, 28, 1, R.railLight); rect(ctx, x - 14, y + 10, 28, 1, R.railDark);
    rect(ctx, x - 14, y + 11, 3, 3, R.iron); rect(ctx, x + 11, y + 11, 3, 3, R.iron); rect(ctx, x - 1, y + 11, 2, 2, R.gold);
    rect(ctx, x + 3, y - 8, 11, 8, R.railDark);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? R.map : '#5a4630');
    if (lit) {
      rect(ctx, x + 5, y - 5, 1, 1, R.mapLine); rect(ctx, x + 7, y - 4, 1, 1, R.mapLine); rect(ctx, x + 9, y - 5, 1, 1, R.mapLine);
      if (Math.floor(t / 300) % 2) { rect(ctx, x + 10, y - 4, 1, 1, R.red); rect(ctx, x + 12, y - 4, 1, 1, R.red); rect(ctx, x + 11, y - 3, 1, 1, R.red); rect(ctx, x + 10, y - 2, 1, 1, R.red); rect(ctx, x + 12, y - 2, 1, 1, R.red); }
    }
    rect(ctx, x + 8, y, 1, 1, R.railDark);
    rect(ctx, x - 4, y + 5, 2, 1, R.gold); rect(ctx, x - 1, y + 4, 2, 1, R.gold); rect(ctx, x - 2, y + 6, 2, 1, R.gold);
    rect(ctx, x - 13, y + 2, 6, 5, R.map);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /** A cargo grating in front of the Elephant's desk. */
  function pirateRug(ctx, x, y, w, h) {
    rect(ctx, x, y, w, h, R.railDark);
    for (let i = 2; i < w - 1; i += 4) rect(ctx, x + i, y + 1, 2, h - 2, R.railLight);
    for (let j = 2; j < h - 1; j += 4) rect(ctx, x + 1, y + j, w - 2, 1, R.rail);
  }

  /** A ship's lantern on a rope; it takes the stage colour like the office lamps. */
  function pirateLamp(ctx, x, light) {
    rect(ctx, x, 22, 1, 8, R.rope);
    rect(ctx, x - 2, 30, 5, 1, R.iron); rect(ctx, x - 2, 35, 5, 1, R.iron);
    rect(ctx, x - 2, 31, 5, 4, R.iron); rect(ctx, x - 1, 31, 3, 4, light ? light.color : '#8a7a5a');
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 13, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 21, 4, light.color);
    ctx.globalAlpha = 1;
  }

  function captainElephant(ctx, x, y, mode, t, walk = null) {
    C.elephant(ctx, x, y, mode, t, walk);
    const h = headY(y, mode, t);
    const dir = walk?.dir ?? 'down';
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    // Eyepatch on one eye, its strap across the head.
    rect(ctx, x - 5, h - 6, 10, 1, R.black);
    if (dir !== 'up') { rect(ctx, x - 4 + ex, h - 4, 3, 3, R.black); rect(ctx, x + 6, h, 1, 2, R.gold); }
    // Tricorn: wide black brim with a gold edge, a small white skull in front.
    rect(ctx, x - 8, h - 9, 16, 2, R.black); rect(ctx, x - 8, h - 9, 16, 1, R.gold);
    rect(ctx, x - 9, h - 10, 2, 1, R.black); rect(ctx, x + 7, h - 10, 2, 1, R.black);
    rect(ctx, x - 5, h - 12, 10, 3, R.black); rect(ctx, x - 3, h - 13, 6, 1, R.black);
    if (dir !== 'up') { rect(ctx, x - 1, h - 11, 2, 1, R.white); rect(ctx, x - 1, h - 10, 1, 1, R.white); rect(ctx, x + 1, h - 10, 1, 1, R.white); }
  }

  function sailorGoldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    C.goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha);
    ctx.globalAlpha = alpha;
    if (!seated) {
      const step = stepOf(walking, t, 140);
      rect(ctx, x - 3, y + 8 - step, 2, 2, R.black); rect(ctx, x + 1, y + 7 + step, 2, 2, R.black); // boots
    }
    rect(ctx, x - 4, y + 4, 8, 1, R.black); rect(ctx, x - 1, y + 4, 2, 1, R.gold); // belt and buckle
    // Red bandana with white dots, knotted at the side.
    rect(ctx, x - 4, y - 10, 8, 2, R.red); rect(ctx, x - 3, y - 11, 6, 1, R.red);
    rect(ctx, x - 2, y - 10, 1, 1, R.white); rect(ctx, x + 1, y - 11, 1, 1, R.white); rect(ctx, x + 2, y - 9, 1, 1, R.white);
    rect(ctx, x + 4, y - 9, 2, 1, R.red); rect(ctx, x + 5, y - 8, 1, 2, R.red);
    ctx.globalAlpha = 1;
  }

  /** The parrot's folded paper hat (what was the dunce's cap). */
  function paperHat(ctx, x, y, tilt) {
    rect(ctx, x - 4, y - 9, 8, 2, P.paper); rect(ctx, x - 3 + tilt, y - 11, 6, 2, P.paper); rect(ctx, x - 1 + tilt, y - 12, 2, 1, P.paper);
    rect(ctx, x - 4, y - 8, 8, 1, '#c9c4b0'); rect(ctx, x + tilt, y - 11, 1, 2, '#c9c4b0');
  }

  function parrot(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2;
    const hop = walking ? Math.floor(t / 160) % 2 : 0;
    y -= hop;
    if (!seated) { rect(ctx, x - 2, y + 7, 1, 3 + hop, '#8a8f9c'); rect(ctx, x + 1, y + 7, 1, 3 + hop, '#8a8f9c'); rect(ctx, x - 3, y + 9 + hop, 2, 1, '#8a8f9c'); rect(ctx, x + 1, y + 9 + hop, 2, 1, '#8a8f9c'); }
    // Tail feathers, body, wings (flapping while it hops).
    rect(ctx, x - 1, y + 6, 2, 4, R.blue); rect(ctx, x, y + 9, 1, 2, R.yellow);
    rect(ctx, x - 3, y, 6, 7, R.green); rect(ctx, x - 2, y + 2, 4, 4, R.yellow);
    const flap = walking ? hop * 2 : 0;
    rect(ctx, x - 5, y + 1 - flap, 2, 5, R.blue); rect(ctx, x + 3, y + 1 - flap, 2, 5, R.blue);
    rect(ctx, x - 5, y + 1 - flap, 2, 1, R.parrotRed); rect(ctx, x + 3, y + 1 - flap, 2, 1, R.parrotRed);
    // Red head, white eye patches, a curved beak.
    rect(ctx, x - 3, y - 7, 6, 7, R.parrotRed); rect(ctx, x - 2, y - 8, 4, 1, R.parrotRed);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      rect(ctx, x - 3 + ex, y - 5, 2, 2, '#ffffff'); rect(ctx, x + 1 + ex, y - 5, 2, 2, '#ffffff');
      if (asleep) { rect(ctx, x - 3 + ex, y - 4, 2, 1, P.eye); rect(ctx, x + 1 + ex, y - 4, 2, 1, P.eye); }
      else { rect(ctx, x - 2 + ex, y - 4, 1, 1, P.eye); rect(ctx, x + 1 + ex, y - 4, 1, 1, P.eye); }
      rect(ctx, x - 1 + ex, y - 3, 2, 2, R.beak); rect(ctx, x + ex, y - 1, 1, 1, R.black);
    }
    paperHat(ctx, x, y, asleep ? 1 : Math.round(Math.sin(t / 500)));
  }

  function parrotFallen(ctx, x, y, dir, t) {
    const at = mirrored(ctx, x, y, dir === 'left');
    const kick = Math.floor(t / 180) % 2;
    at(-10, 6, 4, 2, R.blue); at(-11, 7, 2, 1, R.yellow);
    at(-6, 4, 8, 5, R.green); at(-5, 5, 5, 3, R.yellow);
    at(-4, 1 + kick, 1, 3, '#8a8f9c'); at(-1, 2 - kick, 1, 2, '#8a8f9c'); // feet in the air
    at(2, 3, 6, 6, R.parrotRed); at(8, 6, 2, 2, R.beak);
    at(4, 4, 1, 1, P.eye); at(6, 6, 1, 1, P.eye); at(6, 4, 1, 1, P.eye); at(4, 6, 1, 1, P.eye); at(5, 5, 1, 1, P.eye);
    at(-2, 10, 1, 1, R.blue); at(3, 10, 1, 1, R.parrotRed); // a feather or two on the deck
    const rock = Math.round(Math.sin(t / 200));
    at(12, 7 + rock, 3, 2, P.paper); at(15, 6, 2, 3, P.paper); at(17, 7 - rock, 2, 2, P.paper); at(15, 9, 1, 1, '#c9c4b0');
  }

  // The report waiting on a desk (same footprint as the envelope).
  /** Pirate ship: a glass tankard of amber beer, its foam spilling over; read, the tankard empty. */
  function beerTankard(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    const beer = read ? '#b8c4c8' : '#f0b43a';
    rect(ctx, x, top, 7, 6, INK);
    rect(ctx, x + 1, top + 1, 5, 4, beer);
    rect(ctx, x + 2, top + 1, 1, 4, read ? '#dfe7ea' : '#ffd877'); // the glass catching the light
    rect(ctx, x + 4, top + 2, 1, 1, read ? '#94a0a4' : '#c98a20'); rect(ctx, x + 3, top + 4, 1, 1, read ? '#94a0a4' : '#c98a20'); // bubbles
    rect(ctx, x + 7, top + 1, 2, 1, INK); rect(ctx, x + 8, top + 1, 1, 4, INK); rect(ctx, x + 7, top + 4, 2, 1, INK); // handle
    if (read) {
      rect(ctx, x + 1, top + 1, 5, 1, '#5a4a3a'); // empty, the inside showing
      return;
    }
    const froth = Math.floor(t / 450) % 2;
    rect(ctx, x, top - 2, 7, 3, INK);
    rect(ctx, x + 1, top - 2 - froth, 4, 1, '#fffdf4'); rect(ctx, x + 1, top - 1, 5, 2, '#fffdf4');
    rect(ctx, x + 5, top + 1, 1, 2, '#fffdf4'); // a drip down the side
        sparkle(ctx, x, top, t);
  }

  S.addTheme('pirate', {
    floor: pirateFloor, wall: pirateWall, aquarium: pirateButt, plant: piratePlant, door: pirateDoor,
    chair: pirateChair, desk: pirateDesk, rug: pirateRug, lamp: pirateLamp, night: '#06101f',
    characters: { elephant: captainElephant, goldfish: sailorGoldfish, dunce: parrot, dunceFallen: parrotFallen },
    envelope: beerTankard,
  });
}());
