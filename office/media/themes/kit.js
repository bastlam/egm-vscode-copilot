// EGM Office: helpers shared by the room themes of media/themes/ (loaded after sprites.js,
// before the theme files). See themes/README.md.
(function () {
  'use strict';
  const { rect } = window.EGMSprites;

  /** Stable pseudo-random number from a position, for decor details that must not flicker. */
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  };

  // Characters (costumes): breathing, steps, mirrored drawing.
  /** The elephant's head moves down one pixel on each slow breath when asleep (as in sprites.js). */
  const headY = (y, mode, t) => (mode === 'sleep' ? y + (Math.floor(t / 1400) % 2) : y);
  const stepOf = (walking, t, period) => (walking ? Math.floor(t / period) % 2 : 0);
  /** Draws with x mirrored around `x` when `flip` (lying characters, head left or right). */
  const mirrored = (ctx, x, y, flip) => (dx, dy, w, h, c) => rect(ctx, flip ? x - dx - w : x + dx, y + dy, w, h, c);

  // Reports on the desks: until read, they bob and sparkle; INK outlines them.
  const bobOf = (read, t) => (read ? 0 : Math.round((Math.sin(t / 350) + 1) / 2));
  function sparkle(ctx, x, top, t) {
    if (Math.floor(t / 900) % 3 !== 0) return;
    rect(ctx, x + 9, top - 2, 1, 1, '#e0b45a'); rect(ctx, x + 10, top - 3, 1, 1, '#fff6c9'); rect(ctx, x + 8, top - 3, 1, 1, '#e0b45a');
  }
  const INK = '#2b2233';

  window.EGMThemeKit = { hash, headY, stepOf, mirrored, bobOf, sparkle, INK };
}());
