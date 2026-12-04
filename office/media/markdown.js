// Small, safe Markdown reader for Goldfish reports: returns plain data the panel turns into DOM
// with textContent (never innerHTML). Handles headings, lists, quotes, code blocks, tables,
// paragraphs, <!-- comments --> and inline **bold**, *italic*, `code` and [links](...) (link text
// only). Each block keeps its source lines (start, end), so a comment can be added under it.
(function (root) {
  'use strict';

  /** Inline spans: [{ t: 'text' | 'b' | 'i' | 'code' | 'comment', v }]. */
  function inline(text) {
    const spans = [];
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\([^)]*\)|<!--([\s\S]*?)-->/g;
    let last = 0;
    for (const m of text.matchAll(pattern)) {
      if (m.index > last) spans.push({ t: 'text', v: text.slice(last, m.index) });
      if (m[1] !== undefined) spans.push({ t: 'code', v: m[1] });
      else if (m[2] !== undefined || m[3] !== undefined) spans.push({ t: 'b', v: m[2] ?? m[3] });
      else if (m[4] !== undefined || m[5] !== undefined) spans.push({ t: 'i', v: m[4] ?? m[5] });
      else if (m[7] !== undefined) spans.push({ t: 'comment', v: m[7].trim() });
      else spans.push({ t: 'text', v: m[6] });
      last = m.index + m[0].length;
    }
    if (last < text.length) spans.push({ t: 'text', v: text.slice(last) });
    return spans;
  }

  const LIST = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
  const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  function cells(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => inline(c.trim()));
  }

  /**
   * Spans may also be { t: 'br' } (line break inside a list item). Blocks: h (level, spans), p
   * (spans), ul / ol (items: spans[], lines: [{ start, end }] per item, first: number of the first
   * item), quote (spans), code (text), table (rows), comment (text: what is inside <!-- -->).
   * Every block has start and end: its first and last source line (0-based).
   */
  function parse(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    let paragraphStart = 0;
    const closeLists = () => { for (const block of blocks) delete block.open; };
    const flush = () => {
      if (paragraph.length) blocks.push({ type: 'p', spans: inline(paragraph.join(' ')), start: paragraphStart, end: paragraphStart + paragraph.length - 1 });
      paragraph = [];
    };
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const start = i;
      if (/^\s*<!--/.test(line)) {
        // A comment on its own lines (the ones a person leaves for the Elephant). A list stays
        // open across it, so its numbering goes on.
        flush();
        const body = [];
        let rest = line.replace(/^\s*<!--/, '');
        while (!rest.includes('-->') && i + 1 < lines.length) {
          body.push(rest);
          i += 1;
          rest = lines[i];
        }
        body.push(rest.replace(/-->[\s\S]*$/, ''));
        blocks.push({ type: 'comment', text: body.join('\n').trim(), start, end: i });
        continue;
      }
      if (/^\s*```/.test(line)) {
        flush();
        closeLists();
        const code = [];
        for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) code.push(lines[i]);
        blocks.push({ type: 'code', text: code.join('\n'), start, end: Math.min(i, lines.length - 1) });
        continue;
      }
      const heading = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        flush();
        closeLists();
        blocks.push({ type: 'h', level: heading[1].length, spans: inline(heading[2]), start, end: i });
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && TABLE_RULE.test(lines[i + 1] ?? '')) {
        flush();
        const rows = [cells(line)];
        for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i += 1) rows.push(cells(lines[i]));
        i -= 1;
        blocks.push({ type: 'table', rows, start, end: i });
        continue;
      }
      const item = LIST.exec(line);
      if (item) {
        flush();
        const type = /^\s*\d/.test(line) ? 'ol' : 'ul';
        // The open list, even when comments were left between its items.
        let k = blocks.length - 1;
        while (k >= 0 && blocks[k].type === 'comment') k -= 1;
        const previous = blocks[k];
        if (previous && previous.type === type && previous.open && k === blocks.length - 1) {
          previous.items.push(inline(item[1]));
          previous.lines.push({ start, end: i });
          previous.end = i;
        } else if (previous && previous.type === type && previous.open) {
          // Items after a comment: a new list block, numbered on from the previous one.
          closeLists();
          blocks.push({ type, items: [inline(item[1])], lines: [{ start, end: i }], first: previous.first + previous.items.length, open: true, start, end: i });
        } else {
          closeLists();
          const first = type === 'ol' ? Number.parseInt(line, 10) || 1 : 1;
          blocks.push({ type, items: [inline(item[1])], lines: [{ start, end: i }], first, open: true, start, end: i });
        }
        continue;
      }
      const quote = /^\s*>\s?(.*)$/.exec(line);
      if (quote) {
        flush();
        closeLists();
        blocks.push({ type: 'quote', spans: inline(quote[1]), start, end: i });
        continue;
      }
      if (!line.trim()) {
        // A blank line ends a paragraph but not a list: the next item may continue it (1. … blank … 2. …).
        flush();
        continue;
      }
      // An indented line after a list item continues that item, on a new line.
      const previous = blocks[blocks.length - 1];
      if (!paragraph.length && previous && previous.open && /^\s{2,}\S/.test(line)) {
        previous.items[previous.items.length - 1].push({ t: 'br' }, ...inline(line.trim()));
        previous.lines[previous.lines.length - 1].end = i;
        previous.end = i;
        continue;
      }
      if (previous && previous.open) delete previous.open;
      if (!paragraph.length) paragraphStart = i;
      paragraph.push(line.trim());
    }
    flush();
    for (const block of blocks) delete block.open;
    return blocks;
  }

  /** The comment lines for `text` (« -- » inside would end the comment early, so it is spaced). */
  function commentLines(text) {
    const safe = String(text).replace(/\r\n?/g, '\n').trim().replace(/--+>?/g, (m) => m.split('').join(' '));
    return safe.includes('\n') ? ['<!--', ...safe.split('\n'), '-->'] : [`<!-- ${safe} -->`];
  }

  /**
   * Adds, changes or removes a comment in a Markdown text, by source lines as parse() gives them.
   * op: { action: 'add', after, expect, text } puts the comment under line `after` (which must
   * still read `expect`); { action: 'edit' | 'delete', start, end, expect, text } replaces or
   * removes lines start..end (which must still read `expect`, joined by \n). Returns { text }, or
   * { error: 'changed' } when the file no longer matches what the panel showed.
   */
  function editComment(markdown, op) {
    const source = String(markdown ?? '');
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    if (op.action === 'add') {
      const at = Number(op.after);
      if (!Number.isInteger(at) || at < 0 || at >= lines.length || lines[at] !== op.expect || !String(op.text ?? '').trim()) return { error: 'changed' };
      lines.splice(at + 1, 0, ...commentLines(op.text));
      return { text: lines.join(eol) };
    }
    const start = Number(op.start);
    const end = Number(op.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end >= lines.length) return { error: 'changed' };
    if (lines.slice(start, end + 1).join('\n') !== op.expect || !/^\s*<!--/.test(lines[start])) return { error: 'changed' };
    if (op.action === 'delete') lines.splice(start, end - start + 1);
    else if (op.action === 'edit' && String(op.text ?? '').trim()) lines.splice(start, end - start + 1, ...commentLines(op.text));
    else return { error: 'changed' };
    return { text: lines.join(eol) };
  }

  const api = { parse, inline, editComment, commentLines };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EGMMarkdown = api;
}(typeof window !== 'undefined' ? window : globalThis));
