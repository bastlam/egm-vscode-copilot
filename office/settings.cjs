'use strict';
// EGM Office: the few settings offered on the welcome screen (panel.js, #settings): interface and
// working languages, theme, drawing, text size, system notifications. The panel's messages are checked here before anything is saved.

const FONT_SIZE = { min: 9, max: 24, default: 13 };

/** The text size in pixels, rounded and kept within the setting's bounds. */
function fontSize(value) {
  const size = Number(value);
  if (!Number.isFinite(size)) return FONT_SIZE.default;
  return Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Math.round(size)));
}

/**
 * What to save, in order, for a choice made in the panel: [[key, value], ...], or undefined when the
 * key is not one of the welcome's or the value not one of the choices. `enums`: the values
 * package.json allows, per key; `themes`: the installed themes of other extensions (themes.cjs).
 */
function settingUpdates(key, value, { enums, themes = [] }) {
  if (key === 'fontSize') {
    return typeof value === 'number' && Number.isFinite(value) ? [['fontSize', fontSize(value)]] : undefined;
  }
  if (key === 'uiLanguage' || key === 'language' || key === 'renderer') return enums[key].includes(value) ? [[key, value]] : undefined;
  if (key === 'notifications.system') return typeof value === 'boolean' ? [[key, value]] : undefined;
  if (key !== 'theme') return undefined;
  // Another extension's theme: its name first, so that the room is drawn once, the right one.
  if (themes.some((theme) => theme.id === value)) return [['extensionTheme', value], ['theme', 'extension']];
  return value !== 'extension' && enums.theme.includes(value) ? [['theme', value]] : undefined;
}

module.exports = { FONT_SIZE, fontSize, settingUpdates };
