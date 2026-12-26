// EGM Office scene: the floor, the Elephant at the top desk and one station per Goldfish lens.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const W = 320;
  const H = 184;
  /** How much larger than its whole scale the office is drawn. */
  const GROW = 1.1;
  /** Width the Elephant's question takes beside the office (.gate's flex basis, plus the gap). */
  const QUESTION_W = 272;
  /** Extra width the question must keep beside a larger office. */
  const ROOMY = 128;
  const WALL = 40;
  const DOOR = { x: 160, y: 178 };
  const LEAD = { x: 160, y: 62 };
  const SPEED = 46; // pixels per second
  const DUNCE_SPEED = 26;
  /** What the dunce says, at random, when awake (bubble kinds of sprites.js). */
  const DUNCE_SEATED_TALK = ['note', 'heart', 'star', 'smile', 'idea', 'coffee', 'music', 'flower', 'pizza', 'laugh'];
  const DUNCE_WALKING_TALK = ['note', 'star', 'heart', 'smile', 'music', 'sun', 'flower', 'laugh'];
  /** Its reaction when a Goldfish takes its chair, or when it is clicked while seated. */
  const DUNCE_DISPLACED = ['sweat', 'surprise', 'note', 'smile', 'music'];
  const DUNCE_POKED = ['surprise', 'laugh', 'sweat', 'heart', 'star'];
  /** A random item of `list`, other than `last` when possible (no same bubble twice in a row). */
  const pick = (list, last) => {
    const choices = list.length > 1 ? list.filter((k) => k !== last) : list;
    return choices[Math.floor(Math.random() * choices.length)];
  };
  const AISLE = 160;
  /** Where the dunce stands to help: this far right of its chair, between two desks. */
  const HELP_SIDE = 18;
  /**
   * The Elephant's stroll, in the same ground coordinates as the Goldfish (feet 10 px below):
   * its seat behind the lead desk, the gap right of the desk where it gets up, and the places it
   * may stop at besides the desks of the Goldfish at work.
   */
  const ELEPHANT_SEAT = { x: LEAD.x - 3, y: LEAD.y - 9 };
  const ELEPHANT_SIDE = { x: LEAD.x + 26, y: LEAD.y - 9 };
  const ELEPHANT_SPEED = 28;
  const ELEPHANT_HURRY = 60;
  /** Seconds the Elephant stays seated, with Goldfish at work, before it gets up. */
  const STROLL_AFTER = 4000;
  const ELEPHANT_TALK = ['idea', 'note', 'smile', 'coffee', 'star'];
  /**
   * What the Elephant does in its turn, from its live activity (the panel's `activity` items):
   * the bubble shown for each. A posture lasts at least DOING_MIN (ten reads in a row are not ten
   * flickers); with no activity for DOING_STALE, the usual « thinking » comes back.
   */
  const DOING_BUBBLE = { read: 'read', write: 'write', command: 'terminal', web: 'globe', think: 'thinking' };
  const DOING_MIN = 3500;
  const DOING_STALE = 20000;
  /** Sheets the Elephant piles on its desk as it writes, at most. */
  const SHEETS_MAX = 4;
  /**
   * The coffee, at random moments: once the Elephant has worked a random while (COFFEE.bring) on
   * one stretch of its turn, and no cup is on its desk, the dunce brings it one. The Elephant
   * drinks it a random while later (COFFEE.drink), seated at its desk, in SIP_MS: the cup is gone,
   * and the next one comes after another random while of work. [min, max] in ms; shorter in the
   * demo (`demo`, set by the panel), whose turns are short.
   */
  const COFFEE = { bring: [30000, 120000], drink: [20000, 90000] };
  const DEMO_COFFEE = { bring: [4000, 12000], drink: [5000, 15000] };
  const SIP_MS = 2200;
  const between = ([min, max]) => min + Math.random() * (max - min);

  /** The posture of an activity item (Claude Code, Copilot CLI or Codex CLI names), or null. */
  function doingOf(item) {
    if (item?.kind === 'thought') return 'think';
    if (item?.kind !== 'tool') return null;
    const tool = String(item.tool || '').toLowerCase();
    if (/todo|task|agent/.test(tool)) return 'think';
    if (/web|fetch|browse|http/.test(tool)) return 'web';
    if (/bash|shell|powershell|command|exec|terminal|^run/.test(tool)) return 'command';
    if (/write|edit|patch|create|replace|insert/.test(tool)) return 'write';
    if (/read|view|grep|glob|search|find|^ls$|list|open|cat/.test(tool)) return 'read';
    return null;
  }
  const CORNER = { x: 26, y: 150 };
  /** Where the dunce stands to hand the Elephant its coffee: right of the lead desk. */
  const COFFEE_SPOT = { x: 160 + 24, y: 70 };
  const ORDER = ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'style', 'implementation_readiness', 'codebase_details'];
  const COLUMNS = [48, 112, 208, 272];
  const ROWS = [{ desk: 104, lane: 80 }, { desk: 150, lane: 126 }];
  const STAGE_LIGHT = {
    brainstorm: '#b35fe0', 5: '#4f8fe8', 6: '#2fb5a3', 7: '#e0524f', 8: '#4f8fe8', 9: '#5bb34a',
  };
  /**
   * The party at the end of a finished action: the Goldfish that worked in it (seven at most, the
   * seven lenses of a brainstorm when none did) and the dunce gather in front of the Elephant's desk, jump for joy under
   * confetti, then the Goldfish leave and the office dozes off.
   */
  const PARTY_MS = 9000;
  const PARTY_SLEEP = 3500;
  const PARTY_LANE = 80;
  const PARTY_GAP = 22;
  const PARTY_TALK = ['heart', 'star', 'laugh', 'music', 'smile', 'flower'];
  const PARTY_MAX = 7;
  const PARTY_GUESTS = ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'implementation_readiness', 'codebase_details'];
  const CONFETTI = ['#e0524f', '#f5b83d', '#5bb34a', '#4f8fe8', '#b35fe0', '#2fb5a3', '#ffffff'];
  const CONFETTI_MAX = 260;
  const STATIONS = ORDER.map((key, i) => {
    const row = ROWS[Math.floor(i / 4)];
    return { key, x: COLUMNS[i % 4], desk: row.desk, seat: row.desk - 8, lane: row.lane };
  });

  class Scene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.reset();
      this.dunce = this.makeDunce();
      // No action yet: the Elephant and the dunce sleep until one starts.
      this.asleep = true;
      // The text an action asks for is being typed (a brainstorm's idea): the Elephant is up,
      // a light bulb over its head, even while the office sleeps.
      this.pondering = false;
      this.sleepAt = 0;
      this.night = 1; // 0 = day, 1 = night: follows asleep over about two seconds
      this.dark = 1; // the room itself: as the night, but lit while the dunce woken by a click walks
      this.fit();
      window.addEventListener('resize', () => this.fit());
      this.offset = 0; // added by advance(): the scene clock may run ahead of the page clock
      const loop = (t) => { this.update(t + this.offset); this.draw(t + this.offset); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }

    reset() {
      this.fish = new Map();
      this.extra = [];
      this.lead = { mode: 'idle', bubble: null, until: 0 };
      this.seatElephant();
      this.last = 0;
      this.light = { stage: null, color: null, waiting: false, done: false };
      this.mail = new Map(); // lens key -> { read }: reports waiting on the desks
      this.leadMail = null; // { read }: deliverables the Elephant wrote
      this.doing = null; // { what, text, since, last, next? }: what the Elephant does in its turn
      this.workingSince = null; // when the Elephant's current stretch of work began (its turn, an answer)
      this.cup = null; // { drinkAt, sip? }: the coffee the dunce brought, on the Elephant's desk
      this.coffeeFrom = 0; // the last cup was drunk then: the wait for the next one counts from there
      this.coffeeWait = null; // how long the Elephant works before the next cup (drawn when needed)
      this.sheets = 0; // sheets on its desk, one more each time it writes (SHEETS_MAX)
      this.atWork = new Set(); // ids of the Goldfish started and not ended yet (from the events)
      this.seen = new Set(); // lenses that worked in this action (guests of its party)
      this.party = null;
      this.confetti = [];
    }

    /** Ambient light of the office: one color per EGM stage, amber pulse while the person is asked. */
    lightFor(stage) {
      return STAGE_LIGHT[stage] || null;
    }

    fit() {
      // Same size as when the office filled the row: scale on the page width (less the stage's
      // padding and border), not on the stage, which now shrinks to the canvas beside the question.
      const page = typeof document !== 'undefined' && document.querySelector('main');
      const width = page ? page.getBoundingClientRect().width - 18 : this.canvas.parentElement.getBoundingClientRect().width;
      // A whole scale keeps the pixels square. The top part is then 10% taller (GROW): the office
      // itself when the question is below it, or when it is beside it with room to spare (ROOMY);
      // otherwise the office keeps its size and the question beside it gets the extra height.
      const whole = Math.max(1, Math.floor(Math.min(width / W, (window.innerHeight * 0.55) / H)));
      const beside = W * whole + QUESTION_W <= width;
      const grow = !beside || width - W * whole * GROW - QUESTION_W >= ROOMY;
      const scale = grow ? Math.min(whole * GROW, width / W) : whole;
      const height = Math.round(H * scale);
      this.canvas.width = W;
      this.canvas.height = H;
      this.canvas.style.width = `${Math.round(W * scale)}px`;
      this.canvas.style.height = `${height}px`;
      if (page) {
        const root = document.documentElement.style;
        root.setProperty('--stage-h', `${height + 18}px`);
        // The question beside the office is no taller than the top part (it scrolls inside).
        root.setProperty('--question-h', `${Math.round(grow ? height + 18 : (height + 18) * GROW)}px`);
      }
    }

    /**
     * The dunce. It sits on a free chair, moves to another one from time to time, gives its chair
     * up as soon as a Goldfish heads there, and shows an emoticon now and then. It also reacts to
     * clicks (pokeDunce). While the person asks it for help (setHelper), it stands by its chair.
     */
    makeDunce() {
      const st = STATIONS[3];
      return {
        st, x: st.x, y: st.seat, state: 'sit', path: [], dir: 'down', until: 9000, bubble: null, bubbleUntil: 0, nextBubble: 4000, target: null,
        falls: [], awakeUntil: 0, sleeping: false, resume: 'walk',
      };
    }

    /** True when logical canvas point (x, y) is on the dunce (seated, walking or on the floor). */
    dunceAtPoint(x, y) {
      const d = this.dunce;
      if (d.state === 'fall') return Math.abs(x - d.x) <= 14 && y >= d.y + 2 && y <= d.y + 12;
      return Math.abs(x - d.x) <= 7 && y >= d.y - 19 && y <= d.y + 11;
    }

    /**
     * A click on the dunce. Seated, it gets up and walks to a free chair (perhaps the same one);
     * walking, it trips and falls. Three falls within 15 s and it grumbles before walking on.
     * Asleep (no action running), it wakes up and reacts the same way, the room lit (`lit`) until it
     * sits down and dozes off again; the Elephant sleeps on. Returns false
     * while it is on the floor or grumbling (clicks are ignored then).
     */
    pokeDunce(t = this.now()) {
      const d = this.dunce;
      if (d.state === 'fall' || d.state === 'grumble' || d.state === 'helping') return false;
      d.awakeUntil = t + 25_000;
      d.sleeping = false;
      d.lit = this.asleep;
      if (d.state === 'sit') {
        Object.assign(d, { bubble: pick(DUNCE_POKED, d.lastTalk), bubbleUntil: t + 1500, nextBubble: t + 6000 });
        d.lastTalk = d.bubble;
        this.dunceLeave(true);
        return true;
      }
      d.falls = d.falls.filter((at) => t - at < 15_000);
      d.falls.push(t);
      Object.assign(d, { resume: d.state, state: 'fall', until: t + 1400, bubble: 'dizzy', bubbleUntil: t + 1400 });
      return true;
    }

    /**
     * The person asks the dunce for help during a question of the Elephant. `state`: 'open' (a « ? »
     * while the help is shown), 'thinking' (an answer is on its way), 'answered' (an idea, then
     * the « ? » again), 'error' (a drop of sweat, then the « ? ») or null (help closed: it sits
     * down again, or walks to a free chair). Standing, it neither wanders nor falls.
     */
    setHelper(state, t = this.now()) {
      const d = this.dunce;
      if (!state) {
        if (d.state !== 'helping') return;
        d.help = null;
        d.bubble = null;
        d.nextBubble = t + 6000;
        if (d.st && !this.claimed(d.st)) Object.assign(d, { state: 'sit', x: d.st.x, y: d.st.seat, dir: 'down', until: t + 12000 });
        else this.dunceLeave(true);
        return;
      }
      if (d.state !== 'helping') {
        // Up from its chair (beside it, between the desks), or stopped where it walks.
        const seated = d.state === 'sit' && d.st;
        Object.assign(d, {
          state: 'helping', path: [], target: null, dir: 'down', falls: [], sleeping: false, coffee: false,
          x: seated ? d.st.x + HELP_SIDE : d.x, y: seated ? d.st.seat + 2 : d.y,
        });
        if (!seated) d.st = null;
      }
      d.help = state;
      const brief = { answered: 'idea', error: 'sweat' }[state];
      d.bubble = brief ?? (state === 'thinking' ? 'thinking' : 'question');
      d.bubbleUntil = brief ? t + 1600 : Infinity;
    }

    /** The help shown: 'open', 'thinking'…, or null. */
    helper() {
      return this.dunce.state === 'helping' ? this.dunce.help : null;
    }

    /**
     * The dunce gets up and heads for a free chair (any one but its own, unless `anyChair`), or
     * for the corner when none is free.
     */
    dunceLeave(anyChair = false) {
      const d = this.dunce;
      const lane = d.st ? d.st.lane : ROWS[1].lane;
      const free = STATIONS.filter((st) => (anyChair || st !== d.st) && !this.claimed(st));
      if (free.length === 0) {
        d.target = null;
        d.path = [{ x: d.x, y: lane }, { x: CORNER.x, y: lane }, { x: CORNER.x, y: CORNER.y }];
      } else {
        d.target = free[Math.floor(Math.random() * free.length)];
        d.path = this.routeTo({ x: d.x, y: d.y }, lane, d.target);
      }
      d.state = 'walk';
      d.st = null;
      d.fromLane = lane;
    }

    claimed(st) {
      for (const f of this.fish.values()) {
        if (f.state !== 'gone' && !f.party && f.st.x === st.x && f.st.desk === st.desk) return true;
      }
      return false;
    }

    routeTo(from, laneOfFrom, target) {
      const path = [{ x: from.x, y: laneOfFrom }];
      if (laneOfFrom !== target.lane) path.push({ x: AISLE, y: laneOfFrom }, { x: AISLE, y: target.lane });
      path.push({ x: target.x, y: target.lane }, { x: target.x, y: target.seat });
      return path;
    }

    /** Nothing running: the Elephant and the dunce sleep (the dunce once seated). */
    sleep() {
      this.asleep = true;
      this.sleepAt = 0;
      Object.assign(this.lead, { mode: 'sleep', bubble: null, until: 0 });
      this.seatElephant();
    }

    /** The Elephant back on its chair at once (new action, night). */
    seatElephant() {
      this.el = { state: 'seated', x: ELEPHANT_SEAT.x, y: ELEPHANT_SEAT.y, path: [], dir: 'down', until: 0, since: 0, bubble: null, bubbleUntil: 0, at: null };
    }

    /** True while the Elephant has nothing to do but wait for Goldfish at work. */
    elephantFree() {
      if (this.asleep || this.lead.mode !== 'idle' || this.light.waiting) return false;
      for (const f of this.fish.values()) if (f.state === 'working' || f.state === 'walk-in') return true;
      return false;
    }

    /** Path from the Elephant's position (always on a straight segment of its routes) to `to`. */
    elephantRoute(to) {
      const e = this.el;
      const top = ROWS[0].lane;
      const path = [];
      // Beside or behind the lead desk: first down to the first lane.
      if (e.y < top) path.push({ x: ELEPHANT_SIDE.x, y: e.y }, { x: ELEPHANT_SIDE.x, y: top });
      const lane = e.y < top ? top : (e.x === AISLE && !ROWS.some((r) => r.lane === e.y) ? null : e.y);
      if (lane === null) {
        // On the aisle between lanes: on to the target's lane.
        path.push({ x: AISLE, y: to.y });
      } else if (lane !== to.y) {
        path.push({ x: AISLE, y: lane }, { x: AISLE, y: to.y });
      }
      path.push(to);
      return path;
    }

    /** Where the Elephant goes next: behind a Goldfish at work (looking over its shoulder), or by a plant. */
    elephantTarget() {
      const e = this.el;
      const spots = [...this.fish.values()].filter((f) => f.state === 'working')
        .map((f) => ({ x: f.st.x + 12, y: f.st.lane, look: true }));
      spots.push({ x: 26, y: ROWS[0].lane }, { x: W - 26, y: ROWS[0].lane });
      const others = spots.filter((p) => !e.at || p.x !== e.at.x || p.y !== e.at.y);
      return others[Math.floor(Math.random() * others.length)];
    }

    updateElephant(t, dt) {
      const e = this.el;
      if (e.bubble && t > e.bubbleUntil) e.bubble = null;
      const free = this.elephantFree();
      if (e.state === 'seated') {
        if (!free) { e.since = 0; return; }
        e.since ||= t;
        if (t - e.since < STROLL_AFTER) return;
        const to = this.elephantTarget();
        Object.assign(e, { state: 'walk', path: [ELEPHANT_SIDE, ...this.elephantRoute(to)], at: to, since: 0, returning: false });
        return;
      }
      if (!free && !e.returning) {
        // Something to do (a turn, a question, the end): straight back to the desk.
        // Still by the desk (getting up): no detour through the lane.
        const back = e.y >= ROWS[0].lane ? [...this.elephantRoute({ x: ELEPHANT_SIDE.x, y: ROWS[0].lane }), ELEPHANT_SIDE]
          : e.y === ELEPHANT_SEAT.y ? [] : [ELEPHANT_SIDE];
        Object.assign(e, { state: 'walk', path: [...back, ELEPHANT_SEAT], returning: true, bubble: null });
      }
      if (e.state === 'pause') {
        if (t < e.until) return;
        const to = this.elephantTarget();
        Object.assign(e, { state: 'walk', path: this.elephantRoute(to), at: to });
      }
      const next = e.path[0];
      if (!next) {
        if (e.returning) Object.assign(e, { state: 'seated', dir: 'down', returning: false, at: null, since: 0 });
        else {
          Object.assign(e, { state: 'pause', dir: e.at?.look ? 'down' : e.dir, until: t + 3000 + Math.random() * 2500 });
          if (Math.random() < 0.5) Object.assign(e, { bubble: pick(ELEPHANT_TALK, e.lastTalk), bubbleUntil: t + 2200 });
          e.lastTalk = e.bubble ?? e.lastTalk;
        }
        return;
      }
      const dx = next.x - e.x;
      const dy = next.y - e.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = (e.returning ? ELEPHANT_HURRY : ELEPHANT_SPEED) * dt;
      if (dist <= stepLen) { e.x = next.x; e.y = next.y; e.path.shift(); } else { e.x += (dx / dist) * stepLen; e.y += (dy / dist) * stepLen; }
      if (dist > 0) e.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    }

    wake() {
      this.asleep = false;
      this.sleepAt = 0;
      if (this.lead.mode === 'sleep') Object.assign(this.lead, { mode: 'idle', bubble: null, until: 0 });
      this.dunce.bubble = null;
      this.dunce.until = 0;
    }

    /**
     * The Elephant has worked long on this stretch: the dunce, seated or standing in its corner,
     * gets up and brings it a coffee (a walk to the right of its desk, see updateDunce 'serve').
     */
    maybeCoffee(t) {
      const d = this.dunce;
      const times = this.demo ? DEMO_COFFEE : COFFEE;
      this.coffeeWait ??= between(times.bring);
      if (this.asleep || this.lead.mode !== 'typing' || this.workingSince === null) return;
      if (t - Math.max(this.workingSince, this.coffeeFrom) < this.coffeeWait) return;
      if (d.coffee || this.cup) return;
      if (d.sleeping || d.party || !['sit', 'stand', 'walk'].includes(d.state)) return;
      // From where it is, always on its routes: a lane, the aisle, or between a chair (or the
      // corner) and the nearest lane.
      const top = ROWS[0].lane;
      const lanes = ROWS.map((r) => r.lane);
      const path = [];
      if (d.state === 'walk' && Math.abs(d.x - AISLE) < 0.5 && !lanes.includes(Math.round(d.y))) {
        path.push({ x: AISLE, y: top });
      } else {
        const lane = d.state === 'sit' && d.st ? d.st.lane
          : lanes.reduce((best, l) => (Math.abs(l - d.y) < Math.abs(best - d.y) ? l : best));
        path.push({ x: d.x, y: lane });
        if (lane !== top) path.push({ x: AISLE, y: lane }, { x: AISLE, y: top });
      }
      path.push({ x: COFFEE_SPOT.x, y: top }, COFFEE_SPOT);
      Object.assign(d, { state: 'walk', path, target: null, st: null, coffee: true, bubble: 'coffee', bubbleUntil: Infinity, nextBubble: Infinity });
    }

    /** Time to drink: the Elephant, awake at its desk, lifts the cup, then it is gone. */
    drinkCoffee(t) {
      const cup = this.cup;
      if (!cup) return;
      if (cup.sip) {
        if (t < cup.sip) return;
        this.cup = null;
        this.coffeeFrom = t;
        this.coffeeWait = null;
        return;
      }
      if (t >= cup.drinkAt && !this.asleep && this.el.state === 'seated') cup.sip = t + SIP_MS;
    }

    /** True while the Elephant drinks its coffee. */
    sipping() {
      return !!this.cup?.sip;
    }

    updateDunce(t, dt) {
      const d = this.dunce;
      if (d.state === 'serve') {
        // At the Elephant's desk: the cup put down, then back to a free chair.
        if (t > d.until) {
          this.cup = { drinkAt: t + between((this.demo ? DEMO_COFFEE : COFFEE).drink) };
          Object.assign(d, { coffee: false, bubble: null, nextBubble: t + 5000, st: { lane: ROWS[0].lane } });
          this.dunceLeave(true);
        }
        return;
      }
      if (d.state === 'helping') {
        // Standing by for the person: back to its « ? » after an idea or a drop of sweat.
        if (t > d.bubbleUntil) Object.assign(d, { bubble: d.help === 'thinking' ? 'thinking' : 'question', bubbleUntil: Infinity });
        return;
      }
      if (d.lit && (!this.asleep || d.state === 'sit' || d.state === 'helping')) {
        // Seated again (or an action started): lights out, and it dozes off.
        d.lit = false;
        if (this.asleep) d.awakeUntil = t + 1500;
      }
      // A click wakes it, even when the office sleeps.
      d.sleeping = this.asleep && d.state === 'sit' && t >= d.awakeUntil;
      if (d.sleeping) {
        // Fast asleep on its chair: no wandering, a slow "zzz" coming and going.
        d.bubble = Math.floor(t / 1500) % 3 === 2 ? null : 'zzz';
        d.until = t + 4000;
        return;
      }
      if (d.state === 'fall') {
        if (t <= d.until) return;
        if (d.falls.length >= 3) {
          // One fall too many: it grumbles, then walks on.
          d.falls = [];
          Object.assign(d, { state: 'grumble', dir: 'down', until: t + 2400, bubble: 'grumble', bubbleUntil: t + 2400 });
        } else {
          Object.assign(d, { state: d.resume, bubble: null });
        }
        return;
      }
      if (d.state === 'grumble') {
        if (t > d.until) Object.assign(d, { state: d.resume, bubble: null, nextBubble: t + 5000 });
        return;
      }
      if (d.bubble && t > d.bubbleUntil) d.bubble = null;
      if (t > d.nextBubble) {
        // Awake, it chats (no "zzz": that one is only for its sleep).
        const kinds = d.state === 'party' ? PARTY_TALK : d.state === 'sit' ? DUNCE_SEATED_TALK : DUNCE_WALKING_TALK;
        d.bubble = pick(kinds, d.lastTalk);
        d.lastTalk = d.bubble;
        d.bubbleUntil = t + 2600;
        d.nextBubble = t + (d.state === 'party' ? 1800 + Math.random() * 1500 : 7000 + Math.random() * 9000);
      }
      const leave = () => this.dunceLeave();
      if (d.state === 'sit' && this.claimed(d.st)) {
        Object.assign(d, { bubble: pick(DUNCE_DISPLACED, d.lastTalk), bubbleUntil: t + 1500 });
        d.lastTalk = d.bubble;
        leave();
      } else if (d.state === 'sit' && t > d.until) {
        // Moves only when another chair is free; otherwise naps a little longer.
        if (STATIONS.some((st) => st !== d.st && !this.claimed(st))) leave();
        else d.until = t + 8000;
      } else if (d.state === 'stand' && t > d.until) {
        const free = STATIONS.filter((st) => !this.claimed(st));
        if (free.length) {
          d.target = free[Math.floor(Math.random() * free.length)];
          d.path = [{ x: CORNER.x, y: ROWS[1].lane }, ...this.routeTo({ x: CORNER.x }, ROWS[1].lane, d.target).slice(1)];
          d.state = 'walk';
        } else {
          d.until = t + 3000;
        }
      }
      if (d.state === 'party' && !this.party) this.dunceHome(t);
      if (d.state !== 'walk') return;
      const next = d.path[0];
      if (!next) {
        if (d.party) {
          Object.assign(d, { state: 'party', dir: 'down', nextBubble: t + 800 });
          return;
        }
        if (d.coffee) {
          Object.assign(d, { state: 'serve', dir: 'left', until: t + 2200, bubble: 'coffee', bubbleUntil: t + 2200 });
          return;
        }
        if (d.target && !this.claimed(d.target)) {
          Object.assign(d, { state: 'sit', st: d.target, dir: 'down', until: t + 12000 + Math.random() * 14000 });
        } else if (d.target) {
          // Someone took the chair on the way: pick another one from here.
          d.st = d.target;
          leave();
        } else {
          Object.assign(d, { state: 'stand', dir: 'down', until: t + 4000 });
        }
        return;
      }
      const dx = next.x - d.x;
      const dy = next.y - d.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = DUNCE_SPEED * dt;
      if (dist <= stepLen) { d.x = next.x; d.y = next.y; d.path.shift(); } else { d.x += (dx / dist) * stepLen; d.y += (dy / dist) * stepLen; }
      d.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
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
    now() {
      return performance.now() + this.offset;
    }

    /** Plays `ms` of animation at once (used to stage screenshots). */
    advance(ms) {
      const start = this.last || this.now();
      for (let t = 50; t <= ms; t += 50) this.update(start + t);
      this.offset += ms;
    }

    /**
     * `restoring`: the events of a panel reopened on an action already over: no party then, the
     * outcome shows a moment and the office dozes off.
     */
    /**
     * An item of the Elephant's live activity (who: 'lead'): in its turn, the posture it shows
     * (reading, writing, a command, the web, thinking). Items of a past turn are not given.
     */
    leadActivity(item, now = this.now()) {
      if (this.asleep || this.lead.mode !== 'typing') return;
      const what = doingOf(item);
      if (!what) return;
      if (what === 'write') this.sheets = Math.min(SHEETS_MAX, this.sheets + 1);
      const text = what === 'think' ? '' : String(item.text || '').split(/\r?\n/)[0].replace(/^\w+:\s*/, '').slice(0, 90);
      const d = this.doing;
      if (!d || now - d.since >= DOING_MIN) this.doing = { what, text, since: now, last: now };
      else Object.assign(d, { next: { what, text }, last: now });
    }

    /**
     * An item of a Goldfish's live activity (who: 'goldfish'): while it works at its desk, the
     * bubble it shows (reading, the web, thinking…), held DOING_MIN as the Elephant's posture.
     */
    fishActivity(item, now = this.now()) {
      const fish = this.fish.get(item?.id);
      const what = doingOf(item);
      if (!fish || !what || this.asleep) return;
      const text = what === 'think' ? '' : String(item.text || '').split(/\r?\n/)[0].replace(/^\w+:\s*/, '').slice(0, 90);
      const d = fish.doing;
      if (!d || now - d.since >= DOING_MIN) fish.doing = { what, text, since: now, last: now };
      else Object.assign(d, { next: { what, text }, last: now });
    }

    /** What the Goldfish at work at the desk of `key` is doing, { what, text }, or null (its tooltip). */
    fishDoing(key) {
      for (const f of this.fish.values()) {
        if (f.key === key && f.state === 'working' && f.doing) return { what: f.doing.what, text: f.doing.text };
      }
      return null;
    }

    /** Each Goldfish at work moves on to its latest activity, its bubble with it; « thinking » when stale. */
    updateFishDoing(t) {
      for (const f of this.fish.values()) {
        const d = f.doing;
        // Kept while it walks to its desk: its first lines often come before it sits down.
        if ((f.state !== 'working' && f.state !== 'walk-in') || (d && t - d.last > DOING_STALE)) f.doing = null;
        else if (d?.next && t - d.since >= DOING_MIN) f.doing = { ...d.next, since: t, last: d.last };
        if (f.state === 'working') f.bubble = f.doing ? DOING_BUBBLE[f.doing.what] : 'thinking';
      }
    }

    /** What the Elephant is doing in its turn, { what, text }, or null (for its tooltip). */
    leadDoing() {
      const d = this.lead.mode === 'typing' && !this.asleep ? this.doing : null;
      return d ? { what: d.what, text: d.text } : null;
    }

    /** The posture moves on to the latest activity once shown long enough; gone when stale. */
    updateDoing(t) {
      const d = this.doing;
      if (!d) return;
      if (this.lead.mode !== 'typing' || t - d.last > DOING_STALE) { this.doing = null; return; }
      if (d.next && t - d.since >= DOING_MIN) this.doing = { ...d.next, since: t, last: d.last };
    }

    handle(event, now = this.now(), { restoring = false } = {}) {
      const lead = this.lead;
      // A new turn, a question, an answer, the end: the posture of the previous moment is over.
      if (['lead.turn.start', 'lead.turn.end', 'gate', 'question', 'approval', 'answer', 'approval.done', 'lead.error', 'run.end'].includes(event.type)) {
        this.doing = null;
        // A stretch of work starts with a turn or an answer (see maybeCoffee).
        this.workingSince = ['lead.turn.start', 'answer', 'approval.done'].includes(event.type) ? now : null;
      }
      switch (event.type) {
        case 'run.start':
          this.wake();
          // A resumed run keeps the envelopes (and lights) the replayed history just put back.
          if (event.resumed) Object.assign(lead, { mode: 'idle', bubble: null, until: 0 });
          else this.reset();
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
        case 'approval': // a command to allow: the Elephant waits for the person too
          Object.assign(lead, { mode: 'waiting', bubble: 'question', until: 0 });
          this.light.waiting = true;
          break;
        case 'answer':
        case 'approval.done':
          Object.assign(lead, { mode: 'typing', bubble: 'thinking', until: 0 });
          this.light.waiting = false;
          break;
        case 'lead.error':
          Object.assign(lead, { mode: 'upset', bubble: 'bad', until: 0 });
          break;
        case 'stage':
          Object.assign(this.light, { stage: event.stage, color: this.lightFor(event.stage), done: false });
          break;
        case 'run.end':
          this.atWork.clear();
          Object.assign(this.light, { waiting: false, done: event.status === 'done' });
          if (event.status === 'done' && !restoring) {
            this.celebrate(now);
            break;
          }
          if (event.status === 'done') Object.assign(lead, { mode: 'happy', bubble: 'cup', until: 0 });
          else if (event.status === 'stopped') Object.assign(lead, { mode: 'idle', bubble: 'stop', until: 0 });
          else Object.assign(lead, { mode: 'upset', bubble: 'bad', until: 0 });
          for (const fish of this.fish.values()) if (fish.state !== 'gone' && fish.state !== 'leave') this.leave(fish, now + 400);
          // Stopped, finished or failed: the outcome shows a moment, then the office dozes off.
          this.sleepAt = now + 5000;
          break;
        case 'goldfish.start': {
          this.waveStart(event);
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
        case 'deliverable':
          this.addLeadMail();
          break;
        case 'goldfish.end': {
          this.waveEnd(event);
          if (event.status === 'completed') this.addMail(event.key);
          const fish = this.fish.get(event.id);
          if (!fish) break;
          const final = event.status === 'completed' || event.attempt >= 2 || event.attempt === 0;
          const apply = () => {
            fish.bubble = event.status === 'completed' ? 'ok' : 'bad';
            fish.state = 'resting';
            if (final) this.leave(fish, this.now() + 1800);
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

    /** The lane nearest to height `y` (where someone standing or seated joins the walkways). */
    nearestLane(y) {
      return ROWS.reduce((best, r) => (Math.abs(r.lane - y) < Math.abs(best - y) ? r.lane : best), ROWS[0].lane);
    }

    /** From (x, y) to a spot of the party lane, by the walkways and the aisle. */
    partyRoute(x, y, spot) {
      const lane = this.nearestLane(y);
      const path = [{ x, y: lane }];
      if (lane !== PARTY_LANE) path.push({ x: AISLE, y: lane }, { x: AISLE, y: PARTY_LANE });
      path.push(spot);
      return path;
    }

    /** A finished action: everybody comes to the party (see PARTY_MS). */
    celebrate(now) {
      // The latest ones when more than seven lenses worked (seen keeps them in order of last start).
      const keys = (this.seen.size ? [...this.seen].slice(-PARTY_MAX) : PARTY_GUESTS).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
      const d = this.dunce;
      const dunceComes = !['fall', 'grumble', 'helping'].includes(d.state);
      const count = keys.length + (dunceComes ? 1 : 0);
      const spots = Array.from({ length: count }, (_, i) => ({
        x: Math.round(Math.min(W - 20, Math.max(20, AISLE + (i - (count - 1) / 2) * PARTY_GAP))), y: PARTY_LANE,
      }));
      this.party = { from: now, until: now + PARTY_MS, spawned: 0 };
      Object.assign(this.lead, { mode: 'happy', bubble: 'cup', until: now + 2400 });
      this.lead.nextTalk = now + 3200;
      // Who is still in the office comes from where they are; the others come in by the door.
      const present = new Map();
      for (const fish of this.fish.values()) {
        if (fish.state === 'gone') continue;
        if (keys.includes(fish.key) && !present.has(fish.key)) present.set(fish.key, fish);
        else if (fish.state !== 'leave') this.leave(fish, now + 400);
      }
      // The dunce in the middle, right in front of the Elephant (it walks slowly: the aisle is near).
      const middle = Math.floor((count - 1) / 2);
      const fishSpots = dunceComes ? spots.filter((_, i) => i !== middle) : spots;
      keys.forEach((key, i) => {
        const spot = fishSpots[i];
        let fish = present.get(key);
        if (fish) {
          const seated = fish.state === 'working' || fish.state === 'resting';
          const from = seated ? { x: fish.st.x, y: fish.st.seat } : { x: fish.x, y: fish.y };
          if (seated) Object.assign(fish, { x: from.x, y: from.y });
          Object.assign(fish, { path: this.partyRoute(from.x, from.y, spot), alpha: Math.max(fish.alpha, 0.2) });
        } else {
          fish = { id: `party-${key}`, key, st: this.station(key), x: DOOR.x, y: DOOR.y, alpha: 0, path: [{ x: DOOR.x, y: PARTY_LANE }, spot] };
          this.fish.set(fish.id, fish);
        }
        Object.assign(fish, {
          state: 'party-in', party: true, spot, bubble: null, bubbleUntil: 0, leaveAt: 0, pending: null,
          nextTalk: now + 2000 + Math.random() * 3000, phase: Math.random() * 1000,
        });
      });
      if (dunceComes) {
        const spot = spots[middle];
        Object.assign(d, { state: 'walk', path: this.partyRoute(d.x, d.y, spot), target: null, st: null, party: true, awakeUntil: 0, sleeping: false, bubble: null, coffee: false });
      }
      // The office dozes off once the Goldfish are gone.
      this.sleepAt = now + PARTY_MS + PARTY_SLEEP;
    }

    /** The party is over: the Goldfish leave by the door, the dunce goes back to a chair. */
    endParty(t) {
      this.party = null;
      for (const fish of this.fish.values()) {
        if (!fish.party || fish.state === 'gone' || fish.state === 'leave') continue;
        Object.assign(fish, { state: 'leave', bubble: null, path: [{ x: DOOR.x, y: PARTY_LANE }, { x: DOOR.x, y: DOOR.y }] });
      }
      Object.assign(this.lead, { bubble: null, until: 0 });
      this.dunceHome(t);
    }

    /** The dunce leaves the party for a free chair (where it will fall asleep). */
    dunceHome(t) {
      const d = this.dunce;
      if (!d.party) return;
      d.party = false;
      if (d.state === 'fall' || d.state === 'grumble') { d.resume = 'walk'; return; }
      if (d.state !== 'party' && d.state !== 'walk') return;
      // From the party lane, as if it came from a chair of the first row.
      d.st = { lane: PARTY_LANE };
      d.bubble = null;
      d.nextBubble = t + 4000;
      this.dunceLeave(true);
    }

    /** Confetti falling from the ceiling while the party is on (scene time, not frames). */
    updateConfetti(t, dt) {
      const p = this.party;
      if (p && t > p.from + 1200 && t < p.until - 1500) {
        const due = Math.floor(((t - p.from - 1200) / 1000) * 45);
        while (p.spawned < due && this.confetti.length < CONFETTI_MAX) {
          p.spawned += 1;
          this.confetti.push({
            x: Math.random() * W, y: -2 - Math.random() * 10, vx: (Math.random() - 0.5) * 14, vy: 22 + Math.random() * 26,
            color: CONFETTI[Math.floor(Math.random() * CONFETTI.length)], spin: Math.random() * 600,
          });
        }
        if (p.spawned < due) p.spawned = due;
      }
      for (const c of this.confetti) { c.x += c.vx * dt; c.y += c.vy * dt; }
      this.confetti = this.confetti.filter((c) => c.y < H + 2);
    }

    update(t) {
      const dt = Math.max(0, Math.min(0.1, this.last ? (t - this.last) / 1000 : 0));
      this.last = t;
      if (this.sleepAt && t > this.sleepAt) this.sleep();
      this.updateDoing(t);
      this.updateFishDoing(t);
      // Dusk or dawn over two seconds of scene time (not frames: a hidden panel draws few).
      const dusk = this.asleep ? 1 : 0;
      if (this.fade?.to !== dusk) this.fade = { to: dusk, from: this.night, at: t };
      this.night = this.fade.from + (dusk - this.fade.from) * Math.min(1, Math.max(0, t - this.fade.at) / 2000);
      // The room: lights on at once for the dunce, out again slowly.
      if (this.asleep && this.dunce.lit) this.dark = Math.max(0, this.dark - dt / 0.4);
      else if (this.dark < this.night) this.dark = Math.min(this.night, this.dark + dt / 1.5);
      else this.dark = this.night;
      if (this.lead.until && t > this.lead.until) Object.assign(this.lead, { bubble: null, until: 0 });
      if (this.party && t >= this.party.until) this.endParty(t);
      if (this.party && !this.lead.bubble && t > this.lead.nextTalk) {
        // The Elephant cheers from its desk.
        Object.assign(this.lead, { bubble: pick(PARTY_TALK, this.lead.lastTalk), until: t + 1600 });
        this.lead.lastTalk = this.lead.bubble;
        this.lead.nextTalk = t + 2400 + Math.random() * 1200;
      }
      this.updateConfetti(t, dt);
      this.maybeCoffee(t);
      this.drinkCoffee(t);
      this.updateDunce(t, dt);
      this.updateElephant(t, dt);
      for (const fish of this.fish.values()) {
        if (fish.state === 'party') {
          if (fish.bubble && t > fish.bubbleUntil) fish.bubble = null;
          if (t > fish.nextTalk) {
            Object.assign(fish, { bubble: pick(PARTY_TALK, fish.bubble), bubbleUntil: t + 1500, nextTalk: t + 2600 + Math.random() * 3200 });
          }
          continue;
        }
        if (fish.leaveAt && t >= fish.leaveAt && fish.state !== 'leave' && fish.state !== 'gone') {
          fish.state = 'leave';
          fish.bubble = null;
          fish.path = [{ x: fish.st.x, y: fish.st.lane }, { x: DOOR.x, y: fish.st.lane }, { x: DOOR.x, y: DOOR.y }];
        }
        if (fish.state === 'walk-in' || fish.state === 'leave' || fish.state === 'party-in') {
          fish.alpha = fish.state === 'leave' ? fish.alpha : Math.min(1, fish.alpha + dt * 3);
          const target = fish.path[0];
          if (!target) {
            if (fish.state === 'party-in') {
              Object.assign(fish, { state: 'party', dir: 'down' });
            } else if (fish.state === 'walk-in') {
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
      // Decor of the room theme (egmOffice.theme); characters are the same in every theme.
      const D = S.decor();
      D.floor(ctx, W, H, WALL);
      D.wall(ctx, W, WALL, this.night);
      D.aquarium(ctx, 140, 10, t);
      const light = this.ambient(t);
      for (const x of [60, 120, 200, 262]) D.lamp(ctx, x, light, t);
      D.rug(ctx, 136, 52, 48, 26);
      D.plant(ctx, 4, WALL + 2); D.plant(ctx, W - 16, WALL + 2); D.plant(ctx, 4, H - 22); D.plant(ctx, W - 16, H - 22);
      D.door(ctx, DOOR.x - 12, H - 10);
      // Elephant behind the lead desk, or up and about (drawn behind what is lower on the floor).
      const el = this.el;
      const mode = this.pondering ? 'happy' : this.asleep ? 'sleep' : this.lead.mode;
      let elephantDrawn = el.state === 'seated';
      const drawWalker = () => {
        if (elephantDrawn) return;
        elephantDrawn = true;
        S.elephant(ctx, el.x, el.y - 4, mode, t, { dir: el.dir, moving: el.state === 'walk' });
      };
      D.chair(ctx, LEAD.x, LEAD.y + 2);
      if (el.state === 'seated') S.elephant(ctx, LEAD.x - 3, LEAD.y - 13, mode, t);
      else if (el.y < LEAD.y) drawWalker();
      D.desk(ctx, LEAD.x, LEAD.y, S.P.gold, this.lead.mode === 'typing' && el.state === 'seated', t);
      // The sheets it wrote in this action, piled on the left of its desk.
      for (let i = 0; i < this.sheets; i += 1) {
        ctx.fillStyle = S.P.outline;
        ctx.fillRect(LEAD.x - 14 + (i % 2), LEAD.y - 1 - i * 2, 8, 1);
        ctx.fillStyle = S.P.paper;
        ctx.fillRect(LEAD.x - 14 + (i % 2), LEAD.y - 2 - i * 2, 8, 1);
      }
      if (this.leadMail) S.envelope(ctx, LEAD.x - 13, LEAD.y + 1, this.leadMail.read, t);
      // On the desk, or lifted to the Elephant's trunk while it drinks.
      if (this.cup && !this.cup.sip) S.coffeeCup(ctx, LEAD.x + 8, LEAD.y + 4, t);
      else if (this.cup) S.coffeeCup(ctx, LEAD.x - 7, LEAD.y - 15, t);
      // Reading at its desk: a sheet held up, its lines going by.
      if (el.state === 'seated' && !this.asleep && this.leadDoing()?.what === 'read') S.heldSheet(ctx, LEAD.x - 3, LEAD.y - 6, t);
      const seated = [...this.fish.values()].filter((f) => f.state === 'working' || f.state === 'resting');
      const stations = [...STATIONS, ...this.extra.filter((e) => !STATIONS.includes(e))].sort((a, b) => a.seat - b.seat);
      for (const st of stations) {
        if (st.seat > el.y) drawWalker();
        const who = seated.find((f) => f.st === st);
        D.chair(ctx, st.x, st.desk);
        if (who) S.goldfish(ctx, st.x, st.seat, this.color(who.key), 'down', false, true, t, 1);
        else if (this.dunce.state === 'sit' && this.dunce.st === st) S.dunce(ctx, st.x, st.seat, 'down', false, true, t, this.dunce.sleeping);
        D.desk(ctx, st.x, st.desk, this.color(st.key), !!who && who.state === 'working', t);
        const mail = this.mail.get(st.key);
        if (mail) S.envelope(ctx, st.x - 13, st.desk + 1, mail.read, t);
      }
      drawWalker();
      const walkers = [...this.fish.values()].filter((f) => ['walk-in', 'leave', 'party-in', 'party'].includes(f.state)).sort((a, b) => a.y - b.y);
      for (const f of walkers) {
        // At the party: little jumps for joy, each one at its own pace.
        const jump = f.state === 'party' ? Math.round(Math.abs(Math.sin((t + f.phase) / 170)) * 3) : 0;
        S.goldfish(ctx, f.x, f.y - jump, this.color(f.key), f.state === 'party' ? 'down' : f.dir || 'up', f.state !== 'party', false, t, f.alpha);
      }
      const d = this.dunce;
      if (d.state === 'fall') S.dunceFallen(ctx, d.x, d.y, d.dir, t);
      else if (d.state === 'grumble') S.dunce(ctx, d.x + (Math.floor(t / 90) % 2 ? 1 : -1), d.y, 'down', false, false, t);
      else if (d.state === 'party') S.dunce(ctx, d.x, d.y - Math.round(Math.abs(Math.sin(t / 210)) * 2), 'down', false, false, t);
      else if (d.state !== 'sit') S.dunce(ctx, d.x, d.y, d.dir, d.state === 'walk', false, t);
      for (const c of this.confetti) {
        // A paper turning over: wide, then narrow.
        const flat = Math.floor((t + c.spin) / 160) % 2 === 0;
        ctx.fillStyle = c.color;
        ctx.fillRect(Math.round(c.x), Math.round(c.y), flat ? 2 : 1, flat ? 1 : 2);
      }
      // Night: the room darkens (bubbles drawn after it stay readable).
      if (this.dark > 0) {
        ctx.save();
        ctx.globalAlpha = 0.5 * this.dark;
        ctx.fillStyle = D.night;
        ctx.fillRect(0, WALL, W, H - WALL);
        ctx.globalAlpha = 0.35 * this.dark;
        ctx.fillRect(0, 0, W, WALL);
        ctx.restore();
      }
      if (d.bubble) S.bubble(ctx, d.x, d.y - (d.state === 'fall' ? 2 : 18), d.bubble, t);
      const leadBubble = this.leadBubble(t);
      if (leadBubble && el.state === 'seated') S.bubble(ctx, LEAD.x - 3, LEAD.y - 22, leadBubble, t);
      else if (leadBubble) S.bubble(ctx, el.x, el.y - 13, leadBubble, t);
      for (const f of seated) if (f.bubble) S.bubble(ctx, f.x, f.y - 12, f.bubble, t);
      for (const f of walkers) if (f.state === 'party' && f.bubble) S.bubble(ctx, f.x, f.y - 15, f.bubble, t);
      this.drawAmbient(ctx, t);
    }

    /** The bubble over the Elephant, or null. */
    leadBubble(t) {
      if (this.pondering) return 'idea';
      if (this.asleep) return Math.floor(t / 1800) % 3 === 2 ? null : 'zzz';
      const doing = this.leadDoing();
      return this.sipping() ? 'coffee' : (doing && DOING_BUBBLE[doing.what]) || this.lead.bubble || this.el.bubble;
    }

    /** Current light color and strength (0..1), or null for the plain office. */
    ambient(t) {
      const l = this.light;
      if (this.night > 0.5) return null; // lights out while the office sleeps
      if (l.waiting) return { color: '#f5b83d', strength: 0.55 + 0.45 * Math.sin(t / 260) };
      if (l.done) return { color: '#ffe8a3', strength: 0.6 };
      return l.color ? { color: l.color, strength: 1 } : null;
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

    /**
     * A Goldfish starts. When it opens a new wave (no Goldfish at work, not a retry), the earlier
     * wave's envelopes leave the desks: only the latest reports wait there (the earlier ones stay
     * in the Goldfish list). Also called for the history of a resumed run, where nobody is at work.
     */
    waveStart(event) {
      // Counted from the events, not from the animation: a replayed history (reopened panel)
      // runs no animation between its events.
      if (!(event.attempt > 1) && this.atWork.size === 0) this.mail.clear();
      this.atWork.add(event.id);
      if (event.key) { this.seen.delete(event.key); this.seen.add(event.key); }
    }

    /** A Goldfish ended (reviewed, or not run): it no longer keeps its wave open. */
    waveEnd(event) {
      this.atWork.delete(event.id);
    }

    /** A finished report is left on the lens's desk as an envelope (closed until read). */
    addMail(key) {
      this.mail.set(key, { read: false });
    }

    markRead(key) {
      const mail = this.mail.get(key);
      if (mail) mail.read = true;
    }

    /** A document the Elephant wrote (synthesis, report, brief): an envelope on the lead desk. */
    addLeadMail() {
      this.leadMail = { read: false };
    }

    markLeadRead() {
      if (this.leadMail) this.leadMail.read = true;
    }

    /** True when logical canvas point (x, y) is on the Elephant or its desk. */
    leadAtPoint(x, y) {
      const e = this.el;
      if (e.state !== 'seated' && Math.abs(x - e.x) <= 10 && y >= e.y - 15 && y <= e.y + 10) return true;
      return Math.abs(x - LEAD.x) <= 18 && y >= LEAD.y - 26 && y <= LEAD.y + 14;
    }

    /** The lens whose desk (or seated Goldfish) is at logical canvas point (x, y), if any. */
    stationAtPoint(x, y) {
      const st = [...STATIONS, ...this.extra].find((s) => Math.abs(x - s.x) <= 15 && y >= s.seat - 20 && y <= s.desk + 14);
      return st ? st.key : null;
    }

    /** Where a station sits on the canvas (logical pixels), for overlays drawn by the panel. */
    stationAt(key) {
      const st = STATIONS.find((s) => s.key === key) || this.extra.find((s) => s.key === key);
      return st ? { x: st.x, y: st.seat - 22 } : null;
    }
  }

  window.EGMScene = Scene;
  window.EGMStations = STATIONS;
  /** What another drawing of the room needs (vector.js): its size, the wall's height, the lead desk. */
  window.EGMSceneLayout = { W, H, WALL, LEAD };
}());
