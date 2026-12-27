// EGM Office: the « dim » theme (themes/dim.js) drawn with smooth vector shapes: the office late in
// the evening, soft and dark to rest the eyes. Loaded after vector-sprites.js.
(function () {
  'use strict';
  const V = window.EGMVectorSprites;
  const { oval, box, shape, line, at, down, soft, pick } = V;
  const K = { wood: '#3e322a', woodLight: '#54443a', runner: '#403935', knitDark: '#657c67', mauve: '#9a7f9e', mauveDark: '#806786', amber: '#c29a62', amberDark: '#a07d4c' };
  const BOOKS = ['#6f8a74', '#8a6f8f', '#a88a5e', '#5e7a8a', '#7a5a52', '#8c877c'];

  /** Charcoal carpet in broad strips, a warm runner to the wooden door. */
  function floor(c, w, h, top) {
    c.fillStyle = down(c, top, h, '#3a3e46', '#32353c'); c.fillRect(0, top, w, h - top);
    for (let y = top, row = 0; y < h; y += 18, row += 1) {
      c.fillStyle = 'rgba(16,18,24,0.3)'; c.fillRect(0, y, w, 0.5);
      for (let x = row % 2 ? 24 : 0; x < w; x += 56) c.fillRect(x, y, 0.5, 18);
    }
    c.fillStyle = down(c, top, top + 10, 'rgba(8,9,14,0.5)', 'rgba(8,9,14,0)'); c.fillRect(0, top, w, 10);
    box(c, 148.6, top + 36, 22.8, h - top, 1, '#4d453f'); box(c, 149.8, top + 36, 20.4, h - top, 0.6, K.runner);
    c.fillStyle = 'rgba(217,179,106,0.16)'; c.fillRect(151.4, top + 36, 0.5, h - top); c.fillRect(168.1, top + 36, 0.5, h - top);
    // The door at the bottom edge, a thin warm light on it.
    soft(c, 160, h - 9, 24, 7, '217,170,100', 0.28);
    box(c, 145, h - 9.4, 30, 14, 1.4, '#1f1915'); box(c, 146.2, h - 8.2, 27.6, 14, 0.8, '#4a382c');
    for (const x of [148, 162]) box(c, x, h - 6.4, 10, 5, 0.7, '#5a4536');
    box(c, 159.7, h - 8.2, 0.6, 10, 0, '#1f1915'); oval(c, 158.7, h - 3.6, 0.6, 0.6, '#c9aa74'); oval(c, 161.3, h - 3.6, 0.6, 0.6, '#c9aa74');
    c.fillStyle = 'rgba(224,184,120,0.75)'; c.fillRect(146.2, h - 0.8, 27.6, 0.8);
  }

  /** A window on the dusk; at night, a deep sky with stars, and a moon on one side. */
  function dusk(c, x, night, moon) {
    box(c, x - 2.2, 5.8, 38.4, 23.4, 1.8, '#1b252b'); box(c, x - 1.4, 6.4, 36.8, 22, 1.4, '#4a3f37');
    c.save();
    c.beginPath(); c.roundRect(x, 7.8, 34, 19.4, 0.8); c.clip();
    const sky = c.createLinearGradient(0, 7, 0, 27);
    (night ? ['#10142a', '#171c33', '#20253f'] : ['#3c4769', '#725b7c', '#a87a70']).forEach((color, i) => sky.addColorStop(i / 2, color));
    c.fillStyle = sky; c.fillRect(x, 7, 34, 21);
    if (night) {
      for (let i = 0; i < 9; i += 1) oval(c, x + 1 + pick(i, x) % 32, 9 + pick(x, i) % 11, 0.32, 0.32, '#cfd4e6');
      if (moon) { soft(c, x + 7, 13, 8, 8, '217,211,184', 0.3); oval(c, x + 7, 13, 2.4, 2.4, '#d9d3b8'); oval(c, x + 8.2, 12.3, 2, 2, '#141930'); }
    } else {
      soft(c, x + 24, 24, 14, 9, '240,170,120', 0.35);
      for (const [dx, dy, wide] of [[4, 12, 9], [18, 15.4, 12]]) box(c, x + dx, dy, wide, 1, 0.5, 'rgba(240,190,170,0.25)');
    }
    oval(c, x + 7, 28.6, 13, 5, night ? '#0f1320' : '#2f3146'); oval(c, x + 27, 29, 14, 6.4, night ? '#0c101b' : '#272a3b');
    c.restore();
    box(c, x + 16.5, 7.4, 1, 20.2, 0, '#4a3f37'); box(c, x - 3.2, 27.6, 40.4, 2.2, 0.8, '#5a4c42');
  }

  /** A framed picture; `paint` draws its content, clipped to the frame. */
  function print(c, x, y, w, h, paint) {
    box(c, x + 0.5, y + 0.8, w, h, 0.8, 'rgba(8,10,16,0.35)'); box(c, x, y, w, h, 0.8, '#4a3c32'); box(c, x + 1.4, y + 1.4, w - 2.8, h - 2.8, 0.3, '#3a4850');
    c.save(); c.beginPath(); c.rect(x + 1.4, y + 1.4, w - 2.8, h - 2.8); c.clip(); paint(); c.restore();
  }

  /** Blue-grey wall over a walnut wainscot: a window, a bookshelf, the aquarium, two prints, a window. */
  function wall(c, w, height, night) {
    c.fillStyle = down(c, 0, height, '#27333b', '#33434c'); c.fillRect(0, 0, w, height);
    c.fillStyle = down(c, height - 8, height, '#3a312b', '#29231f'); c.fillRect(0, height - 8, w, 8);
    for (let x = 3; x < w; x += 20) box(c, x, height - 5.8, 16, 3.6, 0.5, 'rgba(255,230,200,0.05)');
    box(c, 0, height - 8.6, w, 1.1, 0, '#544639'); box(c, 0, height - 1.4, w, 1.4, 0, '#181513');
    dusk(c, 14, night, true);
    dusk(c, 272, night, false);
    // The bookshelf, a warm strip light under its top.
    box(c, 65, 5.6, 60, 27, 1.2, 'rgba(8,10,16,0.35)'); box(c, 64.4, 4.8, 60, 27, 1.2, K.wood); box(c, 66, 6.4, 56.8, 23.8, 0.4, '#202a31');
    c.fillStyle = down(c, 6.4, 15, 'rgba(224,180,110,0.36)', 'rgba(224,180,110,0)'); c.fillRect(66, 6.4, 56.8, 9);
    for (const shelf of [14, 22, 30]) {
      for (let x = 67; x < 120;) {
        const n = pick(Math.round(x * 2), shelf);
        if (n % 9 === 0) { x += 4.6; continue; }
        const wide = 1.7 + (n % 4) * 0.3;
        const tall = 4.4 + (n >> 3) % 3 * 0.8;
        box(c, x, shelf - tall, wide, tall, 0.3, BOOKS[(n >> 5) % BOOKS.length]);
        box(c, x + 0.3, shelf - tall + 1, wide - 0.6, 0.4, 0.1, 'rgba(255,235,200,0.35)');
        x += wide + 0.15;
      }
      if (shelf < 30) box(c, 66, shelf, 56.8, 1.1, 0, K.woodLight);
    }
    // Two calm prints: a low sun over a hill, three soft bars.
    print(c, 196, 7.6, 28, 19, () => { oval(c, 208, 15.6, 4, 4, '#b98f5e'); oval(c, 201, 27, 12, 7, '#5f7d68'); oval(c, 217, 27.4, 11, 5.4, '#4c6757'); });
    print(c, 230, 6.6, 17, 22, () => ['#86698a', '#b08a5e', '#5f7d68'].forEach((color, i) => box(c, 233, 10 + i * 5.4, 11, 4, 1.4, color)));
  }

  /** A soft rug, warm tones for the evening. */
  function rug(c, x, y, w, h) {
    box(c, x - 11.4, y - 1, w + 24, h + 9, 5, 'rgba(8,9,14,0.4)'); box(c, x - 12, y - 2, w + 24, h + 9, 5, '#4a4458'); box(c, x - 10.6, y - 0.6, w + 21.2, h + 6.2, 4, '#3d384a');
    c.strokeStyle = 'rgba(154,127,158,0.45)'; c.lineWidth = 0.6; c.beginPath(); c.roundRect(x - 8.6, y + 1.4, w + 17.2, h + 2.2, 2.6); c.stroke();
  }

  /** A dark-framed tank glowing a soft teal. */
  function aquarium(c, x, y, t) {
    soft(c, x + 20, y + 10, 36, 22, '100,170,165', 0.24);
    box(c, x - 2.4, y - 3, 44.8, 25.4, 2.4, '#1c1713'); box(c, x - 2, y - 2.8, 44, 24.6, 2.2, K.wood);
    V.tank(c, x, y, t, { tall: 20, water: ['#5f9696', '#2d5359'], sand: ['#5e564c', '#4c453d'], stones: ['#3a3b42', '#4a4c54'], weeds: ['#3c6148', '#4f7a5a'], shine: 0.45 });
  }

  /** A plant in a dark ceramic pot; the top-right one wears fairy lights that twinkle slowly. */
  function plant(c, x, y, t) {
    V.plant(c, x, y, t, { leaves: ['#2d5139', '#3e6b4f', '#557f60'], pot: ['#465162', '#2c333d'], rim: '#566273' });
    if (x < 160 || y > 100) return;
    [[-0.4, 4.6], [2.6, 1.8], [6, 0.6], [9.4, 2.2], [12.4, 5], [4, 5.6], [8.2, 6]].forEach(([dx, dy], i) => {
      const bright = 0.55 + 0.35 * Math.sin(t / 900 + i * 1.7);
      soft(c, x + dx, y + dy, 2.4, 2.4, i % 2 ? '201,143,122' : '217,179,106', bright); oval(c, x + dx, y + dy, 0.5, 0.5, i % 2 ? '#e3b3a2' : '#f0d49a');
    });
  }

  /** A low wall light with a dark dome; its bulb takes the stage colour. */
  function lamp(c, x, light) {
    V.lampGlow(c, x, 21, light);
    line(c, `M${x} 9.4v5`, '#1a2127', 1.1); oval(c, x, 9.4, 1.5, 1.5, '#4a4f58');
    if (light) oval(c, x, 19.2, 2.3, 1.7, light.color); else oval(c, x, 19.2, 2.1, 1.4, '#6a6252');
    c.fillStyle = down(c, 13, 19, '#59606b', '#363b44'); c.fill(new Path2D(`M${x - 4.4} 19Q${x - 4} 13.4 ${x} 13.4Q${x + 4} 13.4 ${x + 4.4} 19z`));
  }

  /** The office chair in sage green. */
  function chair(c, x, y) {
    V.chair(c, x, y, ['#6b5c7a', '#40364a']);
    for (const [dx, dy] of [[-3, 13], [3, 13], [0, 10.6], [-3, 8.2], [3, 8.2]]) oval(c, x + dx, y - dy, 0.5, 0.5, '#352b3d');
  }

  /** A walnut desk: a dim amber screen, a small lamp with its warm pool of light, a notebook, a mug of tea. */
  function desk(c, x, y, accent, lit, t) {
    V.woodDesk(c, x, y, { front: ['#4a3a2f', '#33271f'], drawer: 'rgba(12,8,6,0.3)', knob: '#a88458', edge: '#33271f', top: ['#6e5644', '#594536'], shine: 'rgba(255,225,185,0.16)' });
    if (lit) soft(c, x - 9, y + 0.4, 9, 4.4, '232,190,120', 0.5);
    V.keyboard(c, x, y, ['#262a31', '#434852', 'rgba(255,255,255,0.13)']);
    at(c, x - 9.4, y + 0.6, () => { box(c, -3, -1.8, 6.4, 4.8, 0.6, 'rgba(12,8,6,0.35)'); box(c, -3.1, -2.1, 6.2, 4.6, 0.6, accent); box(c, -3.1, 1.8, 6.2, 0.8, 0.3, '#d6ccb8'); box(c, -1.7, -2.1, 0.5, 4, 0, 'rgba(12,8,6,0.35)'); }, { turn: -0.06 });
    V.monitor(c, x, y, lit, t, { glow: '215,170,100', bright: 0.24, stand: '#15181e', frame: '#1b1f26', on: '#a58a60', off: '#2b313a', text: '#e0cc9e' });
    // The lamp, on the left.
    oval(c, x - 14, y - 1.4, 1.9, 0.7, '#1f232a'); line(c, `M${x - 14} ${y - 1.6}l-.6 -4.4l2.4 -2.4`, '#2a2e36', 0.8);
    if (lit) { soft(c, x - 10.8, y - 6.2, 5, 5, '232,201,138', 0.5); oval(c, x - 11.3, y - 6.7, 1.3, 0.8, '#f2dca6', -0.5); }
    at(c, x - 12, y - 8, () => shape(c, 'M-1.2 -1.4h2.4l1.5 2.8h-5.4z', '#4a505b'), { turn: -0.4 });
    c.strokeStyle = '#8a6f8f'; c.lineWidth = 0.7; c.beginPath(); c.arc(x + 14.2, y + 2.1, 0.9, 0, Math.PI * 2); c.stroke();
    box(c, x + 10.4, y + 0.8, 3.6, 2.9, [0.3, 0.3, 1.1, 1.1], '#8a6f8f'); oval(c, x + 12.2, y + 0.9, 1.7, 0.55, '#5c432f');
  }

  // ------------------------------------------------------------------------------- the costumes

  /** The Elephant's open knit cardigan. */
  function cardigan(c, { side, back }) {
    c.save();
    c.beginPath();
    if (side) c.roundRect(-6, 2, 11.4, 9.5, 4.2); else c.roundRect(-7, 2.4, 14, 9.1, 4);
    c.clip();
    c.fillStyle = down(c, 2, 12, '#8ba38c', '#6d846f'); c.fillRect(-8, 2, 16, 10);
    for (let x = -7; x < 8; x += 1.6) box(c, x, 2, 0.35, 8, 0, 'rgba(60,80,62,0.22)');
    box(c, -8, 10, 16, 2, 0, K.knitDark);
    if (!back && !side) {
      box(c, -2.2, 2, 4.4, 10, 0, V.C.el);
      for (const k of [-1, 1]) box(c, k * 2.7 - 0.7, 2, 1.4, 10, 0.3, K.knitDark);
      for (const y of [6, 8.6]) oval(c, -2.7, y, 0.5, 0.5, '#e0d2b0');
    } else if (side) box(c, 3.6, 2, 1.2, 10, 0.3, K.knitDark);
    c.restore();
  }

  /** A Goldfish's mauve beanie and amber scarf. */
  function cosy(c, { side, back }) {
    const x = side ? 0.2 : 0;
    oval(c, x, -13.4, 1.6, 1.5, '#dccdd8');
    c.fillStyle = down(c, -13, -8, '#ab90af', K.mauve); c.fill(new Path2D(`M${x - 5} -8Q${x - 4.8} -12.8 ${x} -12.8Q${x + 4.8} -12.8 ${x + 5} -8z`));
    box(c, x - 5.4, -9.2, 10.8, 1.9, 0.9, K.mauveDark);
    for (let i = 0; i < 6; i += 1) box(c, x - 4.4 + i * 1.7, -8.8, 0.35, 1.1, 0.15, 'rgba(255,255,255,0.22)');
    const wide = side ? 3.9 : 4.8;
    if (!back) { box(c, side ? -1.6 : -3.4, 0.8, 2.4, 4, 0.6, K.amberDark); box(c, side ? -1.6 : -3.4, 3.6, 2.4, 0.5, 0, 'rgba(255,240,210,0.35)'); }
    box(c, -wide, -0.6, wide * 2, 2.1, 1, K.amber);
  }

  /** Willy's striped stocking cap, its tip flopping over with a pompom. */
  function stockingCap(c) {
    const cap = new Path2D('M-4.5 .4Q-4.6 -6.6 -.8 -10Q2.4 -12.6 6 -9.4Q3.6 -9 3.4 -6.4Q4.6 -3.4 4.5 .4z');
    c.save();
    c.clip(cap);
    c.fillStyle = '#a8798a'; c.fillRect(-6, -13, 13, 14);
    for (const [y, turn] of [[-4.4, 0], [-8, 0.12], [-11.2, 0.5]]) at(c, 0, y, () => box(c, -7, 0, 15, 1.7, 0, '#d2b48a'), { turn });
    c.restore();
    box(c, -5.2, -1.4, 10.4, 2.6, 1.1, '#8d6474');
    for (let i = 0; i < 6; i += 1) box(c, -4.2 + i * 1.6, -0.9, 0.4, 1.6, 0.2, 'rgba(255,255,255,0.2)');
    oval(c, 6.2, -8.4, 1.6, 1.6, '#e6d8c8');
  }

  V.addTheme('dim', {
    floor, wall, rug, plant, aquarium, lamp, lamps: [56, 131.4, 189, 259], chair, desk, glow: '40,80,78',
    /** The report: a lavender letter with a sage seal. */
    envelope: (c, x, y, read, t) => V.envelope(c, x, y, read, t, { paper: '#cdc0de', flap: '#b9a9cf', fold: '#8f7fa8', seal: '#6f9a7b', open: ['#8e8a96', '#77737f', '#7f7b87', '#b2aeb8'] }),
    wear: {
      elephant: { body: cardigan, sleeve: '#6f876f' },
      goldfish: { over: cosy, hat: true },
      dunce: {
        cap: stockingCap,
        fallen: (c, t) => {
          // His tea spilt past his feet.
          oval(c, -16.6, 3.4, 4.8, 1.3, '#6e5539');
          at(c, -13.4, 1.6, () => { box(c, -2, -1.6, 4, 3.4, [1.2, 0.3, 0.3, 1.2], '#d9cfc0'); oval(c, -2, 0.1, 0.6, 1.6, '#8a6a44'); }, { turn: 0.1 + Math.sin(t / 300) * 0.05 });
        },
      },
    },
  });
}());
