import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parse, inline, editComment } = require('../media/markdown.js');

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
