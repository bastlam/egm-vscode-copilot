// EGM Office interface texts: the engine only. The texts are in locales/ui/<language>.json, the
// languages in locales/_meta.json (see locales/README.md). Shared by the extension (require) and
// the panel (window.EGMI18n, from the window.EGMLocales the page brings). The language is set by
// egmOffice.uiLanguage.
(function (root) {
  'use strict';

  /** { meta, ui: { <language>: texts } }: read from the files, or brought by the page (extension.cjs, html). */
  function catalogs() {
    if (typeof module !== 'object' || !module.exports) return root.EGMLocales;
    const meta = require('./locales/_meta.json');
    return { meta, ui: Object.fromEntries(meta.ui.map(({ id }) => [id, require(`./locales/ui/${id}.json`)])) };
  }
  const { meta: META, ui } = catalogs();

  const LANGUAGES = META.ui.map(({ id }) => id);
  const LOCALES = Object.fromEntries(META.ui.map(({ id, locale }) => [id, locale]));
  /** Texts by language, then key. A long text may be a list of lines in its file (html.helpBody). */
  const STRINGS = Object.fromEntries(LANGUAGES.map((lang) => [lang, Object.fromEntries(
    Object.entries(ui[lang]).map(([key, text]) => [key, Array.isArray(text) ? text.join('\n') : text]),
  )]));

  /** "auto" (or anything unknown) follows the editor's language, English when it is none of ours. */
  function resolveLanguage(setting, editorLanguage) {
    if (LANGUAGES.includes(setting)) return setting;
    const base = String(editorLanguage || '').toLowerCase().split('-')[0];
    return LANGUAGES.includes(base) ? base : 'en';
  }

  /** Text of `key` in `lang` (English, then the key itself, when missing), `{name}` filled from `vars`. */
  function translate(lang, key, vars) {
    const table = STRINGS[lang] || STRINGS.en;
    const text = table[key] ?? STRINGS.en[key] ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all)) : text;
  }

  /** Plural form of `key` (`key_one` or `key_other`) for `count`, with `{n}` and `vars` filled. */
  function plural(lang, key, count, vars) {
    const form = new Intl.PluralRules(LOCALES[lang] || 'en').select(count) === 'one' ? 'one' : 'other';
    return translate(lang, `${key}_${form}`, { n: count, count, ...vars });
  }

  /** A translator bound to one language: t(key, vars), t.n(key, count, vars), t.lang, t.locale. */
  function translator(lang) {
    const t = (key, vars) => translate(lang, key, vars);
    t.n = (key, count, vars) => plural(lang, key, count, vars);
    t.lang = lang;
    t.locale = LOCALES[lang] || 'en-GB';
    return t;
  }

  /** The language of the documents that goes with an interface language, as egmOffice.language names it. */
  const documentLanguage = (lang) => META.ui.find(({ id }) => id === lang)?.document ?? 'English';

  const api = { META, LANGUAGES, LOCALES, STRINGS, documentLanguage, resolveLanguage, translate, plural, translator };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EGMI18n = api;
}(typeof window !== 'undefined' ? window : globalThis));
