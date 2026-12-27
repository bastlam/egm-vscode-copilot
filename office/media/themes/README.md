# EGM Office room themes

This folder holds the room themes of EGM Office (setting `egmOffice.theme`) other than the
classic office, which is drawn by [`../sprites.js`](../sprites.js). One file per theme, plus a
shared kit. This guide is written for an AI agent (or a person) asked to **create a new theme**
or change one.

| File | Contents |
| --- | --- |
| [`kit.js`](kit.js) | Helpers shared by the themes, exposed as `window.EGMThemeKit`. |
| `<name>.js` | One theme: its palette, decor, costumes, report on the desks, then one `S.addTheme('<name>', {...})`. |
| [`vector/`](vector/) | The vector versions of these themes, one file each (optional). |

A theme for one company (its brand, its premises) does not go here: it ships in its own
extension, which EGM Office finds when both are installed. See
[COMPANY-THEMES.md](COMPANY-THEMES.md).

A theme may also have a vector version, in its own file: see [below](#the-vector-version-of-a-theme-optional-for-the-themes-of-this-folder).

Every other `.js` file of this folder is a theme and a good model to copy from: for instance
[`modern.js`](modern.js) or [`dim.js`](dim.js). EGM Office keeps only these sober offices; the
themed rooms live in the [theme pack](https://github.com/bastlam/egm-office-theme_pack), whose files are models too: for instance
[`forest.js`](https://github.com/bastlam/egm-office-theme_pack/blob/main/themes/forest.js) (costumes over the classic characters) or
[`construction.js`](https://github.com/bastlam/egm-office-theme_pack/blob/main/themes/construction.js) (an Elephant redrawn over its body,
trunk included).

## How a theme is loaded

1. `sprites.js` defines the classic office, `window.EGMSprites` (`S`) and its theme registry:
   `S.THEMES`, `S.addTheme(name, theme)`, `S.setTheme(name)`, `S.decor()`.
2. `kit.js`, then every other `.js` file of this folder **in alphabetical order**, are loaded
   by the extension (`themeFiles()` in [`../../extension.cjs`](../../extension.cjs) reads the
   folder: a new file is picked up with no list to update there).
3. `scene.js` draws the room with `S.decor()` (the current theme's functions) and the
   characters through `S.elephant`, `S.goldfish`, `S.dunce`, `S.dunceFallen` and `S.envelope`,
   which use the theme's costumes and report when it has them.

`S.addTheme(name, theme)` starts from the classic office (`{ ...THEMES.classic, ...theme }`):
anything a theme leaves out is drawn the classic way. Everything runs in a VS Code webview
(browser JavaScript, no modules, no imports): a theme file is a plain script wrapped in an IIFE.

## Skeleton of a theme file

```js
// EGM Office room theme « castle » (Castle): decor, costumes and report, drawn in code.
// Loaded after sprites.js and themes/kit.js; see themes/README.md to write a new theme.
(function () {
  'use strict';
  const S = window.EGMSprites;
  const { rect, mix, P } = S;          // rect(ctx, x, y, w, h, colour); mix(a, b, k): blend two #rrggbb
  const C = S.characters;              // the classic characters, to draw over them
  const { hash, headY, stepOf, mirrored, bobOf, sparkle, INK } = window.EGMThemeKit;

  // ---------------------------------------------------------------------------------------------
  // Castle: one or two sentences on the idea of the room.
  const K = { stone: '#8a8f9c', /* … the theme's palette … */ };

  function castleFloor(ctx, w, h, top) { /* … */ }
  function castleWall(ctx, w, height, night = 0) { /* … */ }
  // … aquarium, plant, door, chair, desk, rug, lamp …

  // Costumes (same footprints as the classic characters).
  function knightElephant(ctx, x, y, mode, t, walk = null) { /* … */ }
  // … goldfish, dunce, dunceFallen …

  // The report waiting on a desk (same footprint as the envelope).
  function scroll(ctx, x, y, read, t) { /* … */ }

  S.addTheme('castle', {
    floor: castleFloor, wall: castleWall, aquarium: castleMoat, plant: castlePlant, door: castleDoor,
    chair: castleChair, desk: castleDesk, rug: castleRug, lamp: castleLamp, night: '#0d0a1e',
    characters: { elephant: knightElephant, goldfish: squire, dunce: jester, dunceFallen: jesterFallen },
    envelope: scroll,
  });
}());
```

The file name, the name given to `S.addTheme` and the setting value are the same word
(lowercase, no spaces).

## The room: fixed layout and footprints

The scene is a 320 × 184 canvas, 1 unit = 1 screen pixel before scaling, drawn only with
`rect()` (filled rectangles: pixel art). **A theme changes the look, never the layout**: the
characters walk the same lanes and sit at the same desks whatever the theme, so every piece
must fit the footprint of its classic version.

| Piece | Called as | Where / footprint |
| --- | --- | --- |
| `floor(ctx, w, h, top)` | `(ctx, 320, 184, 40)` | Whole floor, from `top` (40, under the wall) to the bottom. A path or aisle in the middle (x ≈ 150–170) leads to the door. |
| `wall(ctx, w, height, night)` | `(ctx, 320, 40, night)` | Back wall, y 0–40. `night` goes from 0 (day) to 1 (night): darken the sky/windows, show stars, etc. The aquarium is drawn over x 140–180: sky or mountains may run behind it, but put no object there. No `t`: the wall (and the floor) cannot animate. |
| `aquarium(ctx, x, y, t)` | `(ctx, 140, 10, t)` | The Goldfish's home on the wall, about 40 × 22 from (x, y). Animate with `t` (ms); draw the fish with `S.swimmer(ctx, fx, fy, t)`, as every theme does (the classic aquarium puts it at `x + 14, y + 8`). It may reach a little above `y` (steam, a waterfall from the top). |
| `lamp(ctx, x, light, t)` | x = 60, 120, 200, 262 | Hangs from the wall's bottom edge (y ≈ 30–40). `light` is `{ color, strength }` while the stage colours the room, else `null` (lights off, at night); `t` may animate it (a flicker, blinking bulbs). Restore `ctx.globalAlpha = 1` after a glow. |
| `rug(ctx, x, y, w, h)` | `(ctx, 136, 52, 48, 26)` | In front of the Elephant's desk. |
| `plant(ctx, x, y)` | the four corners | About 12 × 20 from (x, y). |
| `door(ctx, x, y)` | `(ctx, 148, 174)` | Bottom centre, about 24 × 10. |
| `chair(ctx, x, y)` | each desk's `(x, desk)` | Chair back, drawn **before** the seated character. |
| `desk(ctx, x, y, accent, lit, t)` | desks at x = 48, 112, 208, 272 and y = 104, 150; the Elephant's at (160, 62) | Drawn **after** the seated character (it hides its legs). `accent`: the Goldfish's lens colour (keep it visible); `lit`: someone works at it (screen on, candle lit…). |
| `envelope(ctx, x, y, read, t)` | top-left of the report on a desk | About 9 × 6, a little above at most. Until `read`, it bobs (`bobOf`) and sparkles (`sparkle`); once read, it shows opened and greyed. |
| `night` | a `#rrggbb` string | Colour of the night over the room when the office sleeps: `scene.js` covers the floor with it at 50 % opacity and the wall at 35 % (times the night, 0 to 1), so a light floor turns mid-grey and the characters must still contrast with it. |
| `palette` | `{ key: '#rrggbb' }`, optional | Overrides colours of `S.P` (the classic palette) for this theme, for the classic pieces it keeps. |

`S.P` is the classic palette, also handy in costumes: `P.outline`, `P.paper`, `P.eye`,
`P.elephant`, `P.elephantShade`, `P.tusk`, `P.pants`, `P.shoe`… (see the top of `../sprites.js`).

### Characters (`characters`)

Each costume replaces a classic character, with **the same arguments and footprint**. The
simplest costume calls the classic drawing (`C.elephant(...)`, `C.goldfish(...)`) and adds a hat,
a cloak or a helmet over it; a costume may also redraw the whole character (the robot, the
parrot, the hermit crab).

Read the classic drawing in `../sprites.js` before dressing a character: it shows where the
head, body, arms, trunk and legs are, and the offsets each `mode`, `dir` and step add.

- A vest or a cloak drawn over the Elephant's body hides its trunk, tusks and seated arms:
  draw them again over it, with the same `typing` bob and facing offset (see `foremanElephant`
  in the theme pack's [`construction.js`](https://github.com/bastlam/egm-office-theme_pack/blob/main/themes/construction.js)).
- Willy's paper cone cap is the slot for a themed hat. In `dunceFallen` the classic cap rolls
  beside him and rocks by one pixel: cover it, or redraw the whole fallen character.

| Character | Signature | Notes |
| --- | --- | --- |
| `elephant` | `(ctx, x, y, mode, t, walk = null)` | `mode`: `idle`, `typing`, `waiting`, `happy`, `upset`, `sleep` (`headY()` for the breathing head). Seated by default; `walk = { dir, moving }` draws it standing, facing `dir`. |
| `goldfish` | `(ctx, x, y, shirt, dir, walking, seated, t, alpha)` | `shirt` is the lens colour: **keep it clearly visible** (tunic, tabard, chest panel…), it tells the Goldfish apart. `alpha` fades them in and out. |
| `dunce` | `(ctx, x, y, dir, walking, seated, t, asleep = false)` | Willy. His version in the theme is up to you (squirrel, robot, parrot…). |
| `dunceFallen` | `(ctx, x, y, dir, t)` | Willy flat on the floor after a fall, head towards `dir` (`mirrored()` helps). |

`dir` is `down`, `up`, `left` or `right`; `stepOf(walking, t, period)` gives the step (0/1)
for the legs.

## The kit (`window.EGMThemeKit`)

| Helper | Use |
| --- | --- |
| `hash(x, y)` | Stable pseudo-random number from a position: tufts of grass, stars, planks. **Never use `Math.random()`** in a drawing: the room is redrawn every frame and would flicker. |
| `headY(y, mode, t)` | The Elephant's head moves down one pixel on each slow breath when asleep. |
| `stepOf(walking, t, period)` | 0 or 1, alternating while walking. |
| `mirrored(ctx, x, y, flip)` | A `rect` drawing mirrored around `x` when `flip` (characters lying left or right). |
| `bobOf(read, t)` | Vertical bob of an unread report. |
| `sparkle(ctx, x, top, t)` | The sparkle of an unread report. |
| `INK` | Outline colour of the reports. |

Something used by one theme only stays in its file. Move a helper to `kit.js` only when a
second theme needs it, and add it to `window.EGMThemeKit`.

## The vector version of a theme (optional, for the themes of this folder)

With the setting `egmOffice.renderer` on `vector` (the default), the classic, modern and dim offices are drawn
with smooth shapes instead of pixels. **A theme works without a vector version**: it then keeps its
pixel art, whatever the setting. Write the pixel theme first: it is always needed (the
drawing when the setting is on `pixel`, and what shows if the vector drawing fails). Themes of other extensions (theme pack,
company themes) can bring one too, declared in their `package.json`: see
[COMPANY-THEMES.md](COMPANY-THEMES.md#a-vector-version-optional).

| File | Contents |
| --- | --- |
| [`../vector-sprites.js`](../vector-sprites.js) | `window.EGMVectorSprites` (`V`): the characters, the bubbles, the classic office, the shape helpers, `V.addTheme`. |
| `vector/<name>.js` | One vector room, named after its pixel theme. Models: [`vector/modern.js`](vector/modern.js), [`vector/dim.js`](vector/dim.js). |
| [`../vector.js`](../vector.js) | Shows the running scene with the vector room of the current theme. Not to be changed for a theme. |

`V.addTheme('<name>', {...})` takes the same name as the pixel theme. What it leaves out is drawn as
in the classic vector office, except `sun` and `wear`, which are then empty. Coordinates are those
of the pixel room (320 × 184, y 0–40 for the wall), but decimals are welcome: the canvas has the
real resolution of the screen.

| Key | Called as | Notes |
| --- | --- | --- |
| `floor`, `wall` | `(c, 320, 184, 40)`, `(c, 320, 40, night)` | Drawn once by day and once by night, then kept, and blended at dusk: `night` is `true` or `false`, and nothing can move. The floor includes the door (x ≈ 145–175, bottom edge): there is no `door` key. |
| `sun` | `(c)` | Optional: daylight on the floor, by day only. Kept like the floor. |
| `rug` | `(c, 136, 52, 48, 26)` | In front of the lead desk; it may reach 12 further on each side. Kept like the floor. |
| `aquarium` | `(c, 140, 10, t)` | Draw the frame, then `V.tank(c, x, y, t, {...})`: water, weeds, bubbles and the fish. |
| `lamps`, `lamp` | list of x, then `(c, x, light, t)` | The room chooses where its lamps hang. `V.lampGlow(c, x, y, light)` spreads the colour of the stage; `light` may be `null`. |
| `plant` | `(c, x, y, t)` | The four corners: x 4 and 302, y 42 and 162. |
| `chair`, `desk` | `(c, x, y)`, `(c, x, y, accent, lit, t)` | Same places as in pixels. Helpers: `V.woodDesk`, `V.keyboard`, `V.monitor`, `V.chair` with the room's colours. Leave the middle of the desk free, around `y`: the hands are drawn there. |
| `envelope` | `(c, x, y, read, t)` | The report: `V.envelope(…, colours)`, or `V.report(c, x, y, read, t, paint)` for another object (it bobs and sparkles for you). |
| `glow` | `'r,g,b'` | Light of the aquarium at night, **added** to the room: keep it dark on a light wall. |
| `wear` | `{ goldfish, elephant, dunce }` | The costumes, below. |

The colour of the night is the `night` of the pixel theme.

**Costumes** are worn by the same characters, so that every walk, pose and mood is shared: dress the
goldfish and the elephant, never redraw them. `(0, 0)` is the character's own place and a character
facing left is mirrored for you; `view` is `{ side, back, seated, walking, t }`, plus `mode` (typing,
sleep, happy, upset, waiting) for the elephant and `asleep`, `angry`, `carrying` for Willy.

- `goldfish`: `over(c, view)`, drawn last (scarf, headphones); `hat: true` hides the back fin under
  a hat. The shirt (lens colour) must stay visible.
- `elephant`: `body(c, view)`, on the body and under the head, trunk and tusks; `head(c, view)`, over
  the head (a crown, a hat), with (0, 0) at its top middle, front, back and profile: it nods with the
  head; `sleeve`, the colour of the arms, a little darker than the body so that they show.
- `dunce`: `body(c, view)` on the shirt; `cap(c, view)` in place of the paper cone, with (0, 0) at the
  middle of its brim (`V.cap(c)` draws the cone; `view.fallen` once it lies on the floor);
  `fallen(c, t)`, what lies around Willy after a fall.
- **Willy may be another character** (a mouse, a robot, a parrot): `draw(c, x, y, dir, walking, seated,
  t, pose)` and `drawFallen(c, x, y, dir, t)` are called instead of him, with the arguments of
  `V.dunce` and `V.dunceFallen`, in the room and in the status icon. They must lose no animation:
  the four directions (facing left is not mirrored for you), walking (`V.legs`), seated, `pose.asleep`,
  `pose.angry` (stamps its feet), `pose.carrying` (the coffee tray, `V.coffeeCup`), `pose.party`
  (`y` already jumps), blinking (`V.blinks`), and the fall. Give both, or neither.

Rules, besides those below:

- `Path2D` and gradients, no `filter` or `shadowBlur` (slow on a large canvas): `V.soft` and
  `V.shadow` draw glows and contact shadows. `V.shape` and `V.line` keep every path text they are
  given: use them with fixed coordinates, or a few places, never with a value that follows `t`
  (move with `V.at`, or draw with `c.beginPath()`).
- Same moves as the pixel art, with no special case for `prefers-reduced-motion`.
- Every pose must read at the real size: look at the characters from the four sides, seated,
  asleep, angry and fallen.

To add one: `vector/<name>.js`, named after its pixel theme (the extension reads the folder: no list
to update there), and its `<script>` line in [`../../dev/preview.html`](../../dev/preview.html), among
those of `themes/vector/`. [`../../engine/vector.test.ts`](../../engine/vector.test.ts) loads every
file of the folder; add the name to its lists of rooms (rooms drawn anew, every pose). Then the texts
that name the three offices (`settings.rendererNote` and the help in `../locales/ui/`,
`config.renderer` in `package.nls*.json`, both guides, the design document).
Check it in the preview with « Rendu » on « Vectoriel », or `?renderer=vector`.

## Rules

- **Original art, drawn in code.** No image files, no assets copied from games, films or
  other works, no recognisable characters or brands. A theme evokes a place (a forest, a ship)
  in its own way.
- **Same layout and footprints** as the classic office (see above). Never change `scene.js` for a
  theme.
- **Readable in light and dark VS Code themes**, by day and by night (`wall(..., night)`,
  `lamp(..., null)`): the characters and the reports must stand out from the floor and desks.
- **Restore the context**: put `ctx.globalAlpha` back to `1` after any transparency.
- Deterministic drawings (`hash`, `t`), cheap enough for every frame (no loops over thousands
  of pixels per frame).
- Comments and code in English, like the rest of the extension (the CHANGELOG is in French).
- **Line endings**: the working copy is CRLF (JSON and docs included; git stores LF),
  and `grep`/`sed` in Git Bash hide the `\r`, so a search for `"…",\n` silently matches nothing.
  Check a file with `python -c "s=open(f,'rb').read(); print(s.count(b'\r\n'), s.count(b'\n'))"`,
  edit with `\r\n` in mind, and convert a new theme file to CRLF (writing tools produce LF).

## Adding a theme: checklist

1. **`media/themes/<name>.js`**: palette, decor, costumes, report, `S.addTheme('<name>', {...})`.
2. **[`../../dev/preview.html`](../../dev/preview.html)**: a `<script src="../media/themes/<name>.js">`
   line among the others, in alphabetical order, and an `<option>` (French label) in the theme
   picker at the top, after the last room and before « Aléatoire ».
3. **[`../../package.json`](../../package.json)**, setting `egmOffice.theme`: the value in `enum`
   and `%config.theme.<name>%` in `enumItemLabels`, at the same position: after the last room,
   `random` and `none` stay last.
4. **`package.nls.json`, `package.nls.fr.json`**:
   `config.theme.<name>` (the name in the settings), and a clause for the theme in the
   `config.theme` sentence, after the last room (its « . » becomes « ; », « ; » in French).
5. **[`../locales/ui/`](../locales/ui/)**, in each language: `theme.<name>` (the theme picker), and
   in the help's `egmOffice.theme` line, the theme in **both** lists, rooms and reports, at the
   same position.
6. **Docs** (repository root):
   - [`GUIDE.md`](../../../GUIDE.md): the room list, the costumes and the reports of the themes
     paragraph, and the number of rooms in the paragraph on the « Changer le thème du bureau »
     command after it;
   - [`GUIDE.en.md`](../../../GUIDE.en.md): only the list of setting values and the number of
     rooms (it has no costumes or reports paragraph);
   - in each list, the « ou » / "or" moves before the new last item;
   - [`README.md`](../../../README.md) and [`README.en.md`](../../../README.en.md): the list and
     the number of rooms of the office theme;
   - [`docs/designs/egm-office.md`](../../../docs/designs/egm-office.md): the theme names;
   - [`CHANGELOG.md`](../../../CHANGELOG.md): a line in French under « Non publié » (never change
     the published entries below it, room counts included).

   Names of the room and of its report in the interface languages are yours to translate, in the style
   of the existing ones.
7. **Vector version** (optional): see [above](#the-vector-version-of-a-theme-optional-for-the-themes-of-this-folder).
8. **Check**:
   - `cd office && npm test`: [`../../engine/themes.test.ts`](../../engine/themes.test.ts) checks
     every file of this folder (the theme exists under its file name, is offered by the setting,
     draws every piece with more than 10 colours, dresses the characters, keeps the lens colour,
     draws a report whose set of colours is not exactly another theme's (one colour of its own is enough for the test, but make it look its own), restores the alpha, and the
     preview loads it);
   - in the preview (`dev/preview.html`, launch config `egm-office-preview`): play the review and
     the brainstorm demos in the new theme, by day and by night (when the action ends), and look at
     the Goldfish walking in, the party, Willy falling (click him three times) and the reports read
     and unread.

The classic office and its theme registry live in `../sprites.js`: change them only for
something every theme needs, and check every theme afterwards.
