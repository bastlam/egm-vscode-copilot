// EGM Office room theme « space » (Spaceship): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;
  const C = S.characters;
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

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

  // Costumes (same footprints as the classic characters).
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

  // The report waiting on a desk (same footprint as the envelope).
  /** Spaceship: a data pad whose screen pulses with a blinking light; read, the screen shows text. */
  function dataPad(ctx, x, y, read, t) {
    const top = y - bobOf(read, t);
    rect(ctx, x, top, 9, 6, INK);
    rect(ctx, x + 1, top + 1, 7, 4, read ? '#5a6274' : '#3a4560');
    rect(ctx, x + 2, top + 1, 5, 3, read ? '#3a4a5a' : '#0f1830');
    if (read) {
      rect(ctx, x + 2, top + 1, 5, 1, '#8fa0b0'); rect(ctx, x + 2, top + 3, 3, 1, '#8fa0b0');
      return;
    }
    const on = Math.floor(t / 400) % 2;
    rect(ctx, x + 3, top + 2, 3, 1, on ? '#5fe0ff' : '#2a8fb0');
    rect(ctx, x + 7, top + 4, 1, 1, on ? '#ff5f6d' : '#8a2f3a');
    sparkle(ctx, x, top, t);
  }

  S.addTheme('space', {
    floor: spaceFloor, wall: spaceWall, aquarium: spaceTank, plant: spacePlant, door: spaceDoor,
    chair: spaceChair, desk: spaceDesk, rug: spaceRug, lamp: spaceLamp, night: '#05071a',
    characters: { elephant: commanderElephant, goldfish: spacefarer, dunce: robot, dunceFallen: robotFallen },
    envelope: dataPad,
  });
}());
