'use strict';
// EGM Office: room themes shipped by other extensions (a company theme, say). An extension
// declares them in its package.json, under « egmOffice »; EGM Office finds them among the
// installed extensions and loads their files in the panel after its own themes. See
// media/themes/COMPANY-THEMES.md.
const path = require('node:path');
const fs = require('node:fs');

/**
 * Version of the contract between EGM Office and the themes of other extensions: S.addTheme, the
 * kit (EGMThemeKit), the characters' arguments and footprints, the decor's places. Raised when a
 * change would break such a theme; a declaration of another version is ignored.
 */
const THEMES_API = 1;

/**
 * The rooms EGM Office used to ship, now in its theme pack (a separate extension): a setting that
 * still names one draws the pack's room when the pack is installed.
 */
const THEME_PACK = 'bastlam.egm-office-theme-pack';
const MOVED_THEMES = ['forest', 'space', 'fantasy', 'ocean', 'pirate', 'construction', 'mountain', 'farwest'];

/** A theme's own name: lower case letters, digits and dashes. */
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/**
 * Themes declared by the extensions given (vscode.extensions.all: { id, extensionPath,
 * packageJSON }), each { id: '<extension id>/<name>', source, name, file, root, label, extension }.
 * `skipped` lists the declarations left out, with the reason, for the log.
 */
function discoverThemes(extensions, exists = fs.existsSync) {
  const themes = [];
  const skipped = [];
  for (const ext of extensions ?? []) {
    const declared = ext?.packageJSON?.egmOffice;
    if (!declared || typeof declared !== 'object') continue;
    if (declared.themesApi !== THEMES_API) {
      skipped.push({ extension: ext.id, reason: `themesApi ${JSON.stringify(declared.themesApi)} (EGM Office reads ${THEMES_API})` });
      continue;
    }
    for (const theme of Array.isArray(declared.themes) ? declared.themes : []) {
      const name = theme?.id;
      if (typeof name !== 'string' || !NAME.test(name) || typeof theme.file !== 'string') {
        skipped.push({ extension: ext.id, reason: `invalid theme ${JSON.stringify(name)}` });
        continue;
      }
      // The file must be a script inside the extension's own folder.
      const root = path.resolve(ext.extensionPath);
      const file = path.resolve(root, theme.file);
      if (!file.startsWith(root + path.sep) || path.extname(file) !== '.js' || !exists(file)) {
        skipped.push({ extension: ext.id, reason: `theme « ${name} »: file not found in the extension (${theme.file})` });
        continue;
      }
      const id = `${ext.id}/${name}`;
      if (themes.some((t) => t.id === id)) continue;
      themes.push({ id, source: ext.id, name, file, root, label: theme.label, extension: ext.packageJSON.displayName || ext.id });
    }
  }
  return { themes, skipped };
}

/** The theme's name in the interface language: its label for that language, else English, else its name. */
function themeLabel(theme, lang) {
  const label = theme.label;
  if (typeof label === 'string' && label) return label;
  if (label && typeof label === 'object') return label[lang] || label.en || theme.name;
  return theme.name;
}

/**
 * The theme the panel draws: egmOffice.theme, or with « extension » the installed theme
 * egmOffice.extensionTheme names. `missing` is that name when it is not installed: Random then.
 * A room moved to the theme pack is the pack's when it is installed; else Random, and `moved`
 * names it.
 */
function resolveTheme(theme, extensionTheme, themes) {
  if (MOVED_THEMES.includes(theme)) {
    const id = `${THEME_PACK}/${theme}`;
    return themes.some((t) => t.id === id) ? { theme: id } : { theme: 'random', moved: theme };
  }
  if (theme !== 'extension') return { theme };
  if (themes.some((t) => t.id === extensionTheme)) return { theme: extensionTheme };
  return { theme: 'random', missing: extensionTheme || undefined };
}

module.exports = { THEMES_API, THEME_PACK, MOVED_THEMES, discoverThemes, themeLabel, resolveTheme };
