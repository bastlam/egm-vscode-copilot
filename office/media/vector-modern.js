// EGM Office: the « modern » theme (themes/modern.js) drawn with smooth vector shapes: a bright
// open-plan office, windows on the city, white desks. Loaded after vector-sprites.js.
(function () {
  'use strict';
  const V = window.EGMVectorSprites;
  const { oval, box, shape, line, at, down, soft, shadow } = V;
  const K = {
    sage: '#9bb59a', sageDark: '#7f9d80', sageLight: '#b9cdb7', terracotta: '#d9805a', graphite: '#2f343a', graphiteLight: '#5a626b',
    white: '#fafaf7', whiteShade: '#dcddd8', leaf: '#4f9a5c', leafDark: '#2f7444', leafLight: '#79b97a',
  };
  /** The same « random » number for the same place, 0..999: buildings stay where they are. */
  const pick = (a, b) => Math.abs(Math.imul(a * 73 + b * 151 + 17, 2654435761) >> 7) % 1000;

  /** Light oak, long boards with faint joints; a paler walkway runs to the glass door. */
  function floor(c, w, h, top) {
    c.fillStyle = down(c, top, h, '#e6d5b6', '#d6c09a');
    c.fillRect(0, top, w, h - top);
    let y = top;
    for (let row = 0; y < h; row += 1) {
      const tall = 8.5 + row * 0.6;
      for (let x = -((row * 53) % 84); x < w; x += 84) {
        c.fillStyle = `rgba(150,112,62,${(pick(row, x + 100) % 5) * 0.014})`; c.fillRect(x, y, 84, tall);
        c.fillStyle = 'rgba(140,108,66,0.22)'; c.fillRect(x, y, 0.4, tall);
      }
      c.fillStyle = 'rgba(140,108,66,0.2)'; c.fillRect(0, y, w, 0.4);
      y += tall;
    }
    c.fillStyle = 'rgba(255,250,236,0.34)'; c.fillRect(149, top + 36, 22, h - top - 36);
    c.fillStyle = 'rgba(140,108,66,0.22)'; c.fillRect(149, top + 36, 0.4, h - top - 36); c.fillRect(170.6, top + 36, 0.4, h - top - 36);
    c.fillStyle = down(c, top, top + 8, 'rgba(70,60,50,0.24)', 'rgba(70,60,50,0)'); c.fillRect(0, top, w, 8);
    // The glass double door, at the bottom edge.
    box(c, 145, h - 9.4, 30, 14, 1.6, '#9aa0a6'); box(c, 145.8, h - 8.8, 28.4, 14, 1.2, '#d3d6d9');
    for (const x of [147, 160.6]) { box(c, x, h - 7.6, 12.4, 12, 0.8, '#bfdde8'); shape(c, `M${x + 3} ${h - 7.6}h3.4l-4 9h-2.4v-3z`, 'rgba(255,255,255,0.55)'); }
    box(c, 157.4, h - 5.4, 0.9, 5, 0.45, K.graphite); box(c, 161.7, h - 5.4, 0.9, 5, 0.45, K.graphite);
  }

  /** A band of windows on the city: towers in two depths, their windows lit after dark. */
  function city(c, x0, wide, night) {
    box(c, x0 - 1.4, 4.6, wide + 2.8, 24, 1.6, '#3b424a');
    c.save();
    c.beginPath(); c.roundRect(x0, 6, wide, 21, 0.8); c.clip();
    c.fillStyle = night ? down(c, 6, 27, '#0f1a33', '#2c3b63') : down(c, 6, 27, '#9ccdea', '#e3f3fa');
    c.fillRect(x0, 6, wide, 21);
    if (night) for (let i = 0; i < 12; i += 1) oval(c, x0 + pick(i, x0) % wide, 7 + pick(x0, i) % 7, 0.3, 0.3, '#e8ecff');
    else for (const at0 of [0.14, 0.62]) for (const [dx, dy, r] of [[0, 0, 2.2], [3.4, -0.7, 2.7], [7, 0.1, 2]]) oval(c, x0 + wide * at0 + dx, 10.4 + dy, r * 1.4, r * 0.6, 'rgba(255,255,255,0.85)');
    for (const [depth, colors] of [[0, night ? ['#22304c', '#1f2b45'] : ['#c3d3df', '#b7cad8']], [1, night ? ['#172238', '#131c30', '#1b2740'] : ['#93aabd', '#a3b8c8', '#8199ae']]]) {
      for (let x = x0 - 2, i = 0; x < x0 + wide; i += 1) {
        const n = pick(i + depth * 40, x0);
        const bw = 7 + n % 8;
        const bh = (depth ? 5 : 9) + (n >> 3) % (depth ? 9 : 8);
        box(c, x, 27 - bh, bw, bh + 1, [0.6, 0.6, 0, 0], colors[i % colors.length]);
        if (depth) for (let wy = 28.4 - bh; wy < 26; wy += 2.2) for (let wx = x + 1.2; wx < x + bw - 1.2; wx += 2) {
          if (!night) box(c, wx, wy, 1, 1, 0.1, 'rgba(255,255,255,0.18)');
          else if (pick(Math.round(wx * 3), Math.round(wy * 5)) % 5 < 2) box(c, wx, wy, 1, 1, 0.1, '#f3d58a');
        }
        x += bw + (n >> 6) % 2;
      }
    }
    if (!night) for (const dx of [10, 72]) shape(c, `M${x0 + dx} 6h9l-9 21h-9z`, 'rgba(255,255,255,0.18)');
    c.restore();
    for (let x = x0 + 30; x < x0 + wide; x += 30) box(c, x - 0.5, 5.4, 1, 22, 0, '#3b424a');
    box(c, x0 - 2.6, 27, wide + 5.2, 2.3, 0.8, '#d3b283'); box(c, x0 - 2, 29.3, wide + 4, 0.8, 0.3, 'rgba(80,60,40,0.22)');
  }

  function wall(c, w, height, night) {
    c.fillStyle = down(c, 0, height, '#f3f4f1', '#e4e6e2'); c.fillRect(0, 0, w, height);
    c.fillStyle = down(c, 0, 4, '#cfd3cf', 'rgba(207,211,207,0)'); c.fillRect(0, 0, w, 4);
    city(c, 8, 120, night);
    city(c, 192, 120, night);
    // Sage felt panels on either side of the aquarium.
    for (const x of [130.4, 182.2]) {
      c.fillStyle = down(c, 5, 31, K.sageLight, K.sage); c.beginPath(); c.roundRect(x, 5, 7.4, 26, 1.4); c.fill();
      for (const dx of [2.4, 4.9]) box(c, x + dx, 5.8, 0.45, 24.4, 0.2, K.sageDark);
    }
    box(c, 0, height - 3, w, 3, 0, '#cfd2ce'); box(c, 0, height - 3, w, 0.5, 0, '#ffffff');
  }

  /** Daylight from the wide windows. */
  function sun(c) { for (const x of [10, 40, 70, 100, 194, 224, 254, 284]) shape(c, `M${x} 42h26l-16 40h-30z`, 'rgba(255,255,255,0.13)'); }

  function rug(c, x, y, w, h) {
    box(c, x - 11.4, y - 1, w + 24, h + 9, 4, 'rgba(70,50,30,0.16)'); box(c, x - 12, y - 2, w + 24, h + 9, 4, '#f1ebde');
    for (let ry = y + 1.4; ry < y + h + 4; ry += 2.2) box(c, x - 9, ry, w + 18, 0.5, 0.2, 'rgba(190,176,148,0.35)');
    c.strokeStyle = K.sage; c.lineWidth = 0.9; c.beginPath(); c.roundRect(x - 10, y, w + 20, h + 5, 2.8); c.stroke();
  }

  /** A rimless tank on a white cabinet. */
  function aquarium(c, x, y, t) {
    box(c, x - 1, y - 1, 42, 18.6, 1.6, '#a9ced9');
    V.tank(c, x, y, t, { tall: 16.6, water: ['#c3eef8', '#6fc0dc'], sand: ['#f0e2c0', '#e2cfa2'], stones: ['#9e9d97', '#b9b8b2'], weeds: [K.leafDark, K.leaf], shine: 1.2 });
    box(c, x - 1.6, y + 16.8, 43.2, 6.4, 1, '#c4c7c2'); box(c, x - 1.6, y + 16.4, 43.2, 6, 1, K.white);
    box(c, x + 19.8, y + 17.4, 0.4, 4.4, 0.2, K.whiteShade); box(c, x + 15.4, y + 18.8, 3, 0.7, 0.35, K.graphiteLight); box(c, x + 21.6, y + 18.8, 3, 0.7, 0.35, K.graphiteLight);
  }

  /** One plant per corner: monstera, snake plant, fiddle-leaf fig, in white or concrete pots. */
  function plant(c, x, y, t) {
    const kind = (x > 160 ? 1 : 0) + (y > 100 ? 2 : 0);
    const sway = Math.sin(t / 1400 + x) * 0.035;
    shadow(c, x + 6.5, y + 17.4, 8, 2.4, 0.32);
    at(c, x + 6, y + 10.6, () => {
      if (kind === 1) {
        for (const [dx, tall, turn] of [[-3, 9, -0.16], [3.2, 9.6, 0.18], [-1.2, 12.4, -0.04], [1.4, 11.4, 0.07]]) {
          at(c, dx, 1, () => { shape(c, `M-1.5 0Q-1.7 ${-tall * 0.6} 0 ${-tall}Q1.7 ${-tall * 0.6} 1.5 0z`, '#d2c96e'); shape(c, `M-.9 0Q-1 ${-tall * 0.6} 0 ${-tall + 1.2}Q1 ${-tall * 0.6} .9 0z`, '#5c8f4a'); }, { turn: turn + sway });
        }
      } else if (kind === 2) {
        line(c, 'M0 1Q.6 -5 0 -9', '#7a5a3c', 0.9);
        for (const [dx, dy, turn, color] of [[-3, -2.6, -1.1, K.leafDark], [3, -3.6, 1.1, K.leaf], [-2.8, -6, -0.8, K.leaf], [2.8, -7.2, 0.8, K.leafDark], [0, -9.6, 0.1, K.leafLight]]) {
          at(c, dx, dy, () => { oval(c, 0, -0.6, 1.9, 2.8, color); line(c, 'M0 1.4v-3.6', 'rgba(255,255,255,0.28)', 0.35); }, { turn: turn + sway * 2 });
        }
      } else {
        for (const [turn, tall, color] of [[-1.1, 7, K.leafDark], [1.1, 7.4, K.leafDark], [-0.5, 10, K.leaf], [0.55, 9.6, K.leafLight], [0, 11.4, K.leaf]]) {
          at(c, 0, 0, () => {
            line(c, `M0 1V${-tall + 3}`, K.leafDark, 0.5);
            // A split leaf: a heart with notches.
            at(c, 0, -tall + 2, () => { shape(c, 'M0 2.6Q-3.8 1.4 -3.2 -1.4L-1.8 -.8L-2.4 -2.6Q-1.2 -3.6 0 -2.8Q1.2 -3.6 2.4 -2.6L1.8 -.8L3.2 -1.4Q3.8 1.4 0 2.6z', color); line(c, 'M0 2v-4', 'rgba(255,255,255,0.25)', 0.35); });
          }, { turn: turn + sway * (1 + Math.abs(turn)) });
        }
      }
    });
    const concrete = kind === 1 || kind === 2;
    c.fillStyle = down(c, y + 9, y + 18, ...(concrete ? ['#c4c3bd', '#9b9a94'] : ['#ffffff', '#d5d6d1']));
    c.beginPath(); c.roundRect(x + 1.2, y + 9.4, 9.6, 8.6, [0.8, 0.8, 2.4, 2.4]); c.fill();
    box(c, x + 1.2, y + 9.4, 9.6, 1, 0.5, 'rgba(60,60,60,0.14)');
  }

  /** A pendant lamp in front of the windows: a white dome; its bulb takes the stage colour. */
  function lamp(c, x, light) {
    V.lampGlow(c, x, 21, light);
    box(c, x - 0.25, 0, 0.5, 15.6, 0, K.graphite); box(c, x - 0.9, 14.6, 1.8, 1.6, 0.5, '#c9a25a');
    oval(c, x, 20.4, 3, 1.5, light ? light.color : '#e9e4d2');
    c.fillStyle = down(c, 15.6, 20.6, '#ffffff', '#d4d6d2'); c.fill(new Path2D(`M${x - 5.2} 20.4Q${x - 4.8} 15.8 ${x} 15.8Q${x + 4.8} 15.8 ${x + 5.2} 20.4z`));
    box(c, x - 5.4, 19.9, 10.8, 0.8, 0.4, '#aeb2ad');
  }

  /** A mesh back with a lumbar band. */
  function chair(c, x, y) {
    shadow(c, x, y + 1, 9, 3, 0.2);
    box(c, x - 7, y - 17.4, 14, 15.4, 4, K.graphite);
    c.fillStyle = down(c, y - 17, y - 3, '#626c78', '#434b55'); c.beginPath(); c.roundRect(x - 6, y - 16.4, 12, 13, 3.2); c.fill();
    for (let i = 0; i < 6; i += 1) box(c, x - 5, y - 15 + i * 1.7, 10, 0.4, 0.2, 'rgba(255,255,255,0.1)');
    box(c, x - 6, y - 8.6, 12, 1.5, 0.6, '#7b8691');
  }

  /** A white sit-stand desk on graphite legs, a sage panel behind them; mug and notebook. */
  function desk(c, x, y, accent, lit, t) {
    shadow(c, x, y + 13.6, 19, 3.6, 0.36);
    box(c, x - 12, y + 4, 24, 7.6, 0.8, K.sageDark); box(c, x - 12, y + 4, 24, 6.8, 0.8, K.sage);
    for (const k of [-1, 1]) { box(c, x + k * 13 - 1.1, y + 3, 2.2, 10.6, 0.5, K.graphite); box(c, x + k * 13 - 2, y + 12.8, 4, 1.3, 0.6, K.graphite); }
    box(c, x - 16, y - 2.6, 32, 8, 2, '#b9bcb7');
    c.fillStyle = down(c, y - 3, y + 5, '#ffffff', '#eeefec'); c.beginPath(); c.roundRect(x - 16, y - 3.4, 32, 7.6, 2); c.fill();
    V.keyboard(c, x, y, ['#c9ccc9', '#f2f2ef', 'rgba(70,80,90,0.2)']);
    at(c, x - 10.4, y, () => { box(c, -3.2, -2, 6.6, 5.2, 0.7, 'rgba(47,52,58,0.2)'); box(c, -3.3, -2.3, 6.4, 5, 0.7, accent); box(c, 1.3, -2.3, 0.6, 5, 0, 'rgba(255,255,255,0.75)'); box(c, -2.3, -1.2, 2.6, 0.7, 0.3, 'rgba(255,255,255,0.75)'); }, { turn: -0.07 });
    V.monitor(c, x, y, lit, t, { glow: '150,205,245', bright: 0.42, stand: K.graphiteLight, frame: K.graphite, on: '#dcedfa', off: '#434d59', text: '#6ea8da' });
    c.strokeStyle = K.terracotta; c.lineWidth = 0.7; c.beginPath(); c.arc(x + 14.2, y + 2, 0.9, 0, Math.PI * 2); c.stroke();
    box(c, x + 10.4, y + 0.6, 3.6, 3, [0.3, 0.3, 1.1, 1.1], K.terracotta); oval(c, x + 12.2, y + 0.7, 1.7, 0.55, '#6b4128');
  }

  /** The report: a sage folder with a terracotta tab; read, it lies open and greyed. */
  function folder(c, x, y, read, t) {
    V.report(c, x, y, read, t, () => {
      if (read) {
        box(c, -5.4, -3.2, 10.8, 6.8, 0.9, '#b6bcb4'); box(c, -4.6, -2.6, 4.2, 5.4, 0.4, '#f1f2ee'); box(c, 0.4, -2.6, 4.2, 5.4, 0.4, '#f1f2ee');
        for (const k of [-3.9, 1.1]) for (const ly of [-1.6, -0.2, 1.2]) box(c, k, ly, 2.8, 0.5, 0.2, '#b9beb7');
        return;
      }
      box(c, -4.6, -4.4, 4.4, 2.4, 0.7, K.terracotta); box(c, -4.4, -3.8, 8.8, 3, 0.4, K.white);
      c.fillStyle = down(c, -3, 4, '#adc6ab', '#8aa78a'); c.beginPath(); c.roundRect(-5.2, -2.8, 10.4, 6.4, 0.9); c.fill();
      box(c, -2.6, -0.8, 5.2, 2.2, 0.4, K.white); box(c, -1.8, 0, 3.6, 0.5, 0.2, K.terracotta);
    });
  }

  // ------------------------------------------------------------------------------- the costumes

  /** The team lead's steel-blue blazer over a white shirt, a terracotta pocket square. */
  function blazer(c, { side, back }) {
    c.fillStyle = down(c, 2, 12, '#4b6a8b', '#344e69');
    c.beginPath();
    if (side) c.roundRect(-6, 2, 11.4, 9.5, 4.2); else c.roundRect(-7, 2.4, 14, 9.1, 4);
    c.fill();
    if (side) { shape(c, 'M3 2.4L5.2 5.2V8.6L2.4 5z', '#f7f6f0'); line(c, 'M2 3.6L4.6 9', '#2f4560', 0.7); return; }
    if (back) { line(c, 'M0 6.4v4.8', '#2f4560', 0.5); return; }
    shape(c, 'M-3.4 2.4h6.8L0 9z', '#f7f6f0');
    shape(c, 'M-3.4 2.2L0 9.2L-1.4 9.6L-5 4.6z', '#2f4560'); shape(c, 'M3.4 2.2L0 9.2L1.4 9.6L5 4.6z', '#2f4560');
    shape(c, 'M3.7 7.2l1 -1.2l1 1.2z', K.terracotta); oval(c, 0, 10.2, 0.45, 0.45, '#d9c59a');
  }

  /** Headphones resting around the neck. */
  function headphones(c, { side, back }) {
    const cup = (x) => { box(c, x - 1.1, -0.9, 2.2, 3.2, 1, K.graphite); box(c, x - 0.6, -0.3, 1.2, 2, 0.6, K.sage); };
    if (side) { line(c, 'M-3.4 -.2Q-1.4 1.4 .6 .8', K.graphite, 1); cup(1); return; }
    line(c, back ? 'M-4.2 .4Q0 -1.2 4.2 .4' : 'M-4.2 1.2Q0 3 4.2 1.2', K.graphite, 0.9);
    cup(-4.4); cup(4.4);
  }

  /** Willy's visitor badge on its lanyard. */
  function badge(c, { side, back }) {
    if (back) { line(c, 'M-2.6 -.2Q0 .8 2.6 -.2', K.terracotta, 0.8); return; }
    const x = side ? 2 : 0;
    line(c, side ? 'M.4 -.2L2 3.2' : 'M-2.6 -.4L0 3.2L2.6 -.4', K.terracotta, 0.65);
    box(c, x - 1.6, 2.9, 3.2, 3.3, 0.5, 'rgba(47,52,58,0.25)'); box(c, x - 1.6, 2.7, 3.2, 3.2, 0.5, '#fdfdfb');
    box(c, x - 1.6, 2.7, 3.2, 0.9, 0.4, K.terracotta); oval(c, x, 4.5, 0.55, 0.55, '#9aa1a8');
  }
  const sticky = (c, x, y, color, turn) => at(c, x, y, () => { box(c, -1.3, -1.2, 2.7, 2.6, 0.2, 'rgba(60,50,20,0.2)'); box(c, -1.4, -1.3, 2.7, 2.6, 0.2, color); }, { turn });

  V.addTheme('modern', {
    floor, wall, sun, rug, plant, aquarium, lamp, lamps: [38, 98, 222, 282], chair, desk, envelope: folder, glow: '45,75,90',
    wear: {
      elephant: { body: blazer, sleeve: '#34506c' },
      goldfish: { over: headphones },
      dunce: {
        body: badge,
        cap: (c) => { V.cap(c); sticky(c, 0.2, -4.6, '#f4d462', 0.16); },
        fallen: (c, t) => {
          // His coffee spilt past his feet, sticky notes scattered.
          soft(c, -17, 3.6, 7, 2, '122,78,46', 0.9); oval(c, -16.6, 3.4, 4.6, 1.3, '#8a5a3a');
          at(c, -13.4, 1.6, () => { box(c, -2, -1.6, 4, 3.4, [1.2, 0.3, 0.3, 1.2], '#f7f4ed'); oval(c, -2, 0.1, 0.6, 1.6, '#6b4128'); }, { turn: 0.1 + Math.sin(t / 300) * 0.05 });
          sticky(c, -3, 5.4, '#f4d462', 0.3); sticky(c, 6, 6.2, '#a8d5e6', -0.2);
        },
      },
    },
  });
}());
