import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import vm from 'node:vm';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const i18n = require('../media/i18n.js');
const office = join(import.meta.dirname, '..');
const locales = join(office, 'media', 'locales');
const json = (...file: string[]) => JSON.parse(readFileSync(join(...file), 'utf8'));
const meta = json(locales, '_meta.json');

/** The panel's page, as the extension of `dir` makes it (extension.cjs, html). */
function pageOf(dir: string): string {
  const vscode = {
    Uri: { file: (fsPath: string) => ({ fsPath }) },
    extensions: { all: [] },
  };
  const loader = Module as unknown as { _load: (name: string, ...rest: unknown[]) => unknown };
  const load = loader._load;
  loader._load = (name, ...rest) => (name === 'vscode' ? vscode : load(name, ...rest));
  try {
    return require(join(dir, 'extension.cjs')).html({ extensionPath: dir }, { cspSource: 'csp', asWebviewUri: (uri: { fsPath: string }) => uri.fsPath });
  } finally { loader._load = load; }
}

test('the interface is translated in English and French at least, with the same keys', () => {
  assert.deepEqual(i18n.LANGUAGES.slice(0, 2), ['en', 'fr']);
  const keys = Object.keys(i18n.STRINGS.en);
  for (const lang of i18n.LANGUAGES) {
    const own = Object.keys(i18n.STRINGS[lang]);
    assert.deepEqual(keys.filter((key) => !own.includes(key)), [], `ui/${lang}.json: missing keys`);
    assert.deepEqual(own.filter((key) => !keys.includes(key)), [], `ui/${lang}.json: keys that ui/en.json does not have`);
    assert.deepEqual(own, keys, `ui/${lang}.json: not in the order of ui/en.json`);
    for (const key of keys) {
      const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      assert.deepEqual(placeholders(i18n.STRINGS[lang][key]), placeholders(i18n.STRINGS.en[key]), `${lang} ${key}`);
    }
  }
});

test('every key the extension and the panel use exists', () => {
  const source = ['extension.cjs', 'transcript.cjs', 'notify.cjs', 'media/panel.js', 'media/office.html', 'dev/preview.html']
    .map((file) => readFileSync(join(office, file), 'utf8')).join('\n');
  const used = new Set<string>();
  for (const m of source.matchAll(/(?:\bt|\btext|tr\(\))(?:\.n)?\(\s*'([\w.-]+)'/g)) used.add(m[1]);
  for (const m of source.matchAll(/data-i18n(?:-[a-z-]+)?="([\w.-]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 100);
  const known = (key: string) => key in i18n.STRINGS.en || `${key}_one` in i18n.STRINGS.en;
  assert.deepEqual([...used].filter((key) => !known(key)), []);
});

test('the language follows the setting, else VS Code, else English; plurals and placeholders', () => {
  assert.equal(i18n.resolveLanguage('fr', 'en'), 'fr');
  assert.equal(i18n.resolveLanguage('auto', 'fr-CH'), 'fr');
  assert.equal(i18n.resolveLanguage('auto', 'xx'), 'en');
  // A setting kept from a language no longer offered.
  assert.equal(i18n.resolveLanguage('xx', 'fr'), 'fr');
  assert.equal(i18n.resolveLanguage('xx', 'xx-YY'), 'en');
  const fr = i18n.translator('fr');
  assert.equal(fr.n('sev.blocker', 1), '1 bloquant');
  assert.equal(fr.n('sev.blocker', 3), '3 bloquants');
  assert.equal(i18n.translator('en').n('turns', 1), '1 turn');
  assert.equal(i18n.translator('fr')('p.wave', { n: 2 }), 'vague 2');
  assert.equal(fr('unknown.key'), 'unknown.key');
});

test('every key put together from a value exists, for each value it can take', () => {
  const read = (file: string) => readFileSync(join(office, file), 'utf8');
  /** Single-quoted words, or keys, of the block that starts at `from` in a source. */
  const block = (file: string, from: string, to: string) => {
    const source = read(file);
    const start = source.indexOf(from);
    assert.ok(start >= 0, `${file}: ${from}`);
    return source.slice(start + from.length, source.indexOf(to, start + from.length));
  };
  const words = (text: string) => [...text.matchAll(/'([\w.-]+)'/g)].map((m) => m[1]);
  const settings = json(office, 'package.json').contributes.configuration.properties;
  const lenses = words(block('media/panel.js', 'const LENSES = [', ']'));
  const states = [...block('media/panel.js', 'const NOW_DRAW = {', '};').matchAll(/(\w+): \[/g)].map((m) => m[1]);
  const workflows = [...block('extension.cjs', 'const ACTIONS = [', '];').matchAll(/workflow: '([^']+)'/g)].map((m) => m[1]);
  const engines = settings['egmOffice.engine'].enum;
  const { MOVED_THEMES } = require('../themes.cjs');
  assert.ok(lenses.length === 8 && states.length === 9 && workflows.length === 7 && engines.length === 3);
  const doing = ['read', 'write', 'command', 'web', 'think'];
  const keys = [
    ...workflows.flatMap((w) => ['label', 'detail', 'prompt'].map((part) => `action.${w}.${part}`)),
    ...['lead', 'goldfish'].flatMap((who) => [`role.${who}`, `usage.${who}`]),
    ...['minimal', 'low', 'medium', 'high', 'xhigh', 'max'].map((level) => `effort.${level}`),
    ...engines.flatMap((engine: string) => [`engine.${engine}`, `ext.signIn.${engine}`]),
    ...[...settings['egmOffice.theme'].enum, ...MOVED_THEMES].map((theme) => `theme.${theme}`),
    ...lenses.map((lens) => `lens.${lens}`),
    ...['brainstorm', '5', '6', '7', '8', '9'].map((stage) => `stage.${stage}`),
    ...['allowed', 'allowed_warning', 'rejected'].map((status) => `usage.limit.${status}`),
    ...['thought', 'text', 'tool', 'output', 'error'].map((kind) => `p.act.${kind}`),
    ...doing.flatMap((what) => [`p.doing.${what}`, `p.fishDoing.${what}`]),
    ...['changed', 'missing', 'notLead', 'writing', 'unsaved'].map((notice) => `p.comment.${notice}`),
    ...states.map((state) => `p.now.${state}`),
    ...['system', 'apprise'].map((channel) => `notify.channel.${channel}`),
    ...['waiting', 'connected', 'offline', 'elsewhere', 'other', 'address', 'damaged'].map((state) => `companion.status.${state}`),
    ...[...read('companion/companion.cjs').matchAll(/ui\.tell\('(\w+)'/g)].map((m) => `companion.tell.${m[1]}`),
    ...[...read('companion/companion.cjs').matchAll(/\bfail\([^)]*?'(\w+)'\)/g)].map((m) => `companion.page.fail.${m[1]}`),
  ];
  assert.deepEqual(keys.filter((key) => !(key in i18n.STRINGS.en)), []);
  // A brainstorm's own angle names a lens that exists.
  const angles = Object.keys(i18n.STRINGS.en).filter((key) => key.startsWith('lens.bs.'));
  assert.deepEqual(angles.filter((key) => !lenses.includes(key.slice('lens.bs.'.length))), []);
});

/** Every word of a language (`recognised`, locales/documents/) is found where the agents write it. */
function assertRecognised(found: any, recognised: Record<string, string[]>, id: string) {
  const { REPORT_NAME, PAUSE_ANSWER, PAUSE_SAID, SEVERITIES, SEVERITY_STARTS, NO_SEVERITY, STATUS, RESOLVED, STAGE, withoutSeverity } = found;
  const levels = (list: [string, RegExp][], text: string) => [...list].filter(([, pattern]) => pattern.test(text)).map(([level]) => level);
  for (const word of recognised.report) assert.match(`x_${word}_2.md`, REPORT_NAME, `${id}: ${word}`);
  for (const word of recognised.pause) assert.match(`option 2: ${word}`, PAUSE_ANSWER, `${id}: ${word}`);
  for (const word of recognised.paused) assert.match(`X ${word}: y.`, PAUSE_SAID, `${id}: ${word}`);
  for (const word of recognised.stage) assert.equal([...`X ${word} 7`.matchAll(STAGE)].at(-1)?.[1], '7', `${id}: ${word}`);
  for (const label of recognised.status) for (const word of recognised.resolved) {
    const [, , said] = STATUS.exec(`# X\n\n**${label}**: ${word}\n`) ?? [];
    assert.equal(said, word, `${id}: one word only after the status`);
    assert.match(said, RESOLVED, `${id}: ${word}`);
  }
  for (const level of ['blocker', 'major', 'nit']) {
    for (const word of recognised[level]) {
      // A line naming two severities is no finding: a word is of one severity only.
      assert.deepEqual(levels(SEVERITIES, `- **${word}** : x`), [level], `${id}: ${word}`);
      assert.equal(levels(SEVERITY_STARTS, word)[0], level, `${id}: ${word}`);
      assert.doesNotMatch(`x ${word} y`, NO_SEVERITY, `${id}: ${word}`);
      for (const none of recognised.none) for (const finding of ['', ...recognised.finding.map((name) => `${name} `)]) assert.match(`X ${none} ${finding}${word}.`, NO_SEVERITY, `${id}: ${none} ${finding}${word}`);
    }
    for (const label of recognised.severity) assert.equal(withoutSeverity(`X - ${label}: ${recognised[level][0]}`), 'X', `${id}: ${label}`);
    assert.equal(withoutSeverity(`${recognised[level][0]} : X`), 'X', id);
  }
}

test('the words read in what the agents write are found, in each language of the documents', () => {
  const found = require('../media/recognise.js');
  const english = json(locales, 'documents', 'English.json').recognised;
  for (const { id } of meta.documents) assertRecognised(found, json(locales, 'documents', `${id}.json`).recognised, id);
  // Languages asked for with « Other »: a few words, of the same kinds.
  assert.deepEqual(Object.keys(meta.otherWords).filter((kind) => !(kind in english)), []);
  for (const said of ['La revisión está en pausa.', 'Das Review ist pausiert.']) assert.match(said, found.PAUSE_SAID);
});

/** What does not name the same languages in the EGM Office of `dir`: one line for each. */
function languageProblems(dir: string): string[] {
  const problems: string[] = [];
  const same = (where: string, found: string[], wanted: string[]) => {
    for (const id of wanted) if (!found.includes(id)) problems.push(`${where}: ${id} is missing`);
    for (const id of found) if (!wanted.includes(id)) problems.push(`${where}: ${id} is not in _meta.json`);
  };
  const { ui, documents } = json(dir, 'media', 'locales', '_meta.json');
  const ids = (list: { id: string }[]) => list.map(({ id }) => id);
  for (const [kind, list] of [['ui', ui], ['documents', documents]]) same(`media/locales/${kind}`, readdirSync(join(dir, 'media', 'locales', kind)).map((file) => basename(file, '.json')), ids(list));
  // The words read in what the agents write: each kind needs some, in each language of the documents.
  const kinds = Object.keys(json(dir, 'media', 'locales', 'documents', 'English.json').recognised);
  for (const file of readdirSync(join(dir, 'media', 'locales', 'documents'))) {
    const { recognised = {} } = json(dir, 'media', 'locales', 'documents', file);
    for (const kind of kinds) if (!recognised[kind]?.length || !recognised[kind].every((word: unknown) => typeof word === 'string' && word.trim() === word && word)) problems.push(`documents/${file}, recognised: no words for ${kind}`);
    for (const kind of Object.keys(recognised)) if (!kinds.includes(kind)) problems.push(`documents/${file}, recognised: ${kind} is not in English.json`);
  }
  // VS Code reads the choices of a setting, and its own texts, from files of its own.
  const settings = json(dir, 'package.json').contributes.configuration.properties;
  for (const [key, list, first] of [['uiLanguage', ui, 'auto'], ['language', documents, 'ask']]) {
    const { enum: values, enumItemLabels: labels } = settings[`egmOffice.${key}`];
    same(`package.json, egmOffice.${key}`, values.filter((id: string) => id !== first), ids(list));
    for (const { id, name } of list) if (values.includes(id) && labels[values.indexOf(id)] !== name) problems.push(`package.json, egmOffice.${key}: the label of ${id} is not ${name}`);
  }
  const manifests = readdirSync(dir).filter((file) => /^package\.nls.*\.json$/.test(file));
  same('package.nls', manifests.map((file) => (file === 'package.nls.json' ? 'en' : file.split('.')[2])), ids(ui));
  const keys = Object.keys(json(dir, 'package.nls.json'));
  for (const file of manifests) same(file, Object.keys(json(dir, file)), keys);
  for (const { id, name, locale, document } of ui) {
    if (!name) problems.push(`_meta.json: ${id} has no name`);
    if (new Intl.Locale(locale ?? 'und').language !== id) problems.push(`_meta.json: the locale of ${id} is ${locale}`);
    if (!ids(documents).includes(document)) problems.push(`_meta.json: the document language of ${id} is ${document}`);
  }
  return problems;
}

test('the same languages everywhere: _meta.json, the catalogs, the settings, the manifest', () => {
  assert.deepEqual(languageProblems(office), []);
  for (const { id, document } of meta.ui) assert.equal(i18n.documentLanguage(id), document);
  assert.equal(i18n.documentLanguage('xx'), 'English');
});

test('a language is added with files only, interface and documents, and each one forgotten is named', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-language-'));
  try {
    for (const name of readdirSync(office)) if (/\.(cjs|json)$/.test(name) || name === 'media') cpSync(join(office, name), join(dir, name), { recursive: true });
    const write = (value: unknown, ...file: string[]) => writeFileSync(join(dir, ...file), JSON.stringify(value));
    const locale = ['media', 'locales'];
    // Each file to add or change, as the translators' guide says (media/locales/README.md).
    write({ ...json(dir, ...locale, 'ui', 'en.json'), 'action.egm-draft.label': 'Skizo' }, ...locale, 'ui', 'eo.json');
    const languages = json(dir, ...locale, '_meta.json');
    languages.ui.push({ id: 'eo', name: 'Esperanto', locale: 'eo-001', document: 'Esperanto' });
    languages.documents.push({ id: 'Esperanto', name: 'Esperanto' });
    write(languages, ...locale, '_meta.json');
    const manifest = json(dir, 'package.json');
    const setting = manifest.contributes.configuration.properties['egmOffice.uiLanguage'];
    setting.enum.push('eo');
    setting.enumItemLabels.push('Esperanto');
    const outputs = manifest.contributes.configuration.properties['egmOffice.language'];
    outputs.enum.push('Esperanto');
    outputs.enumItemLabels.push('Esperanto');
    // Words that start or end with an accented letter, or hold a space or an apostrophe, are found too.
    const recognised = {
      report: ['raporto'], blocker: ['ĉesiga'], major: ['grava'], nit: ['etaĵŭ'], severity: ['graveco'], none: ['neniu', 'sen ia'],
      finding: ['trovo'], pause: ['paŭzo'], paused: ["en l'paŭzo", 'ĉesigita'], status: ['stato'], resolved: ['solvita'], stage: ['ŝtupo'],
    };
    const document = json(dir, ...locale, 'documents', 'English.json');
    write({ ...document, answer: 'Via respondo', note: 'Aldonoj' }, ...locale, 'documents', 'Esperanto.json');
    write(manifest, 'package.json');
    write(json(dir, 'package.nls.json'), 'package.nls.eo.json');
    // English words copied and left there are not found missing; words taken out are, one by one.
    for (const kind of Object.keys(recognised)) {
      write({ ...document, recognised: { ...recognised, [kind]: [] } }, ...locale, 'documents', 'Esperanto.json');
      assert.deepEqual(languageProblems(dir), [`documents/Esperanto.json, recognised: no words for ${kind}`]);
    }
    write({ ...document, answer: 'Via respondo', note: 'Aldonoj', recognised }, ...locale, 'documents', 'Esperanto.json');
    assert.deepEqual(languageProblems(dir), []);
    // Without any one of them, the check says which.
    const files: Record<string, string[]> = {
      'media/locales/ui': [...locale, 'ui', 'eo.json'], '_meta.json': [...locale, '_meta.json'],
      'package.json, egmOffice.uiLanguage': ['package.json'], 'package.nls': ['package.nls.eo.json'],
    };
    const forgotten = readFileSync(join(dir, ...locale, 'documents', 'Esperanto.json'));
    rmSync(join(dir, ...locale, 'documents', 'Esperanto.json'));
    assert.deepEqual(languageProblems(dir), ['media/locales/documents: Esperanto is missing']);
    writeFileSync(join(dir, ...locale, 'documents', 'Esperanto.json'), forgotten);
    for (const [name, file] of Object.entries(files)) {
      const added = readFileSync(join(dir, ...file));
      if (/eo\.json$/.test(file.at(-1)!)) rmSync(join(dir, ...file));
      else cpSync(join(office, ...file), join(dir, ...file));
      assert.ok(languageProblems(dir).some((line) => line.includes(name) && line.includes(': eo is ')), name);
      writeFileSync(join(dir, ...file), added);
    }
    // The same code then speaks it, in the extension and in the panel's page.
    const own = require(join(dir, 'media', 'i18n.js'));
    assert.equal(own.resolveLanguage('auto', 'eo-FR'), 'eo');
    assert.equal(own.translator('eo')('action.egm-draft.label'), 'Skizo');
    assert.equal(own.translator('eo').locale, 'eo-001');
    const page = pageOf(dir);
    const window: Record<string, any> = {};
    vm.runInNewContext(/window\.EGMLocales = .*?;(?=<\/script>)/s.exec(page)![0], { window });
    vm.runInNewContext(readFileSync(join(dir, 'media', 'i18n.js'), 'utf8'), { window });
    assert.deepEqual([...window.EGMI18n.LANGUAGES], [...i18n.LANGUAGES, 'eo']);
    assert.equal(window.EGMI18n.translator('eo')('action.egm-draft.label'), 'Skizo');
    // And both read what the agents write in it.
    for (const name of ['markdown.js', 'recognise.js']) vm.runInNewContext(readFileSync(join(dir, 'media', name), 'utf8'), { window });
    for (const words of [require(join(dir, 'media', 'recognise.js')), window.EGMRecognise]) assertRecognised(words, recognised, 'Esperanto');
    const { PAUSE_SAID } = window.EGMRecognise;
    assert.ok(PAUSE_SAID.test('La revizio estas en l’paŭzo.') && !PAUSE_SAID.test('La maĉesigita.') && !PAUSE_SAID.test('Bone. Ĝi estas ĉesigita.'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the words of a document: a file for each language, complete, none twice in the same role', () => {
  const documents: string[] = meta.documents.map(({ id }: { id: string }) => id);
  assert.deepEqual(readdirSync(join(locales, 'documents')).sort(), documents.map((id) => `${id}.json`).sort());
  const english = json(locales, 'documents', 'English.json');
  const headings = new Set<string>();
  for (const id of documents) {
    const { recognised, ...words } = json(locales, 'documents', `${id}.json`);
    assert.ok(recognised, id);
    assert.deepEqual(Object.keys(words).sort(), Object.keys(english).filter((key) => key !== 'recognised').sort(), id);
    assert.equal(words.fields.length, 4, id);
    for (const text of [...Object.entries(words).filter(([key]) => key !== 'fields').map(([, value]) => value), ...words.fields]) assert.ok(typeof text === 'string' && text.trim(), id);
    // A label is read up to its « : », and the heading of the answers tells the document's language.
    assert.deepEqual([...words.fields, words.decision].filter((label) => label.includes(':')), [], id);
    headings.add(words.answer.toLowerCase()).add(words.note.toLowerCase());
  }
  assert.equal(headings.size, documents.length * 2);
});

test('the demo: the same texts in each language that has it, with the same placeholders', () => {
  assert.deepEqual(readdirSync(join(locales, 'demo')).sort(), [...meta.demo].sort().map((id: string) => `${id}.json`));
  assert.ok(meta.demo.includes('en') && meta.demo.every((id: string) => i18n.LANGUAGES.includes(id)));
  // Path of each text -> its placeholders. A document, a list of lines, counts as one text.
  const shape = (value: any, path = ''): [string, string[]][] => {
    if (/^\.(brief|design|critic|opinion\.text)$/.test(path)) return shape(value.join('\n'), `${path} (lines)`);
    if (typeof value !== 'string') return Object.keys(value).flatMap((key) => shape(value[key], `${path}.${key}`));
    assert.ok(value.trim(), path);
    return [[path, [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()]];
  };
  const english = new Map(shape(json(locales, 'demo', 'en.json')));
  assert.deepEqual([...english.values()].flat().sort(), ['lens', 'options', 'question']);
  for (const id of meta.demo) assert.deepEqual(new Map(shape(json(locales, 'demo', `${id}.json`))), english, id);
});

test('a plural has its two forms, and no text is empty', () => {
  for (const lang of i18n.LANGUAGES) {
    const texts = i18n.STRINGS[lang];
    const alone = Object.keys(texts).filter((key) => /_(one|other)$/.test(key) && !(key.replace(/_(one|other)$/, (form) => (form === '_one' ? '_other' : '_one')) in texts));
    assert.deepEqual(alone, [], `ui/${lang}.json: plurals with one form only`);
    assert.deepEqual(Object.keys(texts).filter((key) => !texts[key].trim()), [], `ui/${lang}.json: empty texts`);
  }
});

test('texts still in English are listed, for the translator to read again (never an error)', (t) => {
  for (const lang of i18n.LANGUAGES.filter((id: string) => id !== 'en')) {
    const texts = i18n.STRINGS[lang];
    const same = Object.keys(texts).filter((key) => texts[key] === i18n.STRINGS.en[key]);
    if (same.length) t.diagnostic(`ui/${lang}.json, same as English (${same.length}): ${same.join(', ')}`);
  }
});

test('a catalog holds texts only; the help is a list of lines, the same in each language', () => {
  const lines = json(locales, 'ui', 'en.json')['html.helpBody'].length;
  for (const lang of i18n.LANGUAGES) {
    const { 'html.helpBody': help, ...texts } = json(locales, 'ui', `${lang}.json`);
    assert.deepEqual(Object.keys(texts).filter((key) => typeof texts[key] !== 'string' || !texts[key]), [], lang);
    assert.equal(help.length, lines, lang);
    assert.equal(i18n.STRINGS[lang]['html.helpBody'], help.join('\n'));
  }
});

test('the help, the only text shown as HTML, keeps to its plain tags', () => {
  const plain = ['h3', 'ul', 'li', 'strong', 'kbd', 'code', 'p', 'table', 'tr', 'td', 'em'];
  const allowed = new Set([
    ...plain, 'p class="muted"', 'ul class="lenses" id="help-lenses"',
    ...['blue', 'teal', 'red', 'green', 'violet', 'amber'].map((color) => `span class="dot ${color}"`),
    ...[...plain, 'span'].map((tag) => `/${tag}`),
  ]);
  for (const lang of i18n.LANGUAGES) {
    const help: string = i18n.STRINGS[lang]['html.helpBody'];
    // Every « < » opens a known tag, so nothing else can be read as one.
    assert.deepEqual(help.split('<').slice(1).map((part) => part.split('>')[0]).filter((tag) => !allowed.has(tag)), [], lang);
    assert.equal(help.split('id="help-lenses"').length, 2, lang);
  }
});

test('the page brings the panel the same texts, whatever characters they hold', () => {
  const odd = "</script><!-- $& $' $` $$ {{csp}} {{nonce}} \u2028 {n}";
  const key = 'action.egm-draft.label';
  const before = i18n.STRINGS.fr[key];
  let page: string;
  i18n.STRINGS.fr[key] = odd;
  try {
    page = pageOf(office);
    const found = /<script nonce="([^"]+)">(window\.EGMLocales = .*?)<\/script>\s*<script nonce="\1" src="[^"]*i18n\.js">/s.exec(page);
    assert.ok(found, 'the catalogs come just before i18n.js, with the nonce of the page');
    const window: Record<string, any> = {};
    vm.runInNewContext(found[2], { window });
    vm.runInNewContext(readFileSync(join(office, 'media', 'i18n.js'), 'utf8'), { window });
    assert.deepEqual(JSON.parse(JSON.stringify(window.EGMI18n.STRINGS)), i18n.STRINGS);
    assert.deepEqual([...window.EGMI18n.LANGUAGES], i18n.LANGUAGES);
    vm.runInNewContext(readFileSync(join(office, 'media', 'markdown.js'), 'utf8'), { window });
    assert.deepEqual(JSON.parse(JSON.stringify(window.EGMMarkdown.WORDS)), require('../media/markdown.js').WORDS);
    for (const id of meta.demo) assert.deepEqual(JSON.parse(JSON.stringify(window.EGMLocales.demo[id])), json(locales, 'demo', `${id}.json`));
    assert.equal(window.EGMI18n.translator('fr')(key), odd);
  } finally {
    i18n.STRINGS.fr[key] = before;
  }
});
