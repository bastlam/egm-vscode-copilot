# Company themes: room themes in a separate extension

A **company theme** (a brand's colours, logo, premises) is a room theme that does not belong in
EGM Office itself: it ships in **its own VS Code extension**, which EGM Office finds when both
are installed. EGM Office stays generic and names no brand; the company publishes its theme
privately, at its own pace. This guide is written for an AI agent (or a person) asked to
**create a company theme**; read [README.md](README.md) first: the theme file is written the
same way as the themes of this folder.

## What the user sees

- Installing a theme extension **changes nothing** by itself: its themes are offered, never
  imposed. A theme extension must not set EGM Office's settings (no `configurationDefaults`).
- **EGM Office: Change the office theme** (palette) lists the extensions' themes after EGM
  Office's own rooms, under « Themes from extensions », each with the extension it comes from.
- Picking one sets `egmOffice.theme` to `extension` (« Theme from an extension » in the
  settings) and `egmOffice.extensionTheme` to `<extension id>/<theme name>`.
- **Random** draws among every loaded theme: EGM Office's rooms and the extensions' themes.
- Several theme extensions can be installed together: each theme is filed under its own
  extension's id, so two extensions may both name a theme `office`.
- When the extension of the chosen theme is removed, the office picks a room at random and
  says so once.
- An extension installed, removed or updated while the office is open reloads it (unless an
  action runs or a question waits: the new themes then load the next time it opens).

## Layout of a theme extension

```
acme-egm-office-theme/
  package.json        the extension's manifest, with the « egmOffice » declaration
  themes/acme.js      one theme file per theme (same rules as this folder's themes)
  README.md           how to install it and choose the theme
  test/theme.test.mjs checks run against EGM Office's sprites.js and kit.js (see Testing)
  tools/build_vsix.py builds the VSIX (or use `npx @vscode/vsce package`)
```

### package.json

```json
{
  "name": "acme-egm-office-theme",
  "displayName": "EGM Office theme: ACME",
  "description": "ACME's premises as an EGM Office room theme.",
  "version": "1.0.0",
  "publisher": "acme",
  "engines": { "vscode": "^1.100.0" },
  "categories": ["Other"],
  "extensionKind": ["workspace"],
  "egmOffice": {
    "themesApi": 1,
    "themes": [
      { "id": "acme", "file": "themes/acme.js", "label": { "en": "ACME", "fr": "ACME", "es": "ACME", "de": "ACME" } }
    ]
  }
}
```

- `egmOffice.themesApi`: the version of the contract below. EGM Office ignores a declaration
  of another version (it logs why), rather than drawing a broken room.
- `egmOffice.themes[]`:
  - `id`: the theme's name: lower case letters, digits and dashes (`^[a-z0-9][a-z0-9-]{0,39}$`).
    It must be the name the file passes to `S.addTheme`.
  - `file`: the theme's script, relative to the extension's folder and inside it.
  - `label`: its name in the palette, per interface language (`en`, `fr`, `es`, `de`), or one
    string. Missing language: English, then the id.
- No `main`, no `activationEvents`: the extension runs no code; EGM Office reads its manifest.
- `extensionKind: ["workspace"]`, as EGM Office: both must run on the same side (local, WSL,
  SSH) for EGM Office to see the theme and the panel to load its file.
- No `extensionDependencies` on EGM Office: installed from a VSIX, VS Code would try to fetch
  it from the Marketplace. Say in the README that EGM Office is needed.

### The theme file

Exactly as in [README.md](README.md): an IIFE that draws with `rect`, uses the kit, then calls
`S.addTheme('<id>', {...})` with the `id` declared in `package.json`. EGM Office loads it after
its own themes, with `window.EGMThemeSource` set to the extension's id, so `S.addTheme` files
it under `<extension id>/<id>`. Do not read or set `window.EGMThemeSource` yourself.

Branding usually means a logo and a lettering: draw them in pixels with `rect` (a small bitmap
font in the file, as an array of strings per glyph, works well at this scale). Keep the
README's rules: the same layout and footprints, the lens colour visible on the Goldfish, no
`Math.random`, `globalAlpha` restored, a report of its own on the desks.

## A vector version (optional)

The setting `egmOffice.renderer` on `vector` draws the room with smooth shapes. A theme of an
extension may bring a vector version of its room, in a second file declared beside the first:

```json
{ "id": "acme", "file": "themes/acme.js", "vector": "vector/acme.js", "label": { "en": "Acme" } }
```

The pixel file stays required: it is the drawing in pixel art, and what shows when the vector file is
missing, fails to load or fails to draw. The vector file calls `window.EGMVectorSprites.addTheme`
with the same name as its pixel theme; EGM Office files it under `<extension id>/<name>` too. How
to write it: [README.md](README.md#the-vector-version-of-a-theme-optional-for-the-themes-of-this-folder)
(the keys of `V.addTheme`, the costumes, the rules). Within `themesApi: 1`, what such a file may
rely on is what that section names: `V.addTheme` and its keys (the costumes of `wear`, Willy's
`draw` and `drawFallen` included), the shared colours `V.C`, the shape helpers (`V.at`, `V.oval`,
`V.box`, `V.shape`, `V.line`, `V.down`, `V.soft`, `V.shadow`), the pieces it offers (`V.tank`,
`V.plant`, `V.lampGlow`, `V.woodDesk`, `V.keyboard`, `V.monitor`, `V.chair`, `V.envelope`,
`V.report`, `V.cap`, `V.coffeeCup`, `V.legs`, `V.blinks`) and the classic room (`V.THEMES.classic`).
The rest of `window.EGMVectorSprites` is internal.

## The contract (`themesApi: 1`)

What a theme of another extension may rely on, and what EGM Office keeps stable within a
version:

- `window.EGMSprites` (`S`): `rect`, `mix`, `P` (the palette), `swimmer`, `characters`
  (`elephant`, `goldfish`, `dunce`, `dunceFallen`), `addTheme(name, theme)`.
- `window.EGMThemeKit`: `hash`, `headY`, `stepOf`, `mirrored`, `bobOf`, `sparkle`, `INK`.
- The theme object's keys and the arguments of each function: `floor`, `wall`, `aquarium`,
  `plant`, `door`, `chair`, `desk`, `rug`, `lamp`, `night`, `palette`, `characters`, `envelope`
  (see « The room: fixed layout and footprints » in [README.md](README.md)).
- The canvas (320 × 184, wall 40 px high), the places and footprints of the decor and of the
  characters, as the classic office draws them.

A change of EGM Office that would break such a theme raises `THEMES_API` in
[`../../themes.cjs`](../../themes.cjs) and is said in the CHANGELOG; the theme extensions then
update their `themesApi` once their theme is checked against the new version.

## Testing

Load EGM Office's `sprites.js` and `themes/kit.js`, then the theme file, in a sandbox, as the
panel does, and run the checks of [`../../engine/themes.test.ts`](../../engine/themes.test.ts)
on it: every piece drawn, more than 10 colours, `globalAlpha` restored, the costumes adding
colours and keeping the lens colour `#4f8fe8`. Point the test at an EGM Office checkout with an
environment variable (`EGM_OFFICE_MEDIA=…/office/media`); in CI, check out
`bastlam/egm-vscode-copilot` next to the theme.

```js
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const media = process.env.EGM_OFFICE_MEDIA;
const window = {};
for (const file of [join(media, 'sprites.js'), join(media, 'themes', 'kit.js')]) runInNewContext(readFileSync(file, 'utf8'), { window });
window.EGMThemeSource = 'acme.acme-egm-office-theme';
runInNewContext(readFileSync('themes/acme.js', 'utf8'), { window });
const S = window.EGMSprites;
S.setTheme('acme.acme-egm-office-theme/acme'); // then draw every piece with a recording context
```

To see it before packaging, open EGM Office's preview page
([`../../dev/preview.html`](../../dev/preview.html), served from the `office` folder) after
adding a `<script>` tag for the theme file at the end of its theme scripts, then pick it with
`?theme=acme`; leave that change out of EGM Office's commits. Or install the VSIX and look at
the office itself.

## Packaging and installing

- **VSIX**: `npx @vscode/vsce package` in the extension's folder, or a small script that writes
  the zip VS Code expects (`[Content_Types].xml`, `extension.vsixmanifest`, the files under
  `extension/`), as EGM Office's own `build_vsix` does.
- **Install**: `code --install-extension acme-egm-office-theme-1.0.0.vsix`, then **EGM Office:
  Change the office theme** and pick the theme.
- **Publish**: privately (a release of a private repository, a shared folder, a private
  marketplace). EGM Office's update check does not cover theme extensions.

## When the theme does not show

- **Not in the palette**: the extension is disabled or on the other side (local / remote), or
  its declaration was ignored. EGM Office logs why in the **Log (Extension Host)** output:
  `EGM Office: theme of <extension> ignored: …` (another `themesApi`, an invalid id, a file not
  found inside the extension).
- **In the palette but drawn as the classic office**: the file did not call `S.addTheme` with the
  declared `id`, or failed (see the panel's console: **Developer: Open Webview Developer Tools**).
