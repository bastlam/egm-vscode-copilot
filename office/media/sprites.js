// EGM Office pixel art, drawn in code (original characters and decor; 1 unit = 1 screen pixel before scaling).
(function () {
  'use strict';
  const P = {
    outline: '#2b2233', wallTop: '#3d4a6b', wall: '#55648c', wallTrim: '#2f3a57', window: '#9fd3e8', windowLight: '#d6f1fa',
    floorA: '#b98b5a', floorB: '#a97c4f', floorLine: '#8d643d', rug: '#7a3e48', rugEdge: '#e0b45a',
    desk: '#8a5a34', deskTop: '#a8743f', deskEdge: '#5e3b20', monitor: '#26303d', screen: '#5fd3a0', screenOff: '#33424f',
    paper: '#f4efe2', chair: '#4a3b5c', plant: '#3f9b4f', plantDark: '#2c7239', pot: '#c2683f', water: '#74c7ec', glass: '#cfeffa',
    elephant: '#9aa3b5', elephantShade: '#7c8598', elephantEar: '#c79aa8', tusk: '#f6f2e4', eye: '#1c1720', cheek: '#e9a7b3',
    fish: '#f28c28', fishShade: '#d36b14', fishFin: '#ffc15e', skin: '#ffffff', shoe: '#2b2233', pants: '#3b4766',
    bubble: '#ffffff', ok: '#3fbf6f', bad: '#e5484d', wait: '#f5b83d', ink: '#2b2233', door: '#6b4426', doorFrame: '#4a2e18', gold: '#e0b45a',
  };
  const LENS_COLORS = {
    zoom_out: '#4f8fe8', inventive_catalyst: '#b35fe0', comprehension: '#2fb5a3', design_critic: '#e0524f',
    structural: '#e0a03c', style: '#e86fb4', implementation_readiness: '#5bb34a', codebase_details: '#6f7de0',
  };

  function rect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

  function floor(ctx, w, h, top) {
    for (let y = top; y < h; y += 8) {
      const shift = ((y - top) / 8) % 2 ? 12 : 0;
      for (let x = -shift; x < w; x += 24) {
        rect(ctx, x, y, 24, 8, ((x + shift) / 24 + (y - top) / 8) % 2 ? P.floorA : P.floorB);
        rect(ctx, x, y + 7, 24, 1, P.floorLine);
        rect(ctx, x + 23, y, 1, 7, P.floorLine);
      }
    }
  }

  /** Color between a and b (#rrggbb), k from 0 (a) to 1 (b). */
  function mix(a, b, k) {
    const n = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k)).join(',')})`;
  }

  /** Back wall and its windows; night (0..1) turns the sky dark, with stars and a moon. */
  function wall(ctx, w, height, night = 0) {
    rect(ctx, 0, 0, w, height, P.wall);
    rect(ctx, 0, 0, w, 6, P.wallTop);
    rect(ctx, 0, height - 3, w, 3, P.wallTrim);
    for (const wx of [24, 76, 228, 280]) {
      rect(ctx, wx - 1, 9, 30, 20, P.wallTrim);
      rect(ctx, wx, 10, 28, 18, night ? mix(P.window, '#141a3a', night) : P.window);
      if (night < 1) {
        ctx.globalAlpha = 1 - night;
        rect(ctx, wx + 2, 12, 8, 5, P.windowLight);
        ctx.globalAlpha = 1;
      }
      if (night > 0.5) {
        ctx.globalAlpha = (night - 0.5) * 2;
        for (const [sx, sy] of [[4, 3], [20, 5], [9, 13], [24, 14], [17, 2]]) rect(ctx, wx + sx, 10 + sy, 1, 1, '#e8ecff');
        if (wx === 228) { rect(ctx, wx + 4, 12, 4, 4, '#f4f1d0'); rect(ctx, wx + 6, 12, 2, 2, '#141a3a'); }
        ctx.globalAlpha = 1;
      }
      rect(ctx, wx + 13, 10, 2, 18, P.wallTrim);
      rect(ctx, wx, 18, 28, 1, P.wallTrim);
    }
  }

  /** Aquarium on the wall: the goldfish's home, with a fish swimming (t in ms). */
  function aquarium(ctx, x, y, t) {
    rect(ctx, x - 1, y - 1, 42, 22, P.outline);
    rect(ctx, x, y, 40, 20, P.water);
    rect(ctx, x, y, 40, 3, P.glass);
    rect(ctx, x + 2, y + 16, 36, 4, P.gold);
    rect(ctx, x + 6, y + 10, 2, 6, P.plant); rect(ctx, x + 9, y + 8, 2, 8, P.plantDark); rect(ctx, x + 32, y + 11, 2, 5, P.plant);
    swimmer(ctx, x + 14, y + 8, t);
  }

  /** A small fish swimming to and fro around (x, y), blowing a bubble now and then. */
  function swimmer(ctx, x, y, t) {
    const fx = x + Math.round(Math.sin(t / 900) * 10);
    const fy = y + Math.round(Math.sin(t / 400) * 1.5);
    const left = Math.cos(t / 900) < 0;
    rect(ctx, fx, fy, 5, 3, P.fish);
    rect(ctx, left ? fx + 5 : fx - 2, fy, 2, 3, P.fishFin);
    rect(ctx, left ? fx + 1 : fx + 3, fy, 1, 1, P.eye);
    if (Math.floor(t / 600) % 3 === 0) rect(ctx, fx + 2, fy - 3 - (Math.floor(t / 200) % 3), 1, 1, P.glass);
  }

  /** Rug in front of the lead desk. */
  function rug(ctx, x, y, w, h) {
    rect(ctx, x, y, w, h, P.rug); rect(ctx, x, y, w, 1, P.rugEdge); rect(ctx, x, y + h - 1, w, 1, P.rugEdge);
  }

  /** Ceiling lamp hanging at x; light = { color, strength } while the stage colours the room, else null. */
  function lamp(ctx, x, light) {
    rect(ctx, x - 3, 30, 6, 2, P.wallTrim);
    rect(ctx, x - 2, 32, 4, 3, light ? light.color : '#c9c4b0');
    if (!light) return;
    ctx.globalAlpha = 0.25 * light.strength;
    rect(ctx, x - 6, 35, 12, 3, light.color);
    ctx.globalAlpha = 0.12 * light.strength;
    rect(ctx, x - 10, 38, 20, 4, light.color);
    ctx.globalAlpha = 1;
  }

  function plant(ctx, x, y) {
    rect(ctx, x + 2, y + 10, 8, 7, P.pot); rect(ctx, x + 1, y + 10, 10, 2, '#a8532f');
    rect(ctx, x + 3, y + 2, 6, 8, P.plant); rect(ctx, x, y + 4, 4, 5, P.plantDark); rect(ctx, x + 8, y + 3, 4, 5, P.plantDark);
    rect(ctx, x + 5, y, 2, 3, P.plant);
  }

  function door(ctx, x, y) {
    rect(ctx, x - 2, y - 2, 28, 14, P.doorFrame);
    rect(ctx, x, y, 24, 12, P.door);
    rect(ctx, x + 11, y, 2, 12, P.doorFrame);
    rect(ctx, x + 8, y + 6, 2, 2, P.gold); rect(ctx, x + 14, y + 6, 2, 2, P.gold);
  }

  /** Chair back, drawn before the seated character. */
  function chair(ctx, x, y) {
    rect(ctx, x - 6, y - 15, 12, 9, P.outline);
    rect(ctx, x - 5, y - 14, 10, 8, '#7b6896');
    rect(ctx, x - 5, y - 14, 10, 2, '#9886b3');
  }

  /** A workstation seen from the front: desk and monitor (lit while busy); accent = lens color. */
  function desk(ctx, x, y, accent, lit, t) {
    rect(ctx, x - 14, y + 2, 28, 12, P.deskEdge);
    rect(ctx, x - 14, y, 28, 11, P.deskTop);
    rect(ctx, x - 14, y + 10, 28, 1, P.desk);
    // Monitor on the right side, so the person behind the desk stays visible.
    rect(ctx, x + 3, y - 8, 11, 8, P.monitor);
    rect(ctx, x + 4, y - 7, 9, 6, lit ? (Math.floor(t / 300) % 2 ? P.screen : '#7fe6b8') : P.screenOff);
    rect(ctx, x + 7, y, 3, 1, P.monitor);
    rect(ctx, x - 5, y + 3, 10, 3, '#d9d4c7');
    rect(ctx, x - 4, y + 4, 8, 1, '#b3ad9f');
    rect(ctx, x - 13, y + 2, 6, 5, P.paper);
    rect(ctx, x - 13, y + 1, 4, 1, accent);
  }

  /**
   * The Elephant (lead). mode: idle | typing | waiting | happy | upset | sleep. Seated by default
   * (legs hidden by the desk); `walk` = { dir: down | up | left | right, moving } draws it on its
   * legs, walking or standing, facing `dir`.
   */
  function elephant(ctx, x, y, mode, t, walk = null) {
    const bob = mode === 'typing' ? Math.floor(t / 180) % 2 : 0;
    const step = walk?.moving ? Math.floor(t / 200) % 2 : 0;
    const dir = walk?.dir ?? 'down';
    // Asleep: the head sinks by one pixel on each slow breath, eyes closed.
    if (mode === 'sleep') y += Math.floor(t / 1400) % 2;
    if (walk) {
      // Stubby legs under the body, one lifted at each step.
      rect(ctx, x - 5, y + 10, 4, 4 - step, P.elephantShade); rect(ctx, x + 1, y + 10, 4, 3 + step, P.elephantShade);
      rect(ctx, x - 5, y + 13 - step, 4, 1, '#5d6577'); rect(ctx, x + 1, y + 12 + step, 4, 1, '#5d6577');
    }
    rect(ctx, x - 9, y - 4, 4, 9, P.elephantEar); rect(ctx, x + 5, y - 4, 4, 9, P.elephantEar);
    rect(ctx, x - 10, y - 5, 5, 11, P.elephantShade); rect(ctx, x + 5, y - 5, 5, 11, P.elephantShade);
    rect(ctx, x - 9, y - 4, 3, 9, P.elephantEar); rect(ctx, x + 6, y - 4, 3, 9, P.elephantEar);
    rect(ctx, x - 5, y - 7, 10, 10, P.elephant);
    rect(ctx, x - 5, y - 7, 10, 2, '#b2bac9');
    // Seen from behind (walking away): no face, no trunk.
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    if (dir !== 'up') {
      if (mode === 'sleep') { rect(ctx, x - 4, y - 2, 2, 1, P.eye); rect(ctx, x + 2, y - 2, 2, 1, P.eye); }
      else { rect(ctx, x - 3 + ex, y - 3, 1, 2, P.eye); rect(ctx, x + 2 + ex, y - 3, 1, 2, P.eye); }
      rect(ctx, x - 4 + ex, y, 2, 1, P.cheek); rect(ctx, x + 2 + ex, y, 2, 1, P.cheek);
    }
    rect(ctx, x - 6, y + 3, 12, 8, P.elephant);
    if (dir !== 'up') {
      rect(ctx, x - 1 + ex, y + 1, 2, 5 + bob, P.elephantShade);
      rect(ctx, x - 3 + ex, y + 2, 1, 2, P.tusk); rect(ctx, x + 2 + ex, y + 2, 1, 2, P.tusk);
    }
    // Arms: on the desk when seated, swinging when walking.
    if (walk) { rect(ctx, x - 7, y + 5 + step, 2, 4, P.elephantShade); rect(ctx, x + 5, y + 6 - step, 2, 4, P.elephantShade); }
    else { rect(ctx, x - 7, y + 6 - bob, 3, 3, P.elephantShade); rect(ctx, x + 4, y + 6 - (1 - bob), 3, 3, P.elephantShade); }
    if (mode === 'happy') { rect(ctx, x - 8, y - 10, 2, 2, P.gold); rect(ctx, x + 7, y - 11, 2, 2, P.gold); }
  }

  /**
   * A Goldfish reviewer: fish head on an office worker body. dir: down | up | left | right.
   * walking toggles the legs; seated hides them behind the desk.
   */
  function goldfish(ctx, x, y, shirt, dir, walking, seated, t, alpha) {
    ctx.globalAlpha = alpha;
    const step = walking ? Math.floor(t / 140) % 2 : 0;
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, P.pants); rect(ctx, x + 1, y + 6, 2, 3 + step, P.pants);
      rect(ctx, x - 3, y + 10 - step, 2, 1, P.shoe); rect(ctx, x + 1, y + 9 + step, 2, 1, P.shoe);
    }
    rect(ctx, x - 4, y, 8, 7, shirt);
    rect(ctx, x - 1, y, 2, 2, P.skin);
    rect(ctx, x - 5, y + 1 + step, 1, 4, shirt); rect(ctx, x + 4, y + 2 - step, 1, 4, shirt);
    // Head: round orange fish, fins on the sides, tail fin on top.
    rect(ctx, x - 4, y - 8, 8, 7, P.fish);
    rect(ctx, x - 3, y - 9, 6, 1, P.fish);
    rect(ctx, x - 4, y - 3, 8, 2, P.fishShade);
    rect(ctx, x - 2, y - 11, 4, 2, P.fishFin);
    rect(ctx, x - 6, y - 6, 2, 3, P.fishFin); rect(ctx, x + 4, y - 6, 2, 3, P.fishFin);
    if (dir !== 'up') {
      const ex = dir === 'left' ? -2 : dir === 'right' ? 1 : 0;
      rect(ctx, x - 2 + ex, y - 6, 2, 2, P.skin); rect(ctx, x + 1 + ex, y - 6, 2, 2, P.skin);
      rect(ctx, x - 1 + ex, y - 5, 1, 1, P.eye); rect(ctx, x + 2 + ex, y - 5, 1, 1, P.eye);
      rect(ctx, x + ex, y - 3, 1, 1, P.fishShade);
    }
    ctx.globalAlpha = 1;
  }

  /** Line of pixels from (x0, y0) to (x1, y1), for the clock's hands. */
  function line(ctx, x0, y0, x1, y1, color) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i += 1) rect(ctx, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1, color);
  }

  /** A round wall clock at (x, y), its centre, showing the time of `now`, its second hand going round. */
  function clock(ctx, x, y, now) {
    rect(ctx, x - 3, y - 6, 7, 13, P.outline); rect(ctx, x - 6, y - 3, 13, 7, P.outline);
    rect(ctx, x - 5, y - 5, 11, 11, P.outline);
    rect(ctx, x - 2, y - 5, 5, 11, '#f4efe2'); rect(ctx, x - 5, y - 2, 11, 5, '#f4efe2'); rect(ctx, x - 4, y - 4, 9, 9, '#f4efe2');
    for (const [dx, dy] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) rect(ctx, x + dx, y + dy, 1, 1, '#9a93a6');
    const hand = (turns, length, color) => {
      const a = turns * Math.PI * 2;
      line(ctx, x, y, x + Math.sin(a) * length, y - Math.cos(a) * length, color);
    };
    const s = now.getSeconds();
    const m = now.getMinutes() + s / 60;
    hand(((now.getHours() % 12) + m / 60) / 12, 2.4, P.ink);
    hand(m / 60, 3.6, P.ink);
    hand(s / 60, 4, '#e0524f');
    rect(ctx, x, y, 1, 1, P.ink);
  }

  /** The coffee the dunce brought, on a desk: steaming while `hot`. */
  function coffeeCup(ctx, x, y, t, hot) {
    rect(ctx, x - 1, y - 1, 6, 5, P.outline);
    rect(ctx, x, y, 4, 3, '#f4efe6'); rect(ctx, x, y, 4, 1, '#7a4a2a');
    rect(ctx, x + 4, y + 1, 2, 1, P.outline);
    if (!hot) return;
    const s = Math.floor(t / 350) % 3;
    rect(ctx, x + 1 + (s === 1 ? 1 : 0), y - 2 - (s % 2), 1, 1, '#c9c4d1');
    rect(ctx, x + 2 - (s === 2 ? 1 : 0), y - 4 + (s % 2), 1, 1, '#c9c4d1');
  }

  /** A sheet the Elephant holds up to read, its lines going by. */
  function heldSheet(ctx, x, y, t) {
    rect(ctx, x - 5, y - 1, 10, 9, P.outline);
    rect(ctx, x - 4, y, 8, 7, P.paper);
    const s = Math.floor(t / 600) % 3;
    for (let i = 0; i < 3; i += 1) rect(ctx, x - 3, y + 1 + ((i + s) % 3) * 2, i === 1 ? 4 : 6, 1, '#9a93a6');
  }

  /** Speech bubble above a character: kind = thinking | question | ok | cup | bad | paper | stop… */
  function bubble(ctx, x, y, kind, t) {
    const lift = kind === 'question' ? Math.round(Math.sin(t / 150)) : 0;
    const by = y - 12 + lift;
    rect(ctx, x - 6, by - 1, 12, 10, P.outline);
    rect(ctx, x - 5, by, 10, 8, P.bubble);
    rect(ctx, x - 1, by + 8, 2, 2, P.outline);
    if (kind === 'thinking') {
      const n = Math.floor(t / 300) % 4;
      for (let i = 0; i < 3; i += 1) rect(ctx, x - 4 + i * 3, by + 4, 2, 2, i < n ? P.ink : '#c9c4d1');
    } else if (kind === 'question') {
      rect(ctx, x - 2, by + 1, 4, 1, P.wait); rect(ctx, x + 1, by + 2, 1, 2, P.wait); rect(ctx, x - 1, by + 4, 2, 1, P.wait); rect(ctx, x - 1, by + 6, 2, 1, P.wait);
    } else if (kind === 'ok') {
      rect(ctx, x - 3, by + 4, 1, 1, P.ok); rect(ctx, x - 2, by + 5, 1, 1, P.ok); rect(ctx, x - 1, by + 6, 1, 1, P.ok);
      rect(ctx, x, by + 5, 1, 1, P.ok); rect(ctx, x + 1, by + 4, 1, 1, P.ok); rect(ctx, x + 2, by + 3, 1, 1, P.ok); rect(ctx, x + 3, by + 2, 1, 1, P.ok);
    } else if (kind === 'cup') {
      // A small golden trophy cup: the action is won.
      const gold = '#e0b45a', dark = '#b8862f';
      rect(ctx, x - 3, by + 1, 6, 3, gold); rect(ctx, x + 1, by + 2, 2, 2, dark);
      rect(ctx, x - 4, by + 2, 1, 1, gold); rect(ctx, x + 3, by + 2, 1, 1, gold);
      rect(ctx, x - 2, by + 4, 4, 1, gold); rect(ctx, x - 1, by + 5, 2, 1, dark);
      rect(ctx, x - 2, by + 6, 4, 1, dark); rect(ctx, x - 2, by + 2, 1, 1, '#fff3c4');
    } else if (kind === 'bad') {
      rect(ctx, x - 1, by + 1, 2, 4, P.bad); rect(ctx, x - 1, by + 6, 2, 1, P.bad);
    } else if (kind === 'paper') {
      rect(ctx, x - 3, by + 1, 6, 6, P.paper); rect(ctx, x - 2, by + 2, 4, 1, '#9a93a6'); rect(ctx, x - 2, by + 4, 4, 1, '#9a93a6');
    } else if (kind === 'read') {
      // A magnifying glass going over a line.
      const m = Math.floor(t / 400) % 2;
      rect(ctx, x - 4, by + 2, 6, 1, '#c9c4d1'); rect(ctx, x - 4, by + 5, 5, 1, '#c9c4d1');
      rect(ctx, x - 3 + m, by + 1, 4, 1, P.ink); rect(ctx, x - 4 + m, by + 2, 1, 2, P.ink); rect(ctx, x + m, by + 2, 1, 2, P.ink);
      rect(ctx, x - 3 + m, by + 4, 4, 1, P.ink); rect(ctx, x - 3 + m, by + 2, 3, 2, '#cfeffa');
      rect(ctx, x + 1 + m, by + 5, 1, 1, '#7a4a2a'); rect(ctx, x + 2 + m, by + 6, 1, 1, '#7a4a2a');
    } else if (kind === 'write') {
      // A pencil writing a line that grows.
      const n = 1 + (Math.floor(t / 250) % 4);
      rect(ctx, x - 4, by + 6, n * 2, 1, P.ink);
      const px = x - 4 + n * 2;
      rect(ctx, px, by + 5, 1, 1, '#2b2233'); rect(ctx, px + 1, by + 4, 1, 1, '#f3c969'); rect(ctx, px + 2, by + 3, 1, 1, '#f3c969');
      rect(ctx, px + 3, by + 2, 1, 1, '#f3c969'); rect(ctx, px + 4, by + 1, 1, 1, '#e86fa8');
    } else if (kind === 'terminal') {
      // A small screen: prompt and blinking cursor.
      rect(ctx, x - 4, by + 1, 8, 6, '#1d2b24');
      rect(ctx, x - 3, by + 2, 1, 1, '#7fe6b8'); rect(ctx, x - 2, by + 3, 1, 1, '#7fe6b8'); rect(ctx, x - 3, by + 4, 1, 1, '#7fe6b8');
      if (Math.floor(t / 400) % 2) rect(ctx, x, by + 4, 2, 1, '#7fe6b8');
    } else if (kind === 'globe') {
      // The world, its meridian turning.
      const c = '#4f8fe8';
      rect(ctx, x - 2, by + 1, 4, 6, c); rect(ctx, x - 3, by + 2, 6, 4, c);
      rect(ctx, x - 3, by + 4, 6, 1, '#9fd4ff');
      rect(ctx, x - 2 + (Math.floor(t / 300) % 4), by + 1, 1, 6, '#9fd4ff');
      rect(ctx, x - 1, by + 2, 2, 1, '#5bb34a');
    } else if (kind === 'stop') {
      rect(ctx, x - 2, by + 2, 4, 4, P.bad);
    } else if (kind === 'zzz') {
      const c = '#6f7de0';
      rect(ctx, x - 4, by + 4, 3, 1, c); rect(ctx, x - 3, by + 5, 1, 1, c); rect(ctx, x - 4, by + 6, 3, 1, c);
      rect(ctx, x, by + 1, 4, 1, c); rect(ctx, x + 2, by + 2, 1, 1, c); rect(ctx, x + 1, by + 3, 1, 1, c); rect(ctx, x, by + 4, 4, 1, c);
    } else if (kind === 'heart') {
      const c = '#e0524f';
      rect(ctx, x - 3, by + 2, 2, 2, c); rect(ctx, x + 1, by + 2, 2, 2, c); rect(ctx, x - 3, by + 3, 6, 2, c);
      rect(ctx, x - 2, by + 5, 4, 1, c); rect(ctx, x - 1, by + 6, 2, 1, c);
    } else if (kind === 'note') {
      const c = '#2b2233';
      rect(ctx, x + 1, by + 1, 1, 5, c); rect(ctx, x + 1, by + 1, 3, 1, c); rect(ctx, x - 1, by + 5, 3, 2, c);
    } else if (kind === 'star') {
      const c = '#e0b45a';
      rect(ctx, x - 1, by + 1, 2, 6, c); rect(ctx, x - 3, by + 3, 6, 2, c); rect(ctx, x - 2, by + 2, 4, 4, c);
    } else if (kind === 'sweat') {
      const c = '#74c7ec';
      rect(ctx, x, by + 1, 1, 1, c); rect(ctx, x - 1, by + 2, 2, 2, c); rect(ctx, x - 2, by + 4, 4, 2, c); rect(ctx, x - 1, by + 6, 2, 1, c);
    } else if (kind === 'surprise') {
      // "!?" jumping up a little.
      const j = Math.floor(t / 200) % 2;
      rect(ctx, x - 3, by + 1 - j, 2, 4, '#e0524f'); rect(ctx, x - 3, by + 6 - j, 2, 1, '#e0524f');
      rect(ctx, x, by + 1, 3, 1, '#4f8fe8'); rect(ctx, x + 2, by + 2, 1, 2, '#4f8fe8'); rect(ctx, x + 1, by + 4, 1, 1, '#4f8fe8'); rect(ctx, x + 1, by + 6, 1, 1, '#4f8fe8');
    } else if (kind === 'smile') {
      const c = '#e0b45a';
      rect(ctx, x - 3, by + 1, 6, 6, c); rect(ctx, x - 4, by + 2, 8, 4, c);
      rect(ctx, x - 2, by + 3, 1, 1, P.ink); rect(ctx, x + 1, by + 3, 1, 1, P.ink);
      rect(ctx, x - 2, by + 5, 4, 1, P.ink);
    } else if (kind === 'laugh') {
      // Laughing face: closed eyes, wide open mouth, a tear of joy.
      const c = '#e0b45a';
      rect(ctx, x - 3, by + 1, 6, 6, c); rect(ctx, x - 4, by + 2, 8, 4, c);
      rect(ctx, x - 3, by + 3, 2, 1, P.ink); rect(ctx, x + 1, by + 3, 2, 1, P.ink);
      rect(ctx, x - 2, by + 4, 4, 2, '#b0614f');
      if (Math.floor(t / 250) % 2) rect(ctx, x + 4, by + 3, 1, 2, '#74c7ec');
    } else if (kind === 'idea') {
      // A light bulb that flickers on.
      const on = Math.floor(t / 300) % 3 !== 0;
      rect(ctx, x - 2, by + 1, 4, 4, on ? '#ffe066' : '#d8d3c6'); rect(ctx, x - 3, by + 2, 6, 2, on ? '#ffe066' : '#d8d3c6');
      rect(ctx, x - 1, by + 5, 2, 1, '#9a93a6'); rect(ctx, x - 1, by + 6, 2, 1, '#6c6776');
      if (on) { rect(ctx, x - 5, by + 1, 1, 1, P.gold); rect(ctx, x + 4, by + 1, 1, 1, P.gold); }
    } else if (kind === 'coffee') {
      rect(ctx, x - 3, by + 3, 5, 4, '#f4efe6'); rect(ctx, x + 2, by + 4, 1, 2, '#f4efe6');
      rect(ctx, x - 2, by + 3, 3, 1, '#7a4a2a');
      const s = Math.floor(t / 300) % 2;
      rect(ctx, x - 2 + s, by + 1, 1, 1, '#9a93a6'); rect(ctx, x - s, by, 1, 1, '#9a93a6');
    } else if (kind === 'music') {
      const c = '#4f8fe8';
      const b = Math.floor(t / 250) % 2;
      rect(ctx, x - 2, by + b, 6, 1, c); rect(ctx, x - 2, by + b, 1, 5, c); rect(ctx, x + 3, by + b, 1, 5, c);
      rect(ctx, x - 4, by + 4 + b, 3, 2, c); rect(ctx, x + 1, by + 4 + b, 3, 2, c);
    } else if (kind === 'flower') {
      const c = '#e86fa8';
      rect(ctx, x - 1, by + 1, 2, 1, c); rect(ctx, x - 3, by + 2, 2, 2, c); rect(ctx, x + 1, by + 2, 2, 2, c); rect(ctx, x - 1, by + 4, 2, 1, c);
      rect(ctx, x - 1, by + 2, 2, 2, P.gold);
      rect(ctx, x, by + 5, 1, 2, '#5bb34a'); rect(ctx, x + 1, by + 6, 1, 1, '#5bb34a');
    } else if (kind === 'pizza') {
      rect(ctx, x - 4, by + 1, 8, 2, '#d99a4e'); rect(ctx, x - 3, by + 3, 6, 1, '#f3c969'); rect(ctx, x - 2, by + 4, 4, 1, '#f3c969');
      rect(ctx, x - 1, by + 5, 2, 1, '#f3c969'); rect(ctx, x - 2, by + 3, 1, 1, P.bad); rect(ctx, x + 1, by + 4, 1, 1, P.bad);
    } else if (kind === 'sun') {
      const c = '#f5b83d';
      rect(ctx, x - 2, by + 2, 4, 4, c);
      const r = Math.floor(t / 400) % 2;
      if (r) { rect(ctx, x - 1, by, 2, 1, c); rect(ctx, x - 1, by + 7, 2, 1, c); rect(ctx, x - 4, by + 3, 1, 2, c); rect(ctx, x + 3, by + 3, 1, 2, c); }
      else { rect(ctx, x - 4, by + 1, 1, 1, c); rect(ctx, x + 3, by + 1, 1, 1, c); rect(ctx, x - 4, by + 6, 1, 1, c); rect(ctx, x + 3, by + 6, 1, 1, c); }
    } else if (kind === 'dizzy') {
      // Three little stars turning around: knocked out for a moment.
      for (let i = 0; i < 3; i += 1) {
        const a = t / 160 + (i * Math.PI * 2) / 3;
        rect(ctx, Math.round(x - 1 + Math.cos(a) * 3), Math.round(by + 3 + Math.sin(a) * 2), 2, 2, i === 0 ? P.gold : '#fff6c9');
      }
    } else if (kind === 'grumble') {
      // A cartoon swear: zigzag, then a red "!" that shakes.
      const c = P.bad;
      const s = Math.floor(t / 90) % 2;
      rect(ctx, x - 4, by + 2 + s, 1, 1, c); rect(ctx, x - 3, by + 3 - s, 1, 1, c); rect(ctx, x - 2, by + 2 + s, 1, 1, c); rect(ctx, x - 1, by + 3 - s, 1, 1, c);
      rect(ctx, x - 4, by + 5 - s, 1, 1, '#2b2233'); rect(ctx, x - 3, by + 6, 1, 1, '#2b2233'); rect(ctx, x - 2, by + 5 + s, 1, 1, '#2b2233');
      rect(ctx, x + 2, by + 1, 2, 4, c); rect(ctx, x + 2, by + 6, 2, 1, c);
    }
  }

  /**
   * A report waiting on a desk: a closed envelope with a red seal that bobs and sparkles until it is
   * read, then an open, greyed envelope. (x, y) is its top-left corner.
   */
  function envelope(ctx, x, y, read, t) {
    const bob = read ? 0 : Math.round((Math.sin(t / 350) + 1) / 2);
    const top = y - bob;
    const body = read ? '#d8d3c6' : '#fffdf4';
    const line = read ? '#a9a395' : '#9a93a6';
    if (read) {
      // Open flap standing up behind the envelope.
      rect(ctx, x + 1, top - 2, 7, 1, P.outline); rect(ctx, x + 2, top - 3, 5, 1, P.outline); rect(ctx, x + 3, top - 4, 3, 1, P.outline);
      rect(ctx, x + 2, top - 2, 5, 1, body); rect(ctx, x + 3, top - 3, 3, 1, body);
    }
    rect(ctx, x, top, 9, 6, P.outline);
    rect(ctx, x + 1, top + 1, 7, 4, body);
    if (!read) {
      // Closed flap (a V) and the seal.
      rect(ctx, x + 1, top + 1, 1, 1, line); rect(ctx, x + 2, top + 2, 1, 1, line); rect(ctx, x + 3, top + 3, 1, 1, line);
      rect(ctx, x + 7, top + 1, 1, 1, line); rect(ctx, x + 6, top + 2, 1, 1, line); rect(ctx, x + 5, top + 3, 1, 1, line);
      rect(ctx, x + 4, top + 3, 1, 1, P.bad);
      if (Math.floor(t / 900) % 3 === 0) {
        rect(ctx, x + 9, top - 2, 1, 1, P.gold); rect(ctx, x + 10, top - 3, 1, 1, '#fff6c9'); rect(ctx, x + 8, top - 3, 1, 1, P.gold);
      }
    } else {
      rect(ctx, x + 2, top + 2, 5, 1, line); rect(ctx, x + 2, top + 4, 3, 1, line);
    }
  }

  /**
   * The office dunce: a purely decorative character with a tall paper cone cap, who naps and
   * hums on free chairs. dir: down | up | left | right.
   */
  function dunce(ctx, x, y, dir, walking, seated, t, asleep = false) {
    if (asleep) y += Math.floor(t / 1600) % 2; // nodding off
    const step = walking ? Math.floor(t / 180) % 2 : 0;
    const shirt = '#8fa3bf';
    if (!seated) {
      rect(ctx, x - 3, y + 6, 2, 4 - step, P.pants); rect(ctx, x + 1, y + 6, 2, 3 + step, P.pants);
      rect(ctx, x - 3, y + 10 - step, 2, 1, P.shoe); rect(ctx, x + 1, y + 9 + step, 2, 1, P.shoe);
    }
    rect(ctx, x - 4, y, 8, 7, shirt);
    rect(ctx, x - 4, y + 3, 8, 1, '#7a8fad');
    rect(ctx, x - 5, y + 1 + step, 1, 4, shirt); rect(ctx, x + 4, y + 2 - step, 1, 4, shirt);
    // Round head.
    rect(ctx, x - 4, y - 7, 8, 7, '#f1c9a5');
    rect(ctx, x - 3, y - 8, 6, 1, '#f1c9a5');
    rect(ctx, x - 4, y - 7, 8, 1, '#d9a982');
    if (dir !== 'up') {
      const ex = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      if (asleep) { rect(ctx, x - 3, y - 4, 2, 1, P.eye); rect(ctx, x + 1, y - 4, 2, 1, P.eye); }
      else { rect(ctx, x - 2 + ex, y - 4, 1, 1, P.eye); rect(ctx, x + 1 + ex, y - 4, 1, 1, P.eye); }
      rect(ctx, x - 1 + ex, y - 2, 2, 1, '#b0614f');
      rect(ctx, x - 3 + ex, y - 3, 1, 1, P.cheek); rect(ctx, x + 2 + ex, y - 3, 1, 1, P.cheek);
    }
    // Paper cone cap, slightly wobbling.
    const tilt = asleep ? 1 : Math.round(Math.sin(t / 500));
    rect(ctx, x - 4, y - 10, 8, 2, P.outline);
    rect(ctx, x - 3, y - 10, 6, 2, P.paper);
    rect(ctx, x - 2 + tilt, y - 13, 4, 3, P.paper);
    rect(ctx, x - 1 + tilt, y - 16, 2, 3, P.paper);
    rect(ctx, x + tilt, y - 18, 1, 2, P.paper);
    rect(ctx, x - 3, y - 9, 6, 1, '#c9c4b0');
    rect(ctx, x - 1 + tilt, y - 13, 2, 1, P.bad);
  }

  /**
   * The dunce flat on the floor after a fall, head towards where it was going, its cap rolled off
   * beside it. (x, y) is where it stood (same as dunce()).
   */
  function dunceFallen(ctx, x, y, dir, t) {
    const f = dir === 'left' ? -1 : 1; // head side
    const shirt = '#8fa3bf';
    const at = (dx, dy, w, h, c) => rect(ctx, f > 0 ? x + dx : x - dx - w, y + dy, w, h, c);
    // Legs and shoes (behind), shirt, then the head lying on its side.
    at(-11, 6, 5, 2, P.pants); at(-11, 8, 5, 1, P.pants); at(-12, 6, 1, 3, P.shoe);
    at(-6, 5, 8, 5, shirt); at(-6, 7, 8, 1, '#7a8fad');
    at(2, 4, 7, 6, '#f1c9a5'); at(2, 4, 1, 6, '#d9a982');
    // Crossed-out eyes (x x).
    at(5, 5, 1, 1, P.eye); at(7, 7, 1, 1, P.eye); at(7, 5, 1, 1, P.eye); at(5, 7, 1, 1, P.eye); at(6, 6, 1, 1, P.eye);
    // The cap, rolled a little further, rocking.
    const rock = Math.round(Math.sin(t / 200));
    at(11, 8 + rock, 2, 2, P.paper); at(13, 8, 3, 2, P.paper); at(16, 8 - rock, 2, 2, P.paper);
    at(13, 8, 1, 2, P.bad); at(11, 10, 7, 1, P.outline);
  }

  /**
   * Room themes (egmOffice.theme): each one draws the decor with the same functions and footprints,
   * so the scene, its characters and their walks stay the same. `night` tints the room after dark;
   * `palette` overrides colours of P for that theme. Other themes are added by themes.js.
   */
  const BASE = { ...P };
  // The characters as the classic office draws them. A theme may dress them (`characters`, same
  // arguments and footprint): a crown, armour, a robot in place of the dunce…
  const CHARACTERS = { elephant, goldfish, dunce, dunceFallen };
  const THEMES = {
    // clockAt: where the wall clock hangs, on a solid part of the wall (never a window), or null.
    classic: { floor, wall, aquarium, plant, door, chair, desk, rug, lamp, envelope, night: '#0b0f2a', palette: {}, characters: {}, clockAt: { x: 204, y: 18 } },
  };
  const dressed = (name) => (...args) => (THEMES[current].characters[name] ?? CHARACTERS[name])(...args);
  let current = 'classic';

  function addTheme(name, theme) {
    THEMES[name] = { ...THEMES.classic, ...theme };
  }

  /** Switches the decor to theme `name`; an unknown name keeps the classic office. Returns the name used. */
  function setTheme(name) {
    current = THEMES[name] ? name : 'classic';
    for (const key of Object.keys(P)) delete P[key];
    Object.assign(P, BASE, THEMES[current].palette);
    return current;
  }

  /** Decor functions of the current theme. */
  const decor = () => THEMES[current];

  window.EGMSprites = {
    P, LENS_COLORS, THEMES, rect, mix, swimmer, floor, wall, aquarium, plant, door, chair, desk, rug, lamp,
    // The report waiting on a desk, drawn the theme's way (the classic office keeps its envelope).
    envelope: (...args) => THEMES[current].envelope(...args),
    elephant: dressed('elephant'), goldfish: dressed('goldfish'), dunce: dressed('dunce'), dunceFallen: dressed('dunceFallen'),
    characters: CHARACTERS, bubble, heldSheet, clock, coffeeCup, addTheme, setTheme, decor, theme: () => current,
  };
}());
