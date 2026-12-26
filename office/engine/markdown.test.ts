import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parse, inline, editComment, readAnswers, fillAnswers, answerText, readQuestions, readContext, readNote, editQuestion, newQuestions } = require('../media/markdown.js');

test('inline spans: bold, italic, code and link text, never raw HTML', () => {
  assert.deepEqual(inline('**Bloquant** : `GET /api` et *note* [doc](http://x)'), [
    { t: 'b', v: 'Bloquant' }, { t: 'text', v: ' : ' }, { t: 'code', v: 'GET /api' }, { t: 'text', v: ' et ' },
    { t: 'i', v: 'note' }, { t: 'text', v: ' ' }, { t: 'text', v: 'doc' },
  ]);
  assert.deepEqual(inline('<img src=x onerror=alert(1)>'), [{ t: 'text', v: '<img src=x onerror=alert(1)>' }]);
});

test('a Goldfish report becomes headings, lists, quotes, code and paragraphs', () => {
  const blocks = parse([
    '# Revue Style',
    '',
    '### Authentification - Severity: Blocker',
    '- **Affected Scope:** lignes 15-22',
    '- Recommandation : filtrer côté serveur',
    '  selon le périmètre.',
    '1. Premier',
    '2. Second',
    '> Citation',
    '```',
    'GET /api/orders/export',
    '```',
    'Fichiers lus : a.md',
    'et b.md.',
  ].join('\n'));
  assert.deepEqual(blocks.map((b) => b.type), ['h', 'h', 'ul', 'ol', 'quote', 'code', 'p']);
  assert.equal(blocks[1].level, 3);
  assert.equal(blocks[2].items.length, 2);
  assert.deepEqual(blocks[2].items[1].map((s: { t: string; v?: string }) => (s.t === 'br' ? '|' : s.v)).join(''), 'Recommandation : filtrer côté serveur|selon le périmètre.');
  assert.equal(blocks[5].text, 'GET /api/orders/export');
  assert.deepEqual(blocks[6].spans, [{ t: 'text', v: 'Fichiers lus : a.md et b.md.' }]);
  assert.ok(blocks.every((b) => !('open' in b)));
});

test('tables keep their rows and cells', () => {
  const [table] = parse('| Reviewer | Status |\n| --- | --- |\n| `style` | completed |');
  assert.equal(table.type, 'table');
  assert.equal(table.rows.length, 2);
  assert.deepEqual(table.rows[1][0], [{ t: 'code', v: 'style' }]);
});

test('numbered findings separated by blank lines stay one list', () => {
  const blocks = parse(['1. **Major** premier', '   détail', '', '2. **Nit** second', '', 'Fin.'].join('\n'));
  assert.deepEqual(blocks.map((b) => b.type), ['ol', 'p']);
  assert.equal(blocks[0].items.length, 2);
  assert.deepEqual(blocks[0].items[0].map((s: { t: string }) => s.t), ['b', 'text', 'br', 'text']);
});

test('blocks keep their source lines; comments are blocks and a list numbers on across them', () => {
  const source = ['# Titre', '', 'Para a', 'suite', '', '1. un', '   détail', '<!-- note -->', '2. deux', '', '<!--', 'sur deux', 'lignes', '-->', 'Fin <!-- en ligne -->'].join('\n');
  const blocks = parse(source).map((b: any) => [b.type, b.start, b.end, b.first ?? null, b.text ?? null]);
  assert.deepEqual(blocks, [
    ['h', 0, 0, null, null], ['p', 2, 3, null, null], ['ol', 5, 6, 1, null], ['comment', 7, 7, null, 'note'],
    ['ol', 8, 8, 2, null], ['comment', 10, 13, null, 'sur deux\nlignes'], ['p', 14, 14, null, null],
  ]);
  assert.deepEqual((parse(source).at(-1) as any).spans.at(-1), { t: 'comment', v: 'en ligne' });
});

test('a comment is added under a line, changed and removed, only where the file still matches', () => {
  const source = 'Titre\r\nligne 1\r\nligne 2\r\n';
  const added = editComment(source, { action: 'add', after: 1, expect: 'ligne 1', text: 'à revoir --> vite' });
  assert.equal(added.text, 'Titre\r\nligne 1\r\n<!-- à revoir - - > vite -->\r\nligne 2\r\n', 'line ends kept; --> cannot close it early');
  assert.deepEqual(editComment(source, { action: 'add', after: 1, expect: 'autre chose', text: 'x' }), { error: 'changed' });
  const changed = editComment(added.text, { action: 'edit', start: 2, end: 2, expect: '<!-- à revoir - - > vite -->', text: 'deux\nlignes' });
  assert.equal(changed.text, 'Titre\r\nligne 1\r\n<!--\r\ndeux\r\nlignes\r\n-->\r\nligne 2\r\n');
  assert.deepEqual(editComment(changed.text, { action: 'delete', start: 1, end: 1, expect: 'ligne 1' }), { error: 'changed' }, 'only comments are removed');
  const removed = editComment(changed.text, { action: 'delete', start: 2, end: 5, expect: '<!--\ndeux\nlignes\n-->' });
  assert.equal(removed.text, source);
});

const POINTS = [
  '# Avis', '', '## Votre réponse', '', '### 1. Base de données', '', '- **Votre décision** : SQLite', '- **Pourquoi** : ', '',
  '### 2. Droits', '', 'Une remarque libre.', '', '- **Votre décision** : oui,', '  avec deux rôles', '- **Pourquoi** : -', '', '- **Nom et date** : Léa', '',
].join('\n');

test('the answers of an opinion document are read by point, over several lines, other text apart', () => {
  const form = readAnswers(POINTS);
  assert.deepEqual(form.fields.map((f: any) => [f.point, f.kind, f.value]), [
    ['1. Base de données', 'answer', 'SQLite'], ['1. Base de données', 'why', ''],
    ['2. Droits', 'answer', 'oui,\navec deux rôles'], ['2. Droits', 'why', '-'], ['', 'name', 'Léa'],
  ]);
  assert.deepEqual(form.loose, [{ start: 11, end: 11 }]);
  // As another editor may rewrite it: other bullets, bold closed after the colon or gone, capitals.
  const other = readAnswers('# Your answer\r\n\r\n* **Your choice:** SQLite\r\nWhy: simple\r\n+ __name and date__ : Bob\r\n');
  assert.deepEqual(other.fields.map((f: any) => [f.kind, f.value]), [['answer', 'SQLite'], ['why', 'simple'], ['name', 'Bob']]);
  assert.equal(readAnswers('# Avis\n\n- **Pourquoi** : hors de la réponse'), null);
  assert.equal(readAnswers('## Votre réponse\n\nJe prends SQLite.'), null);
});

test('answers are written in their fields only, and never over a change made elsewhere', () => {
  const tricky = 'non\n\n- **Pourquoi** : piège\n## Votre réponse';
  const done = fillAnswers(POINTS.replaceAll('\n', '\r\n'), [{ index: 1, was: '', value: 'simple' }, { index: 2, was: 'oui,\navec deux rôles', value: tricky }]);
  assert.ok(!/[^\r]\n/.test(done.text), 'the line ends are kept');
  assert.deepEqual(readAnswers(done.text).fields.map((f: any) => f.value), ['SQLite', 'simple', tricky, '-', 'Léa']);
  assert.ok(done.text.includes('Une remarque libre.') && done.text.startsWith('# Avis'));
  assert.equal(fillAnswers(done.text, [{ index: 1, was: 'simple', value: '' }, { index: 2, was: tricky, value: 'oui,\navec deux rôles' }]).text.replaceAll('\r\n', '\n'), POINTS);
  assert.deepEqual(fillAnswers(POINTS, [{ index: 0, was: 'Postgres', value: 'x' }]), { error: 'changed' });
  assert.deepEqual(fillAnswers(POINTS, [{ index: 9, was: '', value: 'x' }]), { error: 'changed' });
  assert.deepEqual(fillAnswers('# Rien', [{ index: 0, was: '', value: 'x' }]), { error: 'changed' });
});

const STATED = [
  '# Avis', '', '## Les points', '', '### 1. Base', '', 'Contexte de la base.', '', '#### Détail', '', 'Suite.', '',
  '### 2. Droits', '', 'Contexte des droits.', '', '## Autres', '', 'Rien.', '', '## Votre réponse', '',
  '### 1. Base', '', '- **Votre décision** : SQLite', '- **Pourquoi** : ', '', '### 2. Droits', '', '- **Votre décision** : oui', '- **Pourquoi** : ', '',
  '- **Nom et date** : Léa', '',
].join('\n');

test('a question is added, changed and removed with its text above, and nothing else moves', () => {
  const { questions } = readQuestions(STATED);
  assert.deepEqual(questions.map((q: any) => [q.number, q.name, q.detail]), [[1, 'Base', 'Contexte de la base.\n\n#### Détail\n\nSuite.'], [2, 'Droits', 'Contexte des droits.']]);
  const added = editQuestion(STATED.replaceAll('\n', '\r\n'), { action: 'add', title: ' ## 7. Export ? ', detail: 'CSV\n## ou\n- **Pourquoi** : JSON' }).text;
  assert.ok(!/[^\r]\n/.test(added));
  const text = added.replaceAll('\r\n', '\n');
  assert.ok(text.includes('Contexte des droits.\n\n### 3. Export ?\n\nCSV\n**ou**\n  - **Pourquoi** : JSON\n\n## Autres'));
  assert.ok(text.endsWith('### 3. Export ?\n\n- **Votre décision** : \n- **Pourquoi** : \n\n- **Nom et date** : Léa\n'));
  const third = readQuestions(text).questions[2];
  assert.equal(editQuestion(text, { action: 'delete', index: 2, source: third.source }).text, STATED, 'removed: back to what it was');
  // An edit keeps the number and the answer; a removal leaves the other numbers alone.
  const edited = editQuestion(STATED, { action: 'edit', index: 0, source: questions[0].source, title: 'Quelle base ?', detail: '' }).text;
  assert.equal(edited, STATED.replaceAll('### 1. Base', '### 1. Quelle base ?').replace('Contexte de la base.\n\n#### Détail\n\nSuite.\n\n', ''));
  assert.deepEqual(readAnswers(edited).fields.map((f: any) => f.value), ['SQLite', '', 'oui', '', 'Léa']);
  const less = editQuestion(STATED, { action: 'delete', index: 0, source: questions[0].source }).text;
  assert.ok(!/Base|SQLite/.test(less) && less.includes('### 2. Droits'));
  assert.deepEqual(editQuestion(STATED, { action: 'delete', index: 0, source: questions[1].source }), { error: 'changed' });
  assert.deepEqual(editQuestion(STATED, { action: 'add', title: ' # ' }), { error: 'changed' });
});

test('questions are written in a new questionnaire, or in a document that had none', () => {
  let text = newQuestions('Choix techniques', 'French');
  text = editQuestion(text, { action: 'add', title: 'Welche Datenbank?', detail: 'SQLite oder Postgres' }).text;
  text = editQuestion(text, { action: 'add', title: 'Export?' }).text;
  assert.deepEqual(readQuestions(text).questions.map((q: any) => [q.title, q.detail]), [['1. Welche Datenbank?', 'SQLite oder Postgres'], ['2. Export?', '']]);
  assert.deepEqual(readAnswers(text).fields.map((f: any) => f.kind), ['answer', 'why', 'answer', 'why', 'name']);
  const plain = editQuestion('# Notes\n\n```\n## Your answer\n```\n', { action: 'add', title: 'Q', language: 'French' }).text;
  assert.ok(plain.startsWith('# Notes\n\n```\n## Your answer\n```\n\n## Votre réponse\n\n### 1. Q\n\n- **Votre décision** : '));
  // The single question of the choice form is the Elephant's: a new one goes after it.
  const choice = editQuestion('## Your answer\n\n- **Your choice** : A\n- **Why** : \n- **Name and date** : Bob\n', { action: 'add', title: 'And?' }).text;
  assert.deepEqual(readAnswers(choice).fields.map((f: any) => [f.point, f.value]), [['', 'A'], ['', ''], ['1. And?', ''], ['1. And?', ''], ['', 'Bob']]);
});

test('a language typed by hand, without words of its own, gets the English ones', () => {
  const text = editQuestion(newQuestions('T', 'Italian'), { action: 'add', title: 'Q', language: 'Italian' }).text;
  assert.equal(text, editQuestion(newQuestions('T', 'English'), { action: 'add', title: 'Q' }).text);
});

test('the context of a questionnaire is written, changed and removed without touching its questions', () => {
  const empty = newQuestions('Choix', 'French');
  assert.equal(readContext(empty).text, '');
  const base = editQuestion(empty, { action: 'add', title: 'Base ?', detail: 'SQLite' }).text;
  const context = 'Le projet.\n\n## Contraintes\n\n- Windows';
  const text = editQuestion(base, { action: 'context', source: '', detail: ` ${context}\n` }).text;
  assert.ok(text.startsWith(`# Choix\n\n${context}\n\n## Votre réponse\n\n### 1. Base ?`));
  assert.equal(readContext(text).text, context);
  assert.deepEqual(readQuestions(text).questions.map((x: any) => [x.title, x.detail]), [['1. Base ?', 'SQLite']]);
  assert.equal(editQuestion(text, { action: 'context', source: context, detail: '' }).text, base, 'removed: back to what it was');
  assert.deepEqual(editQuestion(text, { action: 'context', source: '', detail: 'x' }), { error: 'changed' });
  // A code block left open does not swallow the questions.
  assert.equal(readQuestions(editQuestion(base, { action: 'context', source: '', detail: '```\nnpm test' }).text).questions.length, 1);
  assert.equal(readContext('Sans titre.\n\n## Votre réponse\n').text, 'Sans titre.');
  assert.equal(readContext('## Votre réponse\n').text, '');
});

test('information added to a prepared document has a section of its own, and leaves the rest as it was', () => {
  assert.deepEqual([readNote(STATED).title, readNote(STATED).text], ['', '']);
  const text = editQuestion(STATED, { action: 'note', source: '', detail: '# Budget\n\nFaible.\n\n```\n# code' }).text;
  assert.ok(text.includes('## Autres\n\nRien.\n\n## Informations ajoutées\n\n### Budget\n\nFaible.\n\n```\n# code\n```\n\n## Votre réponse\n'));
  // One written higher up (first version) moves there when it is changed.
  const high = STATED.replace('## Les points', '## Informations ajoutées\n\nHaut.\n\n## Les points');
  assert.ok(editQuestion(high, { action: 'note', source: 'Haut.', detail: 'Bas.' }).text === STATED.replace('## Votre réponse', '## Informations ajoutées\n\nBas.\n\n## Votre réponse'));
  const { text: note } = readNote(text);
  assert.ok(note.startsWith('### Budget'));
  assert.deepEqual(readQuestions(text).questions.map((x: any) => x.source), readQuestions(STATED).questions.map((x: any) => x.source));
  const changed = editQuestion(text, { action: 'note', source: note, detail: 'Autre.' }).text;
  assert.equal(readNote(changed).text, 'Autre.');
  assert.equal(editQuestion(changed, { action: 'note', source: 'Autre.', detail: ' ' }).text, STATED, 'emptied: back to what it was');
  assert.deepEqual(editQuestion(changed, { action: 'note', source: '', detail: 'x' }), { error: 'changed' });
});

test('code blocks in questions and answers never hide the rest of the document', () => {
  const F = '```';
  const add = (text: string, title: string, detail = ''): string => editQuestion(text, { action: 'add', title, detail }).text;
  const names = (text: string): string[] => readQuestions(text).questions.map((q: { title: string }) => q.title);
  const two = add(add(newQuestions('Q', 'French'), 'Un'), 'Deux');
  // An answer that is a code block, closed or not.
  for (const value of [`${F}\nnpm i\n${F}`, `${F}bash\n# install\nnpm i`, `Voici :\n${F}\nnpm i`]) {
    const filled = fillAnswers(two, [{ index: 0, was: '', value }]).text;
    assert.deepEqual(names(filled), ['1. Un', '2. Deux'], value);
    assert.equal(readAnswers(filled).fields.length, 5, value);
    assert.equal(readAnswers(filled).fields[0].value, answerText(value), value);
    assert.deepEqual(names(add(filled, 'Trois')), ['1. Un', '2. Deux', '3. Trois'], value);
    assert.equal(fillAnswers(filled, [{ index: 0, was: answerText(value), value: 'ok' }]).text, fillAnswers(two, [{ index: 0, was: '', value: 'ok' }]).text, value);
  }
  // As 0.57.0 wrote it: the opening line beside the label.
  const old = two.replace('- **Votre décision** : ', `- **Votre décision** : ${F}\n  npm i\n  ${F}`);
  assert.deepEqual(names(old), ['1. Un', '2. Deux']);
  // The text of a question: its block is closed, and « # » in it stays a comment.
  const code = add(add(newQuestions('Q', 'French'), 'Un', `# Titre\n${F}bash\n# install\n- **Pourquoi** : x`), 'Deux');
  assert.deepEqual(names(code), ['1. Un', '2. Deux']);
  assert.match(code, /\*\*Titre\*\*\n```bash\n# install\n {2}- \*\*Pourquoi\*\* : x\n```\n/);
  assert.equal(readAnswers(code).fields.length, 5);
  // A prepared document: the text is higher up, the answer part is still found.
  const prepared = '# D\n\n## Points\n\n### 1. Un\n\ntexte\n\n## Votre réponse\n\n### 1. Un\n\n- **Votre décision** : oui\n- **Pourquoi** : \n\n- **Nom et date** : \n';
  const [q] = readQuestions(prepared).questions;
  const edited = editQuestion(prepared, { action: 'edit', index: 0, source: q.source, title: 'Un', detail: `${F}\ncode` }).text;
  assert.deepEqual(names(add(edited, 'Deux')), ['1. Un', '2. Deux']);
  assert.equal(readAnswers(add(edited, 'Deux')).fields[0].value, 'oui');
});

test('an answer is given as the file gives it back, so the next save is not refused', () => {
  const doc = editQuestion(newQuestions('Q', 'French'), { action: 'add', title: 'Un', detail: '' }).text;
  for (const typed of ['ligne un \nligne deux', '  a\n\n    b  \n', 'a\r\nb']) {
    const saved = fillAnswers(doc, [{ index: 0, was: '', value: typed }]).text;
    assert.equal(readAnswers(saved).fields[0].value, answerText(typed));
    assert.ok(fillAnswers(saved, [{ index: 0, was: answerText(typed), value: 'x' }]).text);
  }
});
