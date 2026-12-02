import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parse, inline } = require('../media/markdown.js');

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
