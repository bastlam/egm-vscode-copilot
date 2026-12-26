// The words EGM Office looks for in what the agents write: a report's name, severities, a pause, a
// stage, a resolved report. They are under « recognised » in locales/documents/<language>.json, and
// under « otherWords » in locales/_meta.json for languages not offered but still asked for. Every
// language is read at once: a document may mix them. Shared by the extension and the engine
// (require) and the panel (window.EGMRecognise, after markdown.js).
(function (root) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const { WORDS } = inNode ? require('./markdown.js') : root.EGMMarkdown;
  const { otherWords } = inNode ? require('./locales/_meta.json') : root.EGMLocales.meta;
  const LISTS = [...Object.values(WORDS).map((w) => w.recognised ?? {}), otherWords];

  /** The words of the lists `kinds`, in every language, as regular expression text. */
  const wordsOf = (...kinds) => [...new Set(kinds.flatMap((kind) => LISTS.flatMap((list) => list[kind] ?? [])))]
    .map((word) => word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/['’]/g, "['’]"));
  // Where a word starts or ends. Not \b, which takes an accented letter for the end of a word: it
  // finds « nit » in « sérénité ».
  const LETTER = '[\\p{L}\\p{M}\\p{N}_]';
  const startOf = (word) => `(?<!${LETTER})${word}`;
  const endOf = (word) => `${word}(?!${LETTER})`;
  const any = (words) => `(?:${words.join('|')})`;
  const spaced = (words) => words.map((word) => word.replace(/ /g, '\\s+'));

  const LEVELS = [['blocker', '🔴'], ['major', '🟡'], ['nit', '🟢']];
  const severities = (mark) => LEVELS.map(([level, dot]) => [level, new RegExp(`${any(wordsOf(level).map(mark))}|${dot}`, 'iu')]);
  const severityWord = any(wordsOf('severity'));
  /** A severity alone before a finding (« Blocker: … »): the first word of each list. */
  const severityLabel = any(LISTS.flatMap((list) => LEVELS.flatMap(([level]) => (list[level] ?? []).slice(0, 1))));

  const api = {
    /** A file name that says a findings report. */
    REPORT_NAME: new RegExp(any(['goldfish', ...wordsOf('report')]), 'iu'),
    /** An answer that asks for a pause. */
    PAUSE_ANSWER: new RegExp(any(wordsOf('pause').map((word) => startOf(endOf(word)))), 'iu'),
    /** A message whose first sentence says the action is paused. */
    PAUSE_SAID: new RegExp(`^[^.!?\\n]*${any(wordsOf('paused').map((word) => startOf(endOf(word))))}`, 'iu'),
    /** [level, pattern] of each severity: the whole word, or its dot. */
    SEVERITIES: severities((word) => startOf(endOf(word))),
    /** The same, from the start of a word only: what the viewer colours. */
    SEVERITY_STARTS: severities(startOf),
    /** "Aucun constat Blocker", "no major issue", "0 nit": a severity named to say there is none. */
    NO_SEVERITY: new RegExp(`(${any(spaced(wordsOf('none')).map(startOf))}|(^|\\s)0)\\s+[*_\`"«\\s]*(${any(spaced(wordsOf('finding')))}\\s+[*_\`"«\\s]*)?${any(wordsOf('blocker', 'major', 'nit').map(endOf))}`, 'iu'),
    /** A finding without the severity written before or after it. */
    withoutSeverity: (text) => text
      .replace(new RegExp(`^${severityWord}\\s*:\\s*\\S+\\s*[-—:]?\\s*`, 'iu'), '')
      .replace(new RegExp(`\\s*[-—]\\s*${severityWord}\\s*:\\s*\\S+\\s*$`, 'iu'), '')
      .replace(new RegExp(`^${severityLabel}\\s*[:—-]\\s*`, 'iu'), ''),
    /** The « Status: … » line of a report: its label, then its first word. */
    STATUS: new RegExp(`^[^\\p{L}\\n]*(${wordsOf('status').join('|')})[^\\p{L}\\n]*:[^\\p{L}\\n]*(\\p{L}+)`, 'imu'),
    RESOLVED: new RegExp(`^${any(wordsOf('resolved'))}$`, 'iu'),
    /** A stage of the review named with its number (5 to 9). */
    STAGE: new RegExp(`(?<!\\p{L})${any(wordsOf('stage'))}\\s*([5-9])(?!\\d)`, 'giu'),
  };
  if (inNode) module.exports = api;
  else root.EGMRecognise = api;
}(typeof window !== 'undefined' ? window : globalThis));
