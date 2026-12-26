// EGM Office: shows the running scene with the smooth shapes of vector-sprites.js
// (egmOffice.renderer « vector »). The simulation (scene.js) does not know about it: the 320 x 184
// canvas stays in place, transparent, and still gives the office its size, its clicks and the
// anchors of the notes. A second canvas over it, at the real resolution of the screen, shows the
// drawing. The three offices are drawn this way (V.THEMES): any other theme keeps its pixel art.
(function () {
  'use strict';
  const V = window.EGMVectorSprites;
  const S = window.EGMSprites;
  const { W, H, WALL, LEAD } = window.EGMSceneLayout;

  /**
   * Adds the vector drawing to `scene`, off until use(true). `base` is the scene's canvas, `icon`
   * the canvas of the status icon, which panel.js draws with the characters of EGMSprites.
   */
  function attach(scene, base, icon) {
    const canvas = document.createElement('canvas');
    canvas.id = 'scene-vector';
    canvas.hidden = true;
    canvas.setAttribute('aria-hidden', 'true');
    base.after(canvas);
    const ctx = canvas.getContext('2d');
    const pixel = { draw: scene.draw, goldfish: S.goldfish, elephant: S.elephant, dunce: S.dunce, bubble: S.bubble };
    let on = false;
    let shown = false; // the vector canvas is the one in view
    let rooms = null; // the still parts (floor, wall), drawn once per theme and size, by day and by night

    function layer(paint) {
      const c = document.createElement('canvas');
      c.width = canvas.width;
      c.height = canvas.height;
      const g = c.getContext('2d');
      g.scale(c.width / W, c.height / H);
      paint(g);
      return c;
    }
    const room = (D, night) => layer((g) => { D.floor(g, W, H, WALL); D.wall(g, W, WALL, night); if (!night) D.sun?.(g); D.rug(g, 136, 52, 48, 26); });

    /** Follows the size and place of the scene's canvas, in real pixels; false while it is hidden. */
    function fit(D) {
      const width = Math.round(base.clientWidth * window.devicePixelRatio);
      const height = Math.round(base.clientHeight * window.devicePixelRatio);
      if (!width || !height) return false;
      canvas.style.left = `${base.offsetLeft}px`;
      canvas.style.top = `${base.offsetTop}px`;
      if (canvas.width !== width || canvas.height !== height || rooms?.of !== D) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${base.clientWidth}px`;
        canvas.style.height = `${base.clientHeight}px`;
        rooms = { of: D, day: room(D, false), night: room(D, true) };
      }
      return true;
    }

    /** Draws the scene at `t`. Reads its state, never changes it. */
    function draw(t) {
      const D = V.decor();
      if (!fit(D)) return;
      const s = scene;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(rooms.day, 0, 0);
      if (s.night > 0) { ctx.globalAlpha = s.night; ctx.drawImage(rooms.night, 0, 0); ctx.globalAlpha = 1; }
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      D.aquarium(ctx, 140, 10, t);
      const light = s.ambient(t);
      for (const x of D.lamps) D.lamp(ctx, x, light, t);

      // Everything standing on the floor, from the back to the front (y of its feet).
      const things = [];
      const add = (y, paint) => things.push({ y, paint });
      for (const [x, y] of [[4, WALL + 2], [W - 18, WALL + 2], [4, H - 22], [W - 18, H - 22]]) add(y + 17, () => D.plant(ctx, x, y, t));
      const el = s.el;
      const mode = s.pondering ? 'happy' : s.asleep ? 'sleep' : s.lead.mode;
      const seatedLead = el.state === 'seated';
      add(LEAD.y - 15, () => D.chair(ctx, LEAD.x, LEAD.y + 1));
      add(LEAD.y + 10, () => {
        const typing = s.lead.mode === 'typing' && seatedLead;
        if (seatedLead) V.elephant(ctx, LEAD.x - 3, LEAD.y - 13, mode, t);
        D.desk(ctx, LEAD.x, LEAD.y, S.P.gold, typing, t);
        if (seatedLead) V.hands(ctx, LEAD.x - 1, LEAD.y + 0.6, V.C.elDark, t, typing);
        V.sheets(ctx, LEAD.x - 15, LEAD.y + 1, s.sheets);
        if (s.leadMail) D.envelope(ctx, LEAD.x - 15, LEAD.y - 1, s.leadMail.read, t);
        if (s.cup && !s.cup.sip) V.coffeeCup(ctx, LEAD.x + 5.4, LEAD.y + 0.6, t);
        else if (s.cup) V.coffeeCup(ctx, LEAD.x - 7, LEAD.y - 11, t);
        if (seatedLead && !s.asleep && s.leadDoing()?.what === 'read') V.heldSheet(ctx, LEAD.x - 3, LEAD.y - 6, t);
      });
      if (!seatedLead) add(el.y + 10, () => V.elephant(ctx, el.x, el.y - 4, mode, t, { dir: el.dir, moving: el.state === 'walk' }));
      const fish = [...s.fish.values()];
      const seated = fish.filter((f) => f.state === 'working' || f.state === 'resting');
      const d = s.dunce;
      for (const st of [...window.EGMStations, ...s.extra]) {
        // Its back reaches over the lane behind it: who walks by (feet at lane + 10) passes behind the
        // chair; who has left the lane, to sit down or getting up, is in front of it.
        add(st.lane + 10.1, () => D.chair(ctx, st.x, st.desk));
        add(st.desk + 10, () => {
          const who = seated.find((f) => f.st === st);
          const busy = who?.state === 'working';
          if (who) V.goldfish(ctx, st.x, st.seat, s.color(who.key), 'down', false, true, t, 1);
          else if (d.state === 'sit' && d.st === st) V.dunce(ctx, st.x, st.seat, 'down', false, true, t, { asleep: d.sleeping });
          D.desk(ctx, st.x, st.desk, s.color(st.key), busy, t);
          if (who) V.hands(ctx, st.x, st.desk + 0.6, V.C.fish, t + st.x * 50, busy);
          const mail = s.mail.get(st.key);
          if (mail) D.envelope(ctx, st.x - 15, st.desk - 1, mail.read, t);
        });
      }
      const walkers = fish.filter((f) => ['walk-in', 'leave', 'party-in', 'party'].includes(f.state));
      for (const f of walkers) {
        const party = f.state === 'party';
        const jump = party ? Math.abs(Math.sin((t + f.phase) / 170)) * 3.4 : 0;
        add(f.y + 10, () => V.goldfish(ctx, f.x, f.y - jump, s.color(f.key), party ? 'down' : f.dir || 'up', !party, false, t, f.alpha));
      }
      if (d.state !== 'sit') {
        add(d.y + 10, () => {
          if (d.state === 'fall') V.dunceFallen(ctx, d.x, d.y, d.dir, t);
          else if (d.state === 'grumble') V.dunce(ctx, d.x + Math.sin(t / 30), d.y, 'down', false, false, t, { angry: true });
          else if (d.state === 'party') V.dunce(ctx, d.x, d.y - Math.abs(Math.sin(t / 210)) * 2.4, 'down', false, false, t, { party: true });
          else V.dunce(ctx, d.x, d.y, d.dir, d.state === 'walk', false, t, { carrying: !!d.coffee });
        });
      }
      things.sort((one, other) => one.y - other.y);
      for (const thing of things) thing.paint();
      for (const piece of s.confetti) V.confetti(ctx, piece, t);

      if (s.dark > 0) {
        // Night: the room darkens, the aquarium still gives some light.
        ctx.fillStyle = S.decor().night;
        ctx.globalAlpha = 0.52 * s.dark;
        ctx.fillRect(0, WALL, W, H - WALL);
        ctx.globalAlpha = 0.3 * s.dark;
        ctx.fillRect(0, 0, W, WALL);
        ctx.globalAlpha = s.dark;
        ctx.globalCompositeOperation = 'lighter';
        V.soft(ctx, 160, 26, 70, 46, D.glow, 0.36);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      // Bubbles last: they stay readable at night.
      if (d.bubble) V.bubble(ctx, d.x, d.y - (d.state === 'fall' ? 2 : 20), d.bubble, t);
      const lead = s.leadBubble(t);
      if (lead) V.bubble(ctx, seatedLead ? LEAD.x - 3 : el.x, seatedLead ? LEAD.y - 23 : el.y - 14, lead, t);
      for (const f of seated) if (f.bubble) V.bubble(ctx, f.x, f.y - 14, f.bubble, t);
      for (const f of walkers) if (f.state === 'party' && f.bubble) V.bubble(ctx, f.x, f.y - 17, f.bubble, t);
      s.drawAmbient(ctx, t);
    }

    /** Which of the two canvases is in view. */
    function show(vector) {
      if (vector === shown) return;
      shown = vector;
      canvas.hidden = !vector;
      base.classList.toggle('covered', vector);
    }

    /** A drawing failed (a room of another extension, say): the panel must go on, in pixel art. */
    function giveUp(error) {
      console.error('EGM Office: the vector drawing failed, back to pixel art.', error);
      use(false);
    }

    /** scene.draw while the vector drawing is asked for. */
    function drawRoom(t) {
      show(!!V.decor());
      if (!shown) return pixel.draw.call(scene, t);
      try {
        draw(t);
      } catch (error) {
        giveUp(error);
        pixel.draw.call(scene, t);
      }
    }

    // The status icon is 36 x 30: the elephant and the bubble, wider than the pixel ones, are drawn a little smaller.
    const smaller = (name, dx, dy, k) => (c, x, y, ...rest) => { c.save(); c.translate(x + dx, y + dy); c.scale(k, k); V[name](c, 0, 0, ...rest); c.restore(); };
    const portrait = { goldfish: V.goldfish, dunce: V.dunce, elephant: smaller('elephant', 1.2, 1.4, 0.82), bubble: smaller('bubble', -1.2, 1.6, 0.86) };

    /** The status icon is vector: for a theme that has a vector room. */
    const drawsIcon = () => on && !!V.decor();

    /** Draws `name` in the status icon. */
    function drawIcon(name, c, ...rest) {
      try {
        portrait[name](c, ...rest);
      } catch (error) {
        giveUp(error); // Also clears the icon and what the failed drawing left in its context.
        pixel[name](c, ...rest);
      }
    }

    /** Vector drawing or pixel art, on the same running scene. */
    function use(vector) {
      if (vector === on) return;
      on = vector;
      if (on) scene.draw = drawRoom;
      else { delete scene.draw; show(false); rooms = null; }
      const vectorIcon = (c) => c.canvas === icon && drawsIcon();
      for (const name of Object.keys(portrait)) S[name] = on ? (c, ...rest) => (vectorIcon(c) ? drawIcon(name, c, ...rest) : pixel[name](c, ...rest)) : pixel[name];
      const k = on ? 4 * Math.ceil(window.devicePixelRatio) : 1;
      icon.width = 36 * k;
      icon.height = 30 * k;
      icon.getContext('2d').scale(k, k);
    }

    return { use, canvas, drawsIcon, isOn: () => on };
  }

  window.EGMVector = { attach };
}());
