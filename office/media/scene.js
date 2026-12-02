// EGM Office scene: the floor, the Elephant at the top desk and one station per Goldfish lens.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const W = 320;
  const H = 184;
  const WALL = 40;
  const DOOR = { x: 160, y: 178 };
  const LEAD = { x: 160, y: 62 };
  const SPEED = 46; // pixels per second
  const ORDER = ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'style', 'implementation_readiness', 'codebase_details'];
  const COLUMNS = [48, 112, 208, 272];
  const ROWS = [{ desk: 104, lane: 80 }, { desk: 150, lane: 126 }];
  const STAGE_LIGHT = {
    brainstorm: '#b35fe0', 5: '#4f8fe8', 6: '#2fb5a3', 7: '#e0524f', 8: '#4f8fe8', 9: '#5bb34a',
  };
  const STATIONS = ORDER.map((key, i) => {
    const row = ROWS[Math.floor(i / 4)];
    return { key, x: COLUMNS[i % 4], desk: row.desk, seat: row.desk - 8, lane: row.lane };
  });

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.reset();
      this.fit();
      window.addEventListener('resize', () => this.fit());
      const loop = (t) => { this.update(t); this.draw(t); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    reset() {
      this.fish = new Map();
      this.extra = [];
      this.lead = { mode: 'idle', bubble: null, until: 0 };
      this.last = 0;
      this.light = { stage: null, color: null, waiting: false, done: false };
    }

    /** Ambient light of the office: one color per EGM stage, amber pulse while the person is asked. */
    lightFor(stage) {
      return STAGE_LIGHT[stage] || null;
    }

    fit() {
      const box = this.canvas.parentElement.getBoundingClientRect();
      const scale = Math.max(1, Math.floor(Math.min(box.width / W, (window.innerHeight * 0.55) / H)));
      this.canvas.width = W;
      this.canvas.height = H;
      this.canvas.style.width = `${W * scale}px`;
      this.canvas.style.height = `${H * scale}px`;
    }

    station(key) {
      const known = STATIONS.find((s) => s.key === key);
      if (known) return known;
      let spare = this.extra.find((s) => s.key === key);
      if (!spare) {
        spare = { ...STATIONS[this.extra.length % STATIONS.length], key };
        this.extra.push(spare);
      }
      return spare;
    }

    color(key) {
      return S.LENS_COLORS[key] || '#8a8f9c';
    }

    /** Applies one engine event (same objects as the engine emits). */
    handle(event, now = performance.now()) {
      const lead = this.lead;
      switch (event.type) {
        case 'run.start':
          this.reset();
          break;
        case 'lead.turn.start':
          this.light.waiting = false;
          Object.assign(lead, { mode: 'typing', bubble: 'thinking', until: 0 });
          break;
        case 'lead.turn.end':
          if (event.end === 'wait') Object.assign(lead, { mode: 'idle', bubble: 'paper', until: now + 1800 });
          else Object.assign(lead, { mode: 'idle', bubble: null, until: 0 });
          break;
        case 'gate':
        case 'question':
          Object.assign(lead, { mode: 'waiting', bubble: 'question', until: 0 });
          this.light.waiting = true;
          break;
        case 'answer':
          Object.assign(lead, { mode: 'typing', bubble: 'thinking', until: 0 });
          this.light.waiting = false;
          break;
        case 'lead.error':
          Object.assign(lead, { mode: 'upset', bubble: 'bad', until: 0 });
          break;
        case 'stage':
          Object.assign(this.light, { stage: event.stage, color: this.lightFor(event.stage), done: false });
          break;
        case 'chat.start':
          // The Elephant is the Copilot Chat agent: it hands the work over and waits.
          this.reset();
          Object.assign(this.lead, { mode: 'idle', bubble: 'paper', until: now + 1800 });
          break;
        case 'chat.end':
          Object.assign(lead, { mode: 'typing', bubble: 'thinking', until: now + 2500 });
          for (const fish of this.fish.values()) if (fish.state !== 'gone' && fish.state !== 'leave') this.leave(fish, now + 1800);
          break;
        case 'run.end':
          Object.assign(this.light, { waiting: false, done: event.status === 'done' });
          if (event.status === 'done') Object.assign(lead, { mode: 'happy', bubble: 'ok', until: 0 });
          else if (event.status === 'stopped') Object.assign(lead, { mode: 'idle', bubble: 'stop', until: 0 });
          else Object.assign(lead, { mode: 'upset', bubble: 'bad', until: 0 });
          for (const fish of this.fish.values()) if (fish.state !== 'gone' && fish.state !== 'leave') this.leave(fish, now + 400);
          break;
        case 'goldfish.start': {
          const st = this.station(event.key);
          let fish = this.fish.get(event.id);
          if (fish && (fish.state === 'working' || fish.state === 'resting')) {
            Object.assign(fish, { state: 'working', bubble: 'thinking' });
          } else {
            fish = {
              id: event.id, key: event.key, st, x: DOOR.x, y: DOOR.y, alpha: 0, state: 'walk-in', bubble: null,
              path: [{ x: DOOR.x, y: st.lane }, { x: st.x, y: st.lane }, { x: st.x, y: st.seat }], pending: null, leaveAt: 0,
            };
            this.fish.set(event.id, fish);
          }
          break;
        }
        case 'goldfish.end': {
          const fish = this.fish.get(event.id);
          if (!fish) break;
          const final = event.status === 'completed' || event.attempt >= 2 || event.attempt === 0;
          const apply = () => {
            fish.bubble = event.status === 'completed' ? 'ok' : 'bad';
            fish.state = 'resting';
            if (final) this.leave(fish, performance.now() + 1800);
          };
          if (fish.state === 'walk-in') fish.pending = apply;
          else apply();
          break;
        }
        default:
          break;
      }
    }

    leave(fish, at) {
      fish.leaveAt = at;
    }

    update(t) {
      const dt = Math.min(0.1, this.last ? (t - this.last) / 1000 : 0);
      this.last = t;
      if (this.lead.until && t > this.lead.until) Object.assign(this.lead, { bubble: null, until: 0 });
      for (const fish of this.fish.values()) {
        if (fish.leaveAt && t >= fish.leaveAt && fish.state !== 'leave' && fish.state !== 'gone') {
          fish.state = 'leave';
          fish.bubble = null;
          fish.path = [{ x: fish.st.x, y: fish.st.lane }, { x: DOOR.x, y: fish.st.lane }, { x: DOOR.x, y: DOOR.y }];
        }
        if (fish.state === 'walk-in' || fish.state === 'leave') {
          fish.alpha = fish.state === 'walk-in' ? Math.min(1, fish.alpha + dt * 3) : fish.alpha;
          const target = fish.path[0];
          if (!target) {
            if (fish.state === 'walk-in') {
              fish.state = 'working';
              fish.bubble = 'thinking';
              if (fish.pending) { fish.pending(); fish.pending = null; }
            } else {
              fish.alpha = Math.max(0, fish.alpha - dt * 3);
              if (fish.alpha === 0) fish.state = 'gone';
            }
            continue;
          }
          const dx = target.x - fish.x;
          const dy = target.y - fish.y;
          const dist = Math.hypot(dx, dy);
          const stepLen = SPEED * dt;
          if (dist <= stepLen) { fish.x = target.x; fish.y = target.y; fish.path.shift(); } else { fish.x += (dx / dist) * stepLen; fish.y += (dy / dist) * stepLen; }
          fish.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        }
      }
    }

    draw(t) {
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      S.floor(ctx, W, H, WALL);
      S.wall(ctx, W, WALL);
      S.aquarium(ctx, 140, 10, t);
      this.drawLamps(ctx, t);
      S.rect(ctx, 136, 52, 48, 26, S.P.rug); S.rect(ctx, 136, 52, 48, 1, S.P.rugEdge); S.rect(ctx, 136, 77, 48, 1, S.P.rugEdge);
      S.plant(ctx, 4, WALL + 2); S.plant(ctx, W - 16, WALL + 2); S.plant(ctx, 4, H - 22); S.plant(ctx, W - 16, H - 22);
      S.door(ctx, DOOR.x - 12, H - 10);
      // Elephant behind the lead desk.
      S.chair(ctx, LEAD.x, LEAD.y + 2);
      S.elephant(ctx, LEAD.x - 3, LEAD.y - 13, this.lead.mode, t);
      S.desk(ctx, LEAD.x, LEAD.y, S.P.gold, this.lead.mode === 'typing', t);
      const seated = [...this.fish.values()].filter((f) => f.state === 'working' || f.state === 'resting');
      for (const st of [...STATIONS, ...this.extra.filter((e) => !STATIONS.includes(e))]) {
        const who = seated.find((f) => f.st === st);
        S.chair(ctx, st.x, st.desk);
        if (who) S.goldfish(ctx, st.x, st.seat, this.color(who.key), 'down', false, true, t, 1);
        S.desk(ctx, st.x, st.desk, this.color(st.key), !!who && who.state === 'working', t);
      }
      const walkers = [...this.fish.values()].filter((f) => f.state === 'walk-in' || f.state === 'leave').sort((a, b) => a.y - b.y);
      for (const f of walkers) S.goldfish(ctx, f.x, f.y, this.color(f.key), f.dir || 'up', true, false, t, f.alpha);
      if (this.lead.bubble) S.bubble(ctx, LEAD.x - 3, LEAD.y - 22, this.lead.bubble, t);
      for (const f of seated) if (f.bubble) S.bubble(ctx, f.x, f.y - 12, f.bubble, t);
      this.drawAmbient(ctx, t);
    }

    /** Current light color and strength (0..1), or null for the plain office. */
    ambient(t) {
      const l = this.light;
      if (l.waiting) return { color: '#f5b83d', strength: 0.55 + 0.45 * Math.sin(t / 260) };
      if (l.done) return { color: '#ffe8a3', strength: 0.6 };
      return l.color ? { color: l.color, strength: 1 } : null;
    }

    drawLamps(ctx, t) {
      const a = this.ambient(t);
      for (const x of [60, 120, 200, 262]) {
        S.rect(ctx, x - 3, 30, 6, 2, S.P.wallTrim);
        S.rect(ctx, x - 2, 32, 4, 3, a ? a.color : '#c9c4b0');
        if (!a) continue;
        ctx.globalAlpha = 0.25 * a.strength;
        S.rect(ctx, x - 6, 35, 12, 3, a.color);
        ctx.globalAlpha = 0.12 * a.strength;
        S.rect(ctx, x - 10, 38, 20, 4, a.color);
        ctx.globalAlpha = 1;
      }
    }

    drawAmbient(ctx, t) {
      const a = this.ambient(t);
      if (!a) return;
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.45 * a.strength;
      ctx.fillStyle = a.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    /** Where a station sits on the canvas (logical pixels), for overlays drawn by the panel. */
    stationAt(key) {
      const st = STATIONS.find((s) => s.key === key) || this.extra.find((s) => s.key === key);
      return st ? { x: st.x, y: st.seat - 22 } : null;
    }
  }

  window.EGMScene = Scene;
  window.EGMStations = STATIONS;
}());
