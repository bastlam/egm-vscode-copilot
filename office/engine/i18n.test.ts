import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const i18n = require('../media/i18n.js');
const office = join(import.meta.dirname, '..');
const locales = join(office, 'media', 'locales');
const json = (...file: string[]) => JSON.parse(readFileSync(join(...file), 'utf8'));
const meta = json(locales, '_meta.json');

test('the interface is translated in English, French, Spanish and German, with the same keys', () => {
  assert.deepEqual(i18n.LANGUAGES, ['en', 'fr', 'es', 'de']);
  const keys = Object.keys(i18n.STRINGS.en).sort();
  for (const lang of i18n.LANGUAGES) {
    assert.deepEqual(Object.keys(i18n.STRINGS[lang]).sort(), keys, lang);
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
  assert.equal(i18n.resolveLanguage('es', 'fr'), 'es');
  assert.equal(i18n.resolveLanguage('auto', 'de-CH'), 'de');
  assert.equal(i18n.resolveLanguage('auto', 'ja'), 'en');
  const fr = i18n.translator('fr');
  assert.equal(fr.n('sev.blocker', 1), '1 bloquant');
  assert.equal(fr.n('sev.blocker', 3), '3 bloquants');
  assert.equal(i18n.translator('en').n('turns', 1), '1 turn');
  assert.equal(i18n.translator('de')('p.wave', { n: 2 }), 'Welle 2');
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
  ];
  assert.deepEqual(keys.filter((key) => !(key in i18n.STRINGS.en)), []);
  // A brainstorm's own angle names a lens that exists.
  const angles = Object.keys(i18n.STRINGS.en).filter((key) => key.startsWith('lens.bs.'));
  assert.deepEqual(angles.filter((key) => !lenses.includes(key.slice('lens.bs.'.length))), []);
});

test('the same interface languages everywhere: _meta.json, the catalogs, the setting, the manifest', () => {
  const languages = meta.ui.map(({ id }: { id: string }) => id).sort();
  assert.deepEqual(readdirSync(join(locales, 'ui')).sort(), languages.map((id: string) => `${id}.json`));
  const settings = json(office, 'package.json').contributes.configuration.properties;
  assert.deepEqual(settings['egmOffice.uiLanguage'].enum.filter((id: string) => id !== 'auto').sort(), languages);
  const manifests = readdirSync(office).filter((file) => /^package\.nls.*\.json$/.test(file));
  assert.deepEqual(manifests.map((file) => file.split('.')[2]).map((id) => (id === 'json' ? 'en' : id)).sort(), languages);
  const keys = Object.keys(json(office, 'package.nls.json')).sort();
  for (const file of manifests) assert.deepEqual(Object.keys(json(office, file)).sort(), keys, file);
  // Documents have their own languages: the setting's, among which the one of each interface language.
  const documents = meta.documents.map(({ id }: { id: string }) => id);
  assert.deepEqual([...documents].sort(), settings['egmOffice.language'].enum.filter((id: string) => id !== 'ask').sort());
  for (const { id, name, locale, document } of meta.ui) {
    assert.ok(name, id);
    assert.equal(new Intl.Locale(locale).language, id);
    assert.ok(documents.includes(document), id);
    assert.equal(i18n.documentLanguage(id), document);
  }
  assert.equal(i18n.documentLanguage('ja'), 'English');
});

test('the words of a document: a file for each language, complete, none twice in the same role', () => {
  const documents: string[] = meta.documents.map(({ id }: { id: string }) => id);
  assert.deepEqual(readdirSync(join(locales, 'documents')).sort(), documents.map((id) => `${id}.json`).sort());
  const english = json(locales, 'documents', 'English.json');
  const headings = new Set<string>();
  for (const id of documents) {
    const words = json(locales, 'documents', `${id}.json`);
    assert.deepEqual(Object.keys(words).sort(), Object.keys(english).sort(), id);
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
  const vscode = {
    Uri: { file: (fsPath: string) => ({ fsPath }) },
    extensions: { all: [] },
  };
  const loader = Module as unknown as { _load: (name: string, ...rest: unknown[]) => unknown };
  const load = loader._load;
  loader._load = (name, ...rest) => (name === 'vscode' ? vscode : load(name, ...rest));
  let html: (context: unknown, webview: unknown) => string;
  try { ({ html } = require('../extension.cjs')); } finally { loader._load = load; }
  const odd = "</script><!-- $& $' $` $$ {{csp}} {{nonce}} \u2028 {n}";
  const key = 'action.egm-draft.label';
  const before = i18n.STRINGS.fr[key];
  let page: string;
  i18n.STRINGS.fr[key] = odd;
  try {
    page = html({ extensionPath: office }, { cspSource: 'csp', asWebviewUri: (uri: { fsPath: string }) => uri.fsPath });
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
