// EGM Office: the room drawn with smooth vector shapes (egmOffice.renderer « vector »): the characters,
// the bubbles and the classic office. The other vector rooms are in themes/vector/.
// Same coordinates and arguments as sprites.js (320 x 184 logical units), on a canvas whose context
// is scaled to the real resolution. Wired to the scene by vector.js.
(function () {
  'use strict';
  const C = {
    ink: '#2b2233', eye: '#1c1720', fishTop: '#ffab4a', fish: '#f28c28', fishDark: '#d36b14', fin: '#ffc15e', finDark: '#f0a23c',
    elTop: '#b4bdcd', el: '#98a2b6', elDark: '#7c869b', ear: '#d3a3b2', tusk: '#fbf6e6', cheek: '#f09aa8',
    skin: '#f6d0ad', skinDark: '#dfae86', willy: '#8fa3bf', willyDark: '#728aab', hair: '#6b4a35', paper: '#f8f3e6', paperDark: '#d8d0ba',
    pants: '#3b4766', shoe: '#2b2233', gold: '#e8b94f', bad: '#e5484d', ok: '#35b468', blue: '#4f8fe8', leaf: '#4aa85a', leafDark: '#2f7d41',
  };
  const TAU = Math.PI * 2;
  const paths = new Map();
  const path = (d) => { let p = paths.get(d); if (!p) paths.set(d, p = new Path2D(d)); return p; };

  // Shape helpers: ellipse, rounded rectangle, filled path, stroked path.
  /** The same « random » number for the same place, 0..999: decor details stay where they are. */
  const pick = (a, b) => Math.abs(Math.imul(a * 73 + b * 151 + 17, 2654435761) >> 7) % 1000;
  function oval(c, x, y, rx, ry, fill, turn = 0) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, TAU); c.fill(); }
  /** Rounded rectangle; `r` as in roundRect. */
  function box(c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  /** Fills an SVG path (cached). */
  function shape(c, d, fill) { c.fillStyle = fill; c.fill(path(d)); }
  /** Strokes an SVG path with round ends. */
  function line(c, d, color, width) { c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(path(d)); }
  /** Draws `fn` with its origin at (x, y). */
  function at(c, x, y, fn, { scale = 1, flip = false, turn = 0 } = {}) {
    c.save();
    c.translate(x, y);
    if (turn) c.rotate(turn);
    if (scale !== 1 || flip) c.scale(flip ? -scale : scale, scale);
    fn();
    c.restore();
  }
  /** Vertical gradient from `top` (at y0) to `bottom` (at y1). */
  function down(c, y0, y1, top, bottom) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, top); g.addColorStop(1, bottom); return g; }
  /** Soft contact shadow or glow, without a filter (filters are slow on a large canvas). */
  function soft(c, x, y, rx, ry, rgb, alpha) {
    at(c, x, y, () => {
      c.scale(1, ry / rx);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(${rgb},${alpha})`); g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.55})`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(-rx, -rx, rx * 2, rx * 2);
    });
  }
  const shadow = (c, x, y, rx, ry = rx * 0.32, alpha = 0.42) => soft(c, x, y, rx, ry, '43,22,20', alpha);
  /** Eyes close for a moment every few seconds, each character at its own time. */
  const blinks = (t, seed) => (t + seed * 137) % 4100 < 130;

  /** Vector rooms by theme name; a theme without one keeps its pixel art. */
  const THEMES = {};
  /** The vector room of the theme in use, or undefined. */
  const decor = () => THEMES[window.EGMSprites.theme()];
  /** What a character (goldfish, elephant, dunce) wears in the theme in use. */
  const worn = (who) => decor()?.wear?.[who] ?? {};
  /**
   * Adds a room: what it leaves out is drawn as in the classic office. A theme of another extension
   * is filed under « <extension id>/<name> », as in sprites.js (the panel sets window.EGMThemeSource
   * while its vector file loads).
   */
  function addTheme(name, theme) {
    const source = window.EGMThemeSource;
    THEMES[source ? `${source}/${name}` : name] = { ...THEMES.classic, sun: null, wear: {}, ...theme };
  }

  // ------------------------------------------------------------------------------------- the room

  function floor(c, w, h, top) {
    c.fillStyle = down(c, top, h, '#d3a873', '#bd8d59');
    c.fillRect(0, top, w, h - top);
    // Boards, wider towards the front, each with its own tint.
    let y = top;
    for (let row = 0; y < h; row += 1) {
      const tall = 9 + row * 0.75;
      for (let x = -((row * 37) % 60); x < w; x += 60) {
        const tint = ((row * 7 + Math.round(x) * 3) % 5 + 5) % 5;
        c.fillStyle = tint < 2 ? `rgba(110,62,24,${0.05 + tint * 0.035})` : `rgba(255,226,170,${(tint - 2) * 0.05})`;
        c.fillRect(x, y, 60, tall);
        c.fillStyle = 'rgba(92,54,24,0.26)';
        c.fillRect(x, y, 0.45, tall);
      }
      c.fillStyle = 'rgba(92,54,24,0.24)';
      c.fillRect(0, y, w, 0.45);
      c.fillStyle = 'rgba(255,236,196,0.16)';
      c.fillRect(0, y + 0.45, w, 0.5);
      y += tall;
    }
    // Shade of the wall on the floor, then the doormat of the way in (the bottom edge).
    c.fillStyle = down(c, top, top + 9, 'rgba(43,22,20,0.34)', 'rgba(43,22,20,0)');
    c.fillRect(0, top, w, 9);
    box(c, 146, h - 8, 28, 12, 2, '#5c4636');
    box(c, 147.5, h - 6.5, 25, 10, 1.4, '#7d6149');
    for (const x of [151, 156, 161, 166]) box(c, x, h - 4.6, 3, 1, 0.5, 'rgba(255,230,190,0.35)');
  }

  function windowAt(c, x, night, moon) {
    box(c, x - 2.4, 7.4, 32.8, 22.4, 2.4, '#33405f');
    box(c, x - 1.8, 6.8, 31.6, 22, 2.2, '#f0ead9');
    c.save();
    c.beginPath(); c.roundRect(x, 8.6, 28, 18.4, 1.2); c.clip();
    c.fillStyle = night ? down(c, 8, 27, '#0f1738', '#33407a') : down(c, 8, 27, '#8fd2ee', '#e2f6fb');
    c.fillRect(x, 8, 28, 20);
    if (night) {
      for (const [sx, sy, r] of [[4, 4, 0.5], [20, 5, 0.4], [9, 9, 0.35], [24, 11, 0.45], [17, 3, 0.35], [12, 5, 0.3]]) oval(c, x + sx, 8 + sy, r, r, '#f3f0ff');
      if (moon) { soft(c, x + 7, 13.5, 8, 8, '255,244,200', 0.4); oval(c, x + 7, 13.5, 2.9, 2.9, '#fff4cf'); oval(c, x + 8.4, 12.7, 2.4, 2.4, '#1c2650'); }
    } else {
      for (const [dx, dy, r] of [[7, 5.4, 2.6], [10, 4.6, 3.2], [13.4, 5.6, 2.4], [21, 8.4, 1.8], [23.4, 8, 2.3]]) oval(c, x + dx, 8.4 + dy, r * 1.2, r * 0.75, 'rgba(255,255,255,0.92)');
    }
    oval(c, x + 5, 28.6, 9, 5.2, night ? '#17264a' : '#8fcf8e');
    oval(c, x + 21, 29.4, 11, 6.6, night ? '#132040' : '#6dbb79');
    if (!night) shape(c, `M${x + 3} 8h6l-8 20h-6z`, 'rgba(255,255,255,0.28)');
    c.restore();
    box(c, x + 13.3, 8, 1.4, 19.4, 0, '#f0ead9');
    box(c, x, 16.6, 28, 1.2, 0, '#f0ead9');
    box(c, x - 3.4, 27.6, 34.8, 2.6, 1, '#fffaf0');
    box(c, x - 2.4, 30.2, 32.8, 0.9, 0.4, 'rgba(20,24,48,0.3)');
  }

  function wall(c, w, height, night) {
    c.fillStyle = down(c, 0, height, '#5c6d9b', '#7282ad');
    c.fillRect(0, 0, w, height);
    c.fillStyle = down(c, 0, 9, 'rgba(24,28,58,0.45)', 'rgba(24,28,58,0)');
    c.fillRect(0, 0, w, 9);
    // Wood panelling under a rail.
    c.fillStyle = down(c, 31, height, '#43527c', '#384569');
    c.fillRect(0, 31, w, height - 31);
    for (let x = 2; x < w; x += 16) box(c, x, 33.2, 13, 4, 0.8, 'rgba(255,255,255,0.07)');
    box(c, 0, 30.4, w, 1.3, 0, '#8b9ac2');
    for (const x of [24, 76, 228, 280]) windowAt(c, x, night, x === 228);
    c.fillStyle = '#262f4a';
    c.fillRect(0, height - 2.2, w, 2.2);
  }

  /** Sun patches on the floor under the windows (day only). */
  function sun(c) {
    for (const x of [24, 76, 228, 280]) shape(c, `M${x + 1} 42h26l-13 34h-30z`, 'rgba(255,240,196,0.13)');
  }

  function rug(c, x, y, w, h) {
    box(c, x - 11.4, y - 1, w + 24, h + 9, 5, 'rgba(43,22,20,0.22)');
    box(c, x - 12, y - 2, w + 24, h + 9, 5, '#8a4450');
    c.strokeStyle = '#e8bd68'; c.lineWidth = 1; c.beginPath(); c.roundRect(x - 9.8, y + 0.2, w + 19.6, h + 4.6, 3.4); c.stroke();
    c.strokeStyle = 'rgba(232,189,104,0.4)'; c.lineWidth = 0.5; c.beginPath(); c.roundRect(x - 7.8, y + 2.2, w + 15.6, h + 0.6, 2.4); c.stroke();
  }

  const PLANT = { leaves: [C.leafDark, C.leaf, '#5cbf6b'], pot: ['#d98256', '#b0572f'], rim: '#e39468' };
  function plant(c, x, y, t, k = PLANT) {
    const sway = Math.sin(t / 1300 + x) * 0.05;
    shadow(c, x + 6.5, y + 16.4, 8, 2.4);
    at(c, x + 6, y + 10, () => {
      for (const [turn, tall, color] of [[-0.95, 8, k.leaves[0]], [0.95, 8, k.leaves[0]], [-0.5, 10.6, k.leaves[1]], [0.5, 10.6, k.leaves[1]], [0, 12, k.leaves[2]]]) {
        at(c, 0, 0, () => { oval(c, 0, -tall / 2, 2.1, tall / 2, color); line(c, `M0 -1V${-tall + 2}`, 'rgba(255,255,255,0.22)', 0.4); }, { turn: turn + sway * (1 + Math.abs(turn)) });
      }
    });
    c.fillStyle = down(c, y + 9, y + 17, ...k.pot);
    c.fill(path(`M${x + 1.6} ${y + 10}h8.8l-1.2 6q-.2 1 -1.2 1h-4q-1 0 -1.2 -1z`));
    box(c, x + 0.8, y + 8.8, 10.4, 2.3, 1, k.rim);
  }

  function aquarium(c, x, y, t) {
    box(c, x - 2, y - 1.6, 44, 24.4, 3.4, 'rgba(20,24,48,0.35)');
    box(c, x - 2, y - 2.4, 44, 24.4, 3.4, '#f0ead9');
    tank(c, x, y, t);
  }

  const TANK = { tall: 20, water: ['#8adcf2', '#3c9fcf'], sand: ['#e9c983', '#dcb76c'], stones: ['#8794a8', '#a3aec0'], weeds: [C.leafDark, C.leaf], shine: 1 };
  /** What is behind the glass, 40 wide: water, sand, weeds, bubbles and the goldfish swimming to and fro. */
  function tank(c, x, top, t, k = TANK) {
    c.save();
    c.beginPath(); c.roundRect(x, top - 0.4, 40, k.tall + 0.4, 2); c.clip();
    const y = top + k.tall - 20; // measured from the bottom
    c.fillStyle = down(c, top, y + 20, ...k.water);
    c.fillRect(x, y - 1, 40, 22);
    for (const [dx, wide, s] of [[4, 5, 0], [17, 7, 2], [30, 4, 4]]) shape(c, `M${x + dx} ${y - 1}h${wide}l-5 22h-${wide}z`, `rgba(255,255,255,${((0.1 + 0.05 * Math.sin(t / 900 + s)) * k.shine).toFixed(3)})`);
    oval(c, x + 10, y + 21, 14, 4, k.sand[0]); oval(c, x + 31, y + 21, 13, 4.6, k.sand[1]);
    oval(c, x + 24, y + 17.4, 2.6, 1.7, k.stones[0]); oval(c, x + 27, y + 18, 1.9, 1.3, k.stones[1]);
    for (const [dx, tall, color] of [[5, 9, k.weeds[0]], [8, 12, k.weeds[1]], [34, 10, k.weeds[1]], [36.6, 7, k.weeds[0]]]) {
      const s = Math.sin(t / 700 + dx) * 1.3;
      c.strokeStyle = color; c.lineWidth = 1.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + dx, y + 19); c.quadraticCurveTo(x + dx - s, y + 19 - tall / 2, x + dx + s, y + 19 - tall); c.stroke();
    }
    // The goldfish: to and fro, its tail beating.
    const right = Math.cos(t / 1100) > 0;
    at(c, x + 20 + Math.sin(t / 1100) * 11, y + 9 + Math.sin(t / 420) * 1.3, () => {
      at(c, -2.8, 0, () => shape(c, 'M0 0q-3 -3.4 -4 -2.2q.8 2.2 0 4.4q1 1.2 4 -2.2z', C.fin), { turn: Math.sin(t / 110) * 0.3 });
      shape(c, 'M-1.4 -1.4q1.6 -2.2 3 -.4z', C.fin);
      oval(c, 0, 0, 3.6, 2.2, C.fish); oval(c, 0, -0.7, 2.6, 1, 'rgba(255,220,150,0.45)');
      oval(c, 1.9, -0.4, 0.75, 0.75, '#fff'); oval(c, 2.1, -0.4, 0.4, 0.4, C.eye);
    }, { flip: !right });
    for (let i = 0; i < 4; i += 1) {
      const up = ((t / 2600) + i / 4) % 1;
      c.globalAlpha = 1 - up;
      oval(c, x + 13 + Math.sin(up * 9 + i) * 1.1, y + 17 - up * 16, 0.5 + up * 0.5, 0.5 + up * 0.5, 'rgba(255,255,255,0.8)');
      c.globalAlpha = 1;
    }
    shape(c, `M${x + 3} ${y - 1}h7l-9 22h-7z`, `rgba(255,255,255,${0.16 * k.shine})`);
    c.restore();
  }

  /** The colour of the stage around a lamp at (x, y), on the wall and on the floor under it. */
  function lampGlow(c, x, y, light) {
    if (!light) return;
    c.globalAlpha = Math.max(0, light.strength);
    const rgb = [1, 3, 5].map((i) => parseInt(light.color.slice(i, i + 2), 16)).join(',');
    soft(c, x, y, 17, 17, rgb, 0.55);
    soft(c, x, 47, 25, 8, rgb, 0.3);
    c.globalAlpha = 1;
  }

  /** Wall lamp between two windows; light = { color, strength } while the stage colours the room. */
  function lamp(c, x, light) {
    lampGlow(c, x, 20, light);
    box(c, x - 1.1, 21, 2.2, 5, 1, '#d9ad54');
    shape(c, `M${x - 2.6} 14.4h5.2l1.9 7q-4.5 1.6 -9 0z`, light ? '#fff6dc' : '#cfc9b6');
    if (light) { c.globalAlpha = 0.55; shape(c, `M${x - 2.6} 14.4h5.2l1.9 7q-4.5 1.6 -9 0z`, light.color); c.globalAlpha = 1; }
  }

  function chair(c, x, y, colors = ['#8f7bb0', '#5f4d7e']) {
    shadow(c, x, y + 1, 9, 3, 0.25);
    c.fillStyle = down(c, y - 18, y - 2, ...colors);
    c.beginPath(); c.roundRect(x - 7.4, y - 17.4, 14.8, 16, 4.6); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.13)';
    c.beginPath(); c.roundRect(x - 5.4, y - 15.8, 10.8, 3, 1.5); c.fill();
  }

  function keyboard(c, x, y, [edge, body, key] = ['#b7b2a6', '#efeade', 'rgba(60,60,80,0.2)']) {
    box(c, x - 5.4, y + 0.6, 10, 2.7, 0.8, edge); box(c, x - 5.4, y + 0.2, 10, 2.5, 0.8, body);
    for (let i = 0; i < 4; i += 1) box(c, x - 4.6 + i * 2.2, y + 0.8, 1.6, 1.2, 0.3, key);
  }

  const SCREEN = { glow: '110,240,190', bright: 0.3, stand: '#1d2530', frame: '#26303d', on: '#5fd9a6', off: '#3a4a58', text: '#1f7a5a' };
  /** Monitor on the right of a desk, so the person behind it stays visible; lit while they work. */
  function monitor(c, x, y, lit, t, k = SCREEN) {
    if (lit) soft(c, x + 10, y - 4, 12, 10, k.glow, k.bright);
    box(c, x + 8.7, y - 1.6, 3, 2, 0.4, k.stand); oval(c, x + 10.2, y + 0.6, 3, 0.9, k.stand);
    box(c, x + 4.5, y - 9.6, 11.4, 8.6, 1.7, k.frame);
    box(c, x + 5.4, y - 8.7, 9.6, 6.7, 1, lit ? k.on : k.off);
    if (lit) {
      const go = Math.floor(t / 260);
      for (let i = 0; i < 3; i += 1) box(c, x + 6.4, y - 7.6 + i * 1.8, 3 + ((go + i * 5) * 7 % 5), 0.75, 0.35, k.text);
    }
    shape(c, `M${x + 6} ${y - 8.7}h3.2l-2.8 6.7h-1z`, 'rgba(255,255,255,0.16)');
  }

  const WOOD = { front: ['#a9713f', '#7c4c28'], drawer: 'rgba(60,30,12,0.22)', knob: '#e8bd68', edge: '#8f5a30', top: ['#e0ab6e', '#cd9155'], shine: 'rgba(255,240,205,0.5)' };
  /** Wooden desk seen from slightly above: its top, then its thick front with two drawers. */
  function woodDesk(c, x, y, k = WOOD) {
    shadow(c, x, y + 13.4, 21, 4.4, 0.5);
    c.fillStyle = down(c, y + 4, y + 14, ...k.front);
    c.beginPath(); c.roundRect(x - 15, y + 2, 30, 12, [0, 0, 2.4, 2.4]); c.fill();
    box(c, x - 13, y + 6.8, 8.6, 5.2, 0.9, k.drawer); box(c, x + 4.4, y + 6.8, 8.6, 5.2, 0.9, k.drawer);
    oval(c, x - 8.7, y + 8.6, 1, 0.5, k.knob); oval(c, x + 8.7, y + 8.6, 1, 0.5, k.knob);
    box(c, x - 16, y - 2.6, 32, 8, 2.4, k.edge);
    c.fillStyle = down(c, y - 3, y + 5, ...k.top);
    c.beginPath(); c.roundRect(x - 16, y - 3.4, 32, 7.6, 2.4); c.fill();
    box(c, x - 14.4, y - 2.9, 28.8, 0.8, 0.4, k.shine);
  }

  /** The classic desk: keyboard, a sheet headed with the lens colour, monitor. */
  function desk(c, x, y, accent, lit, t) {
    woodDesk(c, x, y);
    keyboard(c, x, y);
    at(c, x - 10.4, y, () => { box(c, -3.2, -2, 6.4, 5, 0.5, C.paper); box(c, -3.2, -2, 6.4, 1.2, 0.4, accent); box(c, -2.3, 0.3, 4.4, 0.4, 0.2, '#b9b1a0'); box(c, -2.3, 1.4, 3.2, 0.4, 0.2, '#b9b1a0'); }, { turn: -0.07 });
    monitor(c, x, y, lit, t);
  }

  // ------------------------------------------------------------------------------- the characters
  // A theme dresses them (`wear`), around the same bodies. Every hook gets a view: { side, back,
  // seated, walking, t }, plus mode for the elephant and asleep, angry, carrying for Willy:
  //   goldfish: over(c, view) once it is drawn; hat: true hides its back fin under a hat
  //   elephant: body(c, view) on its body, under the head; head(c, view) over the head, (0, 0) at its top
  //             middle (it nods with the head); sleeve: colour of its sleeves
  //   dunce:    body(c, view) on its shirt; cap(c, view) in place of the paper cone (view.fallen once it
  //             lies on the floor); fallen(c, t) around it on the floor; or, to be another character,
  //             draw(c, x, y, dir, walking, seated, t, pose) and drawFallen(c, x, y, dir, t) instead of him

  /** Two legs: swinging when seen from the side, lifted in turn when seen from the front. */
  function legs(c, moving, t, side, color, gap = 2, top = 5.6) {
    const s = moving ? Math.sin((t / 420) * TAU) : 0;
    for (const k of [-1, 1]) {
      const lift = side ? 0 : Math.max(0, s * k) * 2.4;
      at(c, side ? k * 0.5 : k * gap, top, () => {
        box(c, -1.25, 0, 2.5, 4 - lift, 1.1, color);
        oval(c, side ? 0.7 : k * 0.2, 4 - lift, 1.8, 1, C.shoe);
      }, { turn: side ? s * k * 0.8 : 0 });
    }
  }

  function goldfish(c, x, y, shirt, dir, walking, seated, t, alpha = 1) {
    c.save();
    c.globalAlpha *= alpha;
    const side = dir === 'left' || dir === 'right';
    const back = dir === 'up';
    const swing = walking ? Math.sin((t / 420) * TAU) : 0;
    // Its own rhythm, from its colour (not from where it is: it walks).
    const seed = parseInt(shirt.slice(1), 16) % 97;
    const wear = worn('goldfish');
    const flutter = Math.sin(t / (walking ? 90 : 260) + seed) * 0.16;
    if (!seated) shadow(c, x, y + 10.2, 7, 2.2);
    at(c, x, y - (walking ? Math.abs(swing) * 0.6 : 0), () => {
      if (!seated) legs(c, walking, t, side, C.pants);
      const arm = (k) => at(c, k * (side ? 0.6 : 3.9), 1.4, () => { box(c, -1.1, 0, 2.2, 4.4, 1.1, shirt); box(c, -1.1, 0, 2.2, 4.4, 1.1, 'rgba(20,10,40,0.12)'); oval(c, 0, 4.6, 1.15, 1.1, C.fish); }, { turn: side ? -swing * k * 0.7 : -k * 0.14 + swing * 0.2 });
      if (side) arm(-1);
      const wide = side ? 3.5 : 4.4;
      box(c, -wide, -0.6, wide * 2, 7.8, 2.6, shirt);
      box(c, -wide, 3.4, wide * 2, 3.8, [0, 0, 2.6, 2.6], 'rgba(20,10,40,0.13)');
      if (!back && !side) { shape(c, 'M-2.4 -.4L0 2.2L2.4 -.4z', '#fff'); if (!seated) shape(c, 'M-.6 1.2h1.2l.4 3l-1 1l-1 -1z', 'rgba(20,10,40,0.35)'); }
      if (side) arm(1); else { arm(-1); arm(1); }
      const head = down(c, -10.4, 0.8, C.fishTop, '#ec7f1e');
      if (side) {
        // Profile, facing right: tail behind, back fin, one big eye, a small mouth.
        at(c, -4.6, -4.2, () => { shape(c, 'M.6 0q-3 -4.8 -5.4 -4q1.4 2 .8 4q.6 2 -.8 4q2.4 .8 5.4 -4z', C.fin); line(c, 'M-.6 -.6l-2.6 -1.8M-.6 .6l-2.6 1.8', C.finDark, 0.45); }, { turn: flutter * 1.6 });
        if (!wear.hat) shape(c, 'M-3.6 -7.6q.4 -4.8 4.2 -5q-.8 1.6 2 4z', C.fin);
        c.fillStyle = head; c.fill(path('M-5.4 -4.4q.4 -5.4 5.6 -5.4q4.6 0 5.8 4q1 .8 .2 1.6q-1 4.6 -6 4.6q-5 0 -5.6 -4.8z'));
        shape(c, 'M-4.6 -1.8q4 2.4 9.6 -.4q-1.2 2.8 -4.8 2.8q-3.4 0 -4.8 -2.4z', 'rgba(200,90,10,0.35)');
        at(c, -0.8, -2.8, () => shape(c, 'M0 0q-3.4 -.6 -3.6 1.4q1.6 1.6 3.6 .4z', C.fin), { turn: flutter });
        if (blinks(t, seed)) line(c, 'M1.2 -5.6h2.8', C.eye, 0.7);
        else { oval(c, 2.6, -5.8, 1.9, 2.1, '#fff'); oval(c, 3.3, -5.6, 1, 1.2, C.eye); oval(c, 3.6, -6.1, 0.35, 0.35, '#fff'); }
        line(c, 'M3.6 -2.5q1 .5 1.9 -.2', '#9c460a', 0.55);
      } else {
        for (const k of [-1, 1]) at(c, k * 5, -4, () => { shape(c, 'M0 -1.6q4 -2.2 4.2 .4q-.6 .9 0 1.8q-.4 2.4 -4.2 .8z', C.fin); line(c, 'M1 -.4l2 -.4M1 .6l2 .5', C.finDark, 0.4); }, { flip: k < 0, turn: k * flutter });
        // Back fin on top of the head: one soft wave, leaning with the water.
        if (!wear.hat) at(c, 0, -8.6, () => { shape(c, 'M-3.4 .8Q-3 -3.6 1.2 -5Q3 -5.4 2.5 -4Q2.2 -3 3 -2.2Q3.8 -1 3.2 .8z', C.fin); line(c, 'M-1.2 -.6Q-.8 -2.4 .8 -3.4M.8 -.6Q1 -1.6 1.6 -2.2', C.finDark, 0.45); }, { turn: flutter * 0.5 });
        oval(c, 0, -4.6, 5.8, 5.4, head);
        if (back) {
          // From behind: the tail fin down the back of the head.
          at(c, 0, -5, () => { shape(c, 'M0 -2.4q-3 3.6 -2.8 6.6q1.6 -1.2 2.8 .4q1.2 -1.6 2.8 -.4q.2 -3 -2.8 -6.6z', C.fin); line(c, 'M0 -.6v3.4', C.finDark, 0.5); }, { turn: flutter });
        } else {
          shape(c, 'M-5.2 -2.4q5.2 3.6 10.4 0q-1 3.2 -5.2 3.2q-4.2 0 -5.2 -3.2z', 'rgba(200,90,10,0.35)');
          oval(c, -2, -8, 2.2, 0.9, 'rgba(255,255,255,0.32)', -0.2);
          if (blinks(t, seed)) line(c, 'M-3.4 -5.2h2.6M.8 -5.2h2.6', C.eye, 0.7);
          else {
            // At its desk, it looks down at the keyboard, then up at its screen.
            const up = Math.sin(t / 1500 + seed) > 0;
            const lx = seated ? (up ? 0.55 : 0) : 0;
            const ly = seated ? (up ? -0.1 : 0.6) : 0;
            for (const k of [-1, 1]) { oval(c, k * 2.15, -5.4, 1.95, 2.15, '#fff'); oval(c, k * 1.95 + lx, -5.2 + ly, 1.05, 1.2, C.eye); oval(c, k * 1.95 + lx + 0.35, -5.7 + ly, 0.36, 0.36, '#fff'); }
          }
          line(c, 'M-1.1 -2.2q1.1 1 2.2 0', '#9c460a', 0.55);
        }
      }
      wear.over?.(c, { side, back, seated, walking, t });
    }, { flip: dir === 'left' });
    c.restore();
  }

  function elephant(c, x, y, mode, t, walk = null) {
    const dir = walk?.dir ?? 'down';
    const side = dir === 'left' || dir === 'right';
    const back = dir === 'up';
    const asleep = mode === 'sleep';
    const breath = Math.sin(t / 900);
    const swing = walk?.moving ? Math.sin((t / 560) * TAU) : 0;
    const flap = asleep ? 0 : mode === 'happy' ? Math.sin(t / 130) * 0.16 : Math.sin(t / 700) * 0.05 + swing * 0.05;
    const sink = asleep ? 1 + breath * 0.5 : mode === 'upset' ? 0.7 : 0;
    if (walk) shadow(c, x, y + 14, 10, 3);
    const wear = worn('elephant');
    const view = { side, back, seated: !walk, walking: !!walk?.moving, mode, t };
    const arm = () => { box(c, -1.4, 0, 2.8, 5, 1.4, C.elDark); if (wear.sleeve) box(c, -1.6, -0.3, 3.2, 3.8, 1.3, wear.sleeve); };
    const skin = down(c, -10, 4, C.elTop, C.el);
    const trunk = (d) => { line(c, d, C.elDark, 3.1); line(c, d, '#a3adbf', 2); };
    at(c, x, y - Math.abs(swing) * 0.5, () => {
      if (walk) for (const k of [-1, 1]) at(c, side ? k * 2.2 : k * 3, 9.4, () => { box(c, -2, 0, 4, 4.6 - (side ? 0 : Math.max(0, swing * k) * 2.4), 1.6, C.elDark); }, { turn: side ? swing * k * 0.6 : 0 });
      if (side) {
        // Profile, facing right.
        at(c, -5.6, 6, () => line(c, 'M0 0q-2 1.4 -1.6 3.6', C.elDark, 0.9), { turn: swing * 0.2 });
        c.fillStyle = down(c, 2, 12, C.el, C.elDark); c.beginPath(); c.roundRect(-5.8, 2, 11, 9.4, 4.4); c.fill();
        wear.body?.(c, view);
        at(c, 6, -0.6, () => trunk('M0 -.6q2.6 1.4 2.4 4.6q0 2.2 1.8 2.2'), { turn: swing * 0.12 + Math.sin(t / 600) * 0.06 });
        oval(c, 1.8, -2.6, 6, 5.8, skin);
        line(c, 'M4.6 1.6q.6 1.8 2.2 1.8', C.tusk, 1.1);
        at(c, -1.4, -2.6, () => { oval(c, -1.2, 0.4, 4.2, 5, C.elDark); oval(c, -1, 0.6, 2.9, 3.7, C.ear); }, { turn: flap * 2 });
        if (blinks(t, 3)) line(c, 'M4 -3.6h1.8', C.eye, 0.7); else { oval(c, 5, -3.6, 0.95, 1.2, C.eye); oval(c, 5.3, -4, 0.35, 0.35, '#fff'); }
        oval(c, 4, -0.6, 1.3, 0.8, 'rgba(240,154,168,0.7)');
        at(c, 0.4, 5, arm, { turn: -swing * 0.5 });
        if (wear.head) at(c, 1.8, -8.4, () => wear.head(c, view));
        return;
      }
      c.fillStyle = down(c, 2, 12, C.el, C.elDark); c.beginPath(); c.roundRect(-6.8, 2.4, 13.6, 9, 4.2); c.fill();
      wear.body?.(c, view);
      if (walk) for (const k of [-1, 1]) at(c, k * 6, 4.4, arm, { turn: -k * 0.2 + swing * 0.3 });
      at(c, 0, sink, () => {
        for (const k of [-1, 1]) at(c, k * 4.4, -2.6, () => { oval(c, 4.4, 0.4, 5, 5.7, C.elDark); if (!back) oval(c, 4.2, 0.7, 3.5, 4.2, C.ear); }, { flip: k < 0, turn: k * flap });
        oval(c, 0, -2.6, 6.6, 6.3, skin);
        oval(c, -1.6, -7, 2.8, 1, 'rgba(255,255,255,0.3)', -0.15);
        const head = () => { if (wear.head) at(c, 0, -8.9, () => wear.head(c, view)); };
        if (back) { line(c, 'M0 6q.8 2 0 4', C.elDark, 0.9); head(); return; }
        if (asleep) line(c, 'M-4 -2.6q1.1 1 2.2 0M1.8 -2.6q1.1 1 2.2 0', C.eye, 0.7);
        else if (mode === 'happy') line(c, 'M-4 -2.6q1.1 -1.6 2.2 0M1.8 -2.6q1.1 -1.6 2.2 0', C.eye, 0.8);
        else if (blinks(t, 3)) line(c, 'M-3.9 -3h2M1.9 -3h2', C.eye, 0.7);
        else for (const k of [-1, 1]) { const ly = mode === 'typing' ? 0.35 : mode === 'waiting' ? -0.3 : 0; oval(c, k * 2.9, -3 + ly, 1, 1.25, C.eye); oval(c, k * 2.9 + 0.35, -3.45 + ly, 0.36, 0.36, '#fff'); }
        if (mode === 'upset') line(c, 'M-4.6 -5.6l2.8 1.2M4.6 -5.6l-2.8 1.2', C.elDark, 0.8);
        if (mode === 'waiting') line(c, 'M-4.2 -5.4q1.2 -1 2.4 -.5M4.2 -5.7q-1.2 -1 -2.4 -.5', C.elDark, 0.6);
        oval(c, -4.1, -0.4, 1.4, 0.9, 'rgba(240,154,168,0.75)'); oval(c, 4.1, -0.4, 1.4, 0.9, 'rgba(240,154,168,0.75)');
        line(c, 'M-2.7 1.8q-.1 1.9 -1.5 2.4M2.7 1.8q.1 1.9 1.5 2.4', C.tusk, 1.2);
        // The trunk hangs, swings while it types, goes up when it is happy.
        const curl = mode === 'happy' ? 'M0 -1q-.4 3.4 2.4 3.6q2.8 0 2.8 -3' : 'M0 -1v4.6q0 2.6 -2 2.6';
        at(c, 0, 0, () => { trunk(curl); line(c, 'M-1 1.2h2M-1 2.8h2', 'rgba(70,78,98,0.4)', 0.35); }, { turn: mode === 'typing' ? Math.sin(t / 240) * 0.07 : asleep ? 0 : Math.sin(t / 800) * 0.05 });
        head();
      });
    }, { scale: 1.08, flip: dir === 'left' });
  }

  /** Hands on the keyboard, drawn over the desk: they tap in turn while it types. */
  function hands(c, x, y, color, t, busy) {
    for (const k of [-1, 1]) oval(c, x + k * 2.9 - 0.4, y - (busy ? Math.max(0, Math.sin(t / 85 + k * 1.6)) * 0.9 : 0), 1.55, 1.2, color);
  }

  /** The dunce cap. */
  function cap(c) {
    c.fillStyle = C.paper; c.fill(path('M-4.6 .4L-.2 -11.4Q0 -11.8 .3 -11.4L4.6 .4z'));
    shape(c, 'M.1 -11.6Q.3 -11.6 .4 -11.2L4.6 .4H1.4z', 'rgba(90,70,30,0.12)');
    shape(c, 'M-3.9 -1.5h7.8l.5 1.4h-8.8z', C.bad);
    box(c, -5.3, -0.3, 10.6, 1.4, 0.7, C.paperDark);
  }

  /**
   * `pose`: asleep, carrying (the coffee tray), angry (stamps its feet, after too many falls) or party
   * (jumps for joy: `y` already goes up and down). A room may draw another character instead (wear.dunce.draw).
   */
  function dunce(c, x, y, dir, walking, seated, t, pose = {}) {
    const wear = worn('dunce');
    if (wear.draw) { c.save(); wear.draw(c, x, y, dir, walking, seated, t, pose); c.restore(); return; }
    const { asleep = false, carrying = false, angry = false } = pose;
    const side = dir === 'left' || dir === 'right';
    const back = dir === 'up';
    const swing = walking ? Math.sin((t / 480) * TAU) : 0;
    const view = { side, back, seated, walking, asleep, angry, carrying, t };
    const nod = asleep ? 0.7 + Math.sin(t / 1000) * 0.5 : 0;
    if (!seated) shadow(c, x, y + 10.2, 7, 2.2);
    at(c, x, y - Math.abs(swing) * 0.6, () => {
      if (!seated) legs(c, walking || angry, t, side, C.pants);
      const arm = (k) => at(c, k * (side ? 0.6 : 3.9), 1.4, () => { box(c, -1.1, 0, 2.2, 4.4, 1.1, C.willyDark); oval(c, 0, 4.6, 1.1, 1.1, C.skin); }, { turn: angry ? -k * (0.75 + Math.sin(t / 60 + k) * 0.25) : carrying && side ? -1.25 : side ? -swing * k * 0.7 : -k * 0.14 + swing * 0.2 });
      if (side) arm(-1);
      const wide = side ? 3.5 : 4.4;
      c.fillStyle = down(c, -1, 7, '#a2b5cf', C.willy); c.beginPath(); c.roundRect(-wide, -0.6, wide * 2, 7.8, 2.6); c.fill();
      if (!back && !side) { shape(c, 'M-2 -.5L0 1.4L2 -.5z', '#fff'); line(c, 'M0 2.6v3.4', C.willyDark, 0.5); }
      if (side) arm(1); else { arm(-1); arm(1); }
      wear.body?.(c, view);
      if (carrying && side) { oval(c, 6.4, 2.2, 3.2, 0.8, '#8f5a30'); at(c, 5, -0.8, () => coffeeCup(c, 0, 0, t)); }
      at(c, 0, nod, () => {
        if (side) {
          oval(c, 0, -3.6, 4.9, 4.7, C.hair); oval(c, 0.8, -3.3, 4.5, 4.4, C.skin); oval(c, 5, -2.8, 0.9, 0.7, C.skin);
          if (blinks(t, 9)) line(c, 'M2 -3.8h1.6', C.eye, 0.6); else { oval(c, 2.8, -3.8, 0.75, 1, C.eye); oval(c, 3, -4.1, 0.28, 0.28, '#fff'); }
          line(c, 'M2.4 -1.3q.9 .8 1.9 0', '#a8503f', 0.6); oval(c, 1.4, -2, 1, 0.65, 'rgba(240,140,140,0.6)');
          oval(c, -1.4, -3, 0.9, 1.3, C.skinDark);
        } else {
          for (const k of [-1, 1]) oval(c, k * 4.7, -3, 1, 1.3, C.skinDark);
          oval(c, 0, -3.8, 5, 4.7, C.hair);
          if (!back) {
            oval(c, 0, -3.2, 4.6, 4.2, C.skin);
            if (asleep) line(c, 'M-2.8 -3.2q.8 .8 1.6 0M1.2 -3.2q.8 .8 1.6 0', C.eye, 0.6);
            else if (blinks(t, 9)) line(c, 'M-2.7 -3.4h1.5M1.2 -3.4h1.5', C.eye, 0.6);
            else for (const k of [-1, 1]) { oval(c, k * 1.9, -3.6, 0.8, 1.05, C.eye); oval(c, k * 1.9 + 0.25, -3.95, 0.28, 0.28, '#fff'); }
            if (asleep) oval(c, 0, -1, 0.6, 0.7, '#a8503f'); else line(c, angry ? 'M-1.3 -.7q1.3 -1.3 2.6 0' : 'M-1.2 -1.5q1.2 1.2 2.4 0', '#a8503f', 0.6);
            if (angry) line(c, 'M-3.3 -5.5L-1.1 -4.7M3.3 -5.5L1.1 -4.7', C.hair, 0.7);
            const cheek = angry ? 'rgba(232,84,72,0.75)' : 'rgba(240,140,140,0.6)';
            oval(c, -3.1, -1.9, 1.1, 0.7, cheek); oval(c, 3.1, -1.9, 1.1, 0.7, cheek);
          }
        }
        at(c, side ? -0.3 : 0, -6.6, () => (wear.cap ?? cap)(c, view), { turn: asleep ? 0.2 : Math.sin(t / 500) * 0.05 + swing * 0.05 });
      });
    }, { flip: dir === 'left' });
  }

  /** The dunce on the floor, after his fall. */
  function dunceFallen(c, x, y, dir, t) {
    const wear = worn('dunce');
    if (wear.drawFallen) { c.save(); wear.drawFallen(c, x, y, dir, t); c.restore(); return; }
    shadow(c, x, y + 10, 14, 3);
    at(c, x, y + 6.6, () => {
      for (const k of [-1, 1]) at(c, -5, k * 1.5, () => { box(c, -5, -1.2, 5.6, 2.4, 1.1, C.pants); oval(c, -5.2, 0, 1, 1.7, C.shoe); }, { turn: k * (0.12 + Math.sin(t / 120) * 0.08) });
      box(c, -6, -3.6, 8.6, 7.2, 2.6, C.willy); box(c, -5, 2, 6.4, 2, 1, C.willyDark);
      oval(c, 5.4, -0.6, 4.7, 4.9, C.hair); oval(c, 5.9, 0, 4.3, 4.3, C.skin);
      line(c, 'M4.2 -2.3l1.6 1.6M5.8 -2.3l-1.6 1.6M7.4 -2.3l1.6 1.6M9 -2.3l-1.6 1.6', C.eye, 0.6);
      oval(c, 6.6, 1.8, 0.9, 0.7, '#a8503f');
      at(c, 15, 3, () => (wear.cap ?? cap)(c, { side: false, back: false, seated: false, walking: false, fallen: true, t }), { turn: 1.45 + Math.sin(t / 200) * 0.09, scale: 0.85 });
      wear.fallen?.(c, t);
    }, { flip: dir === 'left' });
  }

  // ---------------------------------------------------------------------- things on desks, bubbles

  /** Rising steam over a hot cup. */
  function steam(c, x, y, t) {
    for (const k of [0, 1]) {
      const s = Math.sin(t / 380 + k * 2) * 0.9;
      c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 0.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + k * 1.7, y); c.quadraticCurveTo(x + k * 1.7 + s, y - 1.8, x + k * 1.7 - s * 0.6, y - 3.6); c.stroke();
    }
  }
  /** A cup of coffee, steaming. */
  function coffeeCup(c, x, y, t) {
    c.strokeStyle = '#fffaf0'; c.lineWidth = 0.8; c.beginPath(); c.arc(x + 4.3, y + 1.6, 1.1, 0, TAU); c.stroke();
    box(c, x, y, 4.4, 3.6, [0.4, 0.4, 1.4, 1.4], '#fffaf0'); oval(c, x + 2.2, y + 0.2, 2.2, 0.7, '#7a4a2a');
    steam(c, x + 1.3, y - 1, t);
  }
  /** A sheet held up to read. */
  function heldSheet(c, x, y, t) {
    at(c, x, y, () => {
      box(c, -5.6, -0.6, 11.2, 9.4, 0.9, 'rgba(43,34,51,0.25)'); box(c, -5.8, -1.2, 11.6, 9.4, 0.9, C.paper);
      const s = Math.floor(t / 600) % 3;
      for (let i = 0; i < 4; i += 1) box(c, -4.4, 0.4 + i * 1.8, (i + s) % 3 === 1 ? 5.4 : 8.6, 0.75, 0.35, '#a9a1b4');
    }, { turn: Math.sin(t / 900) * 0.03 });
  }
  /** A stack of `n` sheets on the desk. */
  function sheets(c, x, y, n) {
    for (let i = 0; i < n; i += 1) { box(c, x + (i % 2) * 0.9, y - 1.2 - i * 1.3, 8.4, 2.2, 0.5, C.paperDark); box(c, x + (i % 2) * 0.9, y - 1.6 - i * 1.3, 8.4, 2, 0.5, C.paper); }
  }

  /** A report waiting on a desk, drawn by `paint` around (0, 0), about 10 x 7: it bobs and sparkles until it is read. */
  function report(c, x, y, read, t, paint) {
    const bob = read ? 0 : Math.abs(Math.sin(t / 420)) * 1.3;
    if (!read) soft(c, x + 4.8, y + 2.4, 11, 8, '255,220,120', 0.32 + 0.14 * Math.sin(t / 420));
    at(c, x + 4.7, y + 3 - bob, () => { box(c, -5.2, -2.6, 10.6, 6.8, 1, 'rgba(43,22,20,0.28)'); paint(); });
    if (read) return;
    const k = (t % 2700) / 900;
    if (k < 1) at(c, x + 10.4, y - 2.6, () => shape(c, 'M0 -2.4Q.3 -.3 2.4 0Q.3 .3 0 2.4Q-.3 .3 -2.4 0Q-.3 -.3 0 -2.4z', '#ffe48a'), { scale: Math.sin(k * Math.PI) + 0.01, turn: k });
  }
  const LETTER = { paper: '#fffdf2', flap: '#efe6cc', fold: '#c9bd9c', seal: C.bad, open: ['#d8d2c4', '#bdb6a6', '#c6bfaf', '#f1ecdf'] };
  /** An envelope: closed with a seal until it is read, then open and greyed. */
  function envelope(c, x, y, read, t, k = LETTER) {
    report(c, x, y, read, t, () => {
      if (read) {
        shape(c, 'M-5 -2.8L0 -6.4L5 -2.8z', k.open[1]); box(c, -3.8, -4.4, 7.6, 5, 0.4, k.open[3]);
        box(c, -5.2, -3.2, 10.4, 6.8, 1, k.open[0]); shape(c, 'M-5 3L0 -.4L5 3z', k.open[2]);
        return;
      }
      box(c, -5.2, -3.2, 10.4, 6.8, 1, k.paper);
      shape(c, 'M-4.8 -3.1L0 1.2L4.8 -3.1z', k.flap); line(c, 'M-4.8 -2.9L0 1.2L4.8 -2.9', k.fold, 0.4);
      oval(c, 0, 0.9, 1.45, 1.45, k.seal); oval(c, -0.4, 0.5, 0.45, 0.35, 'rgba(255,255,255,0.5)');
    });
  }

  const face = (c) => { oval(c, 0, 0, 4.1, 4.1, '#f7c948'); oval(c, -1.2, -1.8, 1.8, 0.9, 'rgba(255,255,255,0.35)'); };
  const note = (c, x, y) => { oval(c, x, y, 1.45, 1.1, C.blue, -0.3); };
  /** What each bubble holds, around (0, 0), about 10 x 8. */
  const ICONS = {
    thinking: (c, t) => { for (let i = 0; i < 3; i += 1) { const k = Math.max(0, Math.sin(t / 220 - i * 0.9)); oval(c, (i - 1) * 3.2, -k * 1.2, 1.15, 1.15, k > 0.3 ? C.ink : '#b9b3c4'); } },
    question: (c) => { line(c, 'M-1.9 -2q.1 -1.8 2 -1.8q2 0 2 1.7q0 1.2 -1.2 1.8q-.9 .5 -.9 1.5', '#ef9f1f', 1.4); oval(c, 0, 3.6, 0.85, 0.85, '#ef9f1f'); },
    ok: (c) => line(c, 'M-3 .3L-.8 2.6L3.2 -2.4', C.ok, 1.7),
    cup: (c) => { line(c, 'M-2.6 -2.6q-2 0 -1.6 1.4q.4 1.4 2 1.4M2.6 -2.6q2 0 1.6 1.4q-.4 1.4 -2 1.4', '#c9942f', 0.7); shape(c, 'M-2.9 -3.6h5.8q0 4.6 -2.3 5.2v1.2h1.4v1.1h-4v-1.1h1.4v-1.2q-2.3 -.6 -2.3 -5.2z', C.gold); box(c, -1.8, -2.8, 0.9, 2.4, 0.4, 'rgba(255,255,255,0.6)'); },
    bad: (c) => { box(c, -0.9, -3.6, 1.8, 4.6, 0.9, C.bad); oval(c, 0, 2.8, 1.05, 1.05, C.bad); },
    paper: (c) => { box(c, -3, -3.8, 6, 7.6, 0.7, '#e9e2d0'); for (const y of [-2.2, -0.6, 1]) box(c, -2, y, y === 1 ? 2.6 : 4, 0.7, 0.3, '#9a93a6'); },
    read: (c, t) => { box(c, -4.4, -2.4, 7, 0.8, 0.4, '#c9c4d1'); box(c, -4.4, 0, 8, 0.8, 0.4, '#c9c4d1'); at(c, Math.sin(t / 420) * 1.8, -0.4, () => { line(c, 'M1.6 1.7L3.2 3.4', '#7a4a2a', 1.2); oval(c, 0, 0, 2.7, 2.7, C.ink); oval(c, 0, 0, 1.9, 1.9, '#cfeffa'); }); },
    write: (c, t) => { const k = (t % 1200) / 1200; box(c, -4.2, 2.6, 0.8 + k * 6.4, 0.8, 0.4, C.ink); at(c, -3.6 + k * 6.4, 2.5, () => { shape(c, 'M0 0l.6 -1.9l1.5 1z', C.ink); shape(c, 'M.6 -1.9l2.2 -3.4l1.5 1l-2.2 3.4z', '#f3c04c'); shape(c, 'M2.8 -5.3l.5 -.8l1.5 1l-.5 .8z', '#e86fa8'); }, { turn: Math.sin(t / 70) * 0.06 }); },
    terminal: (c, t) => { box(c, -4.6, -3.6, 9.2, 7.2, 1.2, '#1d2b24'); line(c, 'M-3 -1.6l1.6 1.4l-1.6 1.4', '#7fe6b8', 0.8); if (Math.floor(t / 400) % 2) box(c, 0, 0.8, 2.8, 0.8, 0.3, '#7fe6b8'); },
    globe: (c, t) => { oval(c, 0, 0, 3.9, 3.9, C.blue); c.strokeStyle = '#bfe0ff'; c.lineWidth = 0.55; for (const k of [0, 1]) { c.beginPath(); c.ellipse(0, 0, Math.abs(Math.cos(t / 700 + k * 1.57)) * 3.7, 3.8, 0, 0, TAU); c.stroke(); } line(c, 'M-3.8 0h7.6M-3.2 -2h6.4M-3.2 2h6.4', '#bfe0ff', 0.45); },
    stop: (c) => box(c, -2.5, -2.5, 5, 5, 0.9, C.bad),
    zzz: (c, t) => { [[-2.8, 1.9, 0.75], [0.2, 0.2, 0.95], [3.2, -1.7, 1.15]].forEach(([x, y, s], i) => at(c, x, y + Math.sin(t / 500 - i) * 0.5, () => line(c, 'M-1.2 -1.3h2.4l-2.4 2.6h2.4', '#6f7de0', 0.8), { scale: s })); },
    heart: (c, t) => at(c, 0, 0.2, () => { shape(c, 'M0 3.6C-6.4 -.6 -3.4 -4.8 0 -2C3.4 -4.8 6.4 -.6 0 3.6z', '#e8504f'); oval(c, -1.9, -1.7, 0.9, 0.6, 'rgba(255,255,255,0.5)', -0.5); }, { scale: 1 + Math.max(0, Math.sin(t / 190)) * 0.1 }),
    note: (c) => { note(c, -0.8, 2.4); line(c, 'M.5 2.2v-5.4q.4 1.6 2.6 2', C.blue, 0.8); },
    star: (c, t) => at(c, 0, 0.2, () => shape(c, 'M0 -4L1.2 -1.4L4 -1.1L1.9 .8L2.5 3.6L0 2.2L-2.5 3.6L-1.9 .8L-4 -1.1L-1.2 -1.4z', '#f2bd3f'), { turn: Math.sin(t / 400) * 0.2 }),
    sweat: (c, t) => { shape(c, 'M0 -3.8Q3 0 2.4 1.7Q1.8 3.7 0 3.7Q-1.8 3.7 -2.4 1.7Q-3 0 0 -3.8z', '#63bdea'); oval(c, -0.9, 1.6, 0.5, 0.9, 'rgba(255,255,255,0.7)'); },
    surprise: (c, t) => at(c, 0, -Math.abs(Math.sin(t / 160)) * 0.7, () => { box(c, -3, -3.4, 1.6, 4.6, 0.8, C.bad); oval(c, -2.2, 2.9, 0.95, 0.95, C.bad); line(c, 'M.4 -2.1q.2 -1.2 1.5 -1.2q1.5 0 1.5 1.3q0 .9 -.9 1.4q-.6 .4 -.6 1.2', C.blue, 1.2); oval(c, 1.9, 2.9, 0.8, 0.8, C.blue); }),
    smile: (c) => { face(c); oval(c, -1.4, -0.9, 0.55, 0.75, C.ink); oval(c, 1.4, -0.9, 0.55, 0.75, C.ink); line(c, 'M-2 1q2 2 4 0', C.ink, 0.7); },
    laugh: (c, t) => at(c, 0, Math.sin(t / 90) * 0.3, () => { face(c); line(c, 'M-2.4 -.6q.8 -1.2 1.6 0M.8 -.6q.8 -1.2 1.6 0', C.ink, 0.65); shape(c, 'M-2.3 .7h4.6q-.3 2.5 -2.3 2.5q-2 0 -2.3 -2.5z', '#a83e36'); oval(c, 3.5, 0.6, 0.7, 1, '#63bdea'); }),
    idea: (c, t) => { const on = 0.6 + 0.4 * Math.sin(t / 240); c.globalAlpha *= on; for (let i = 0; i < 5; i += 1) at(c, 0, -0.9, () => box(c, -0.3, -5, 0.6, 1.4, 0.3, '#f2bd3f'), { turn: (i - 2) * 0.75 }); c.globalAlpha /= on; oval(c, 0, -0.9, 2.7, 2.7, '#ffdf5e'); box(c, -1.3, 1.2, 2.6, 1.2, 0.3, '#ffdf5e'); box(c, -1.3, 2.1, 2.6, 0.7, 0.3, '#8a8496'); box(c, -0.9, 3, 1.8, 0.7, 0.3, '#6c6776'); oval(c, -0.9, -1.7, 0.7, 0.9, 'rgba(255,255,255,0.7)'); },
    coffee: (c, t) => { steam(c, -1.5, -1.2, t); c.strokeStyle = '#a5673b'; c.lineWidth = 0.9; c.beginPath(); c.arc(2.6, 1.6, 1.3, 0, TAU); c.stroke(); box(c, -3.2, -0.6, 5.6, 4.4, [0.4, 0.4, 1.6, 1.6], '#a5673b'); oval(c, -0.4, -0.5, 2.8, 0.8, '#5d351c'); },
    music: (c, t) => at(c, 0, Math.sin(t / 200) * 0.6, () => { note(c, -2.4, 2.4); note(c, 2.2, 1.8); line(c, 'M-1.1 2.2v-4.8l4.6 -.7v4.8', C.blue, 0.8); }),
    flower: (c, t) => { line(c, 'M0 0v4', C.leaf, 0.8); oval(c, 1.3, 2.8, 1.3, 0.6, C.leaf, -0.4); at(c, 0, -1.3, () => { for (let i = 0; i < 5; i += 1) at(c, 0, 0, () => oval(c, 0, -1.6, 1, 1.3, '#ec7db2'), { turn: (i * TAU) / 5 }); oval(c, 0, 0, 1, 1, '#f7c948'); }, { turn: Math.sin(t / 500) * 0.3 }); },
    pizza: (c) => { shape(c, 'M-4 -2.4L0 4L4 -2.4z', '#f7cf6b'); line(c, 'M-3.8 -2.7q3.8 -1.6 7.6 0', '#cf8a42', 1.6); oval(c, -1.2, -0.9, 0.85, 0.75, C.bad); oval(c, 1.3, -0.4, 0.85, 0.75, C.bad); oval(c, 0, 1.6, 0.7, 0.65, C.bad); },
    sun: (c, t) => { at(c, 0, 0, () => { for (let i = 0; i < 8; i += 1) at(c, 0, 0, () => box(c, -0.4, -4.3, 0.8, 1.5, 0.4, '#f5b83d'), { turn: (i * TAU) / 8 }); }, { turn: t / 1500 }); oval(c, 0, 0, 2.3, 2.3, '#f9c846'); },
    dizzy: (c, t) => { for (let i = 0; i < 3; i += 1) { const a = t / 220 + (i * TAU) / 3; at(c, Math.cos(a) * 3.3, Math.sin(a) * 1.8, () => shape(c, 'M0 -4L1.2 -1.4L4 -1.1L1.9 .8L2.5 3.6L0 2.2L-2.5 3.6L-1.9 .8L-4 -1.1L-1.2 -1.4z', '#f2bd3f'), { scale: 0.42 + Math.sin(a) * 0.08, turn: a }); } },
    grumble: (c, t) => at(c, Math.sin(t / 40) * 0.4, 0, () => { line(c, 'M-4.4 -1l1.2 -1.6l1.2 1.6l1.2 -1.6l1 1.4', C.bad, 0.8); line(c, 'M-4 2.2q1 -1.8 2 0q1 1.8 2 0', C.ink, 0.8); box(c, 2, -3.2, 1.5, 4.4, 0.7, C.bad); oval(c, 2.75, 2.8, 0.9, 0.9, C.bad); }),
  };
  /** Speech bubble above (x, y), same kinds as sprites.js. */
  function bubble(c, x, y, kind, t) {
    const lift = kind === 'question' ? Math.sin(t / 220) * 0.9 : Math.sin(t / 600) * 0.3;
    at(c, x, y - 9.4 + lift, () => {
      box(c, -7.6, -5.4, 15.4, 12.2, 4.6, 'rgba(43,34,51,0.22)');
      shape(c, 'M-2.2 4.6Q-.8 6.6 .2 8.6Q1.4 6.4 2.8 4.6z', '#fff');
      box(c, -7.7, -6, 15.4, 12, 4.6, '#fff');
      ICONS[kind]?.(c, t);
    });
  }

  /** One piece of party confetti. */
  function confetti(c, piece, t) {
    at(c, piece.x, piece.y, () => { c.scale(1, Math.cos((t + piece.spin * 9) / 130)); box(c, -1.1, -0.7, 2.2, 1.4, 0.3, piece.color); }, { turn: (t + piece.spin * 7) / 400 });
  }

  THEMES.classic = { floor, wall, sun, rug, plant, aquarium, lamp, lamps: [64, 124, 196, 268], chair, desk, envelope, glow: '70,150,190', wear: {} };

  window.EGMVectorSprites = {
    C, THEMES, decor, addTheme, goldfish, elephant, hands, dunce, dunceFallen, cap,
    coffeeCup, heldSheet, sheets, bubble, confetti, ICONS,
    // Shapes and furniture for the other rooms.
    pick, oval, box, shape, line, at, down, soft, shadow, plant, tank, lampGlow, chair, keyboard, monitor, woodDesk, report, envelope,
    // For a room that draws another character in place of Willy: walking legs, blinking eyes.
    legs, blinks,
  };
}());
