// Small, safe Markdown reader for Goldfish reports: returns plain data the panel turns into DOM
// with textContent (never innerHTML). Handles headings, lists, quotes, code blocks, tables,
// paragraphs and inline **bold**, *italic*, `code` and [links](...) (link text only).
(function (root) {
  'use strict';

  /** Inline spans: [{ t: 'text' | 'b' | 'i' | 'code', v }]. */
  function inline(text) {
    const spans = [];
    const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\([^)]*\)/g;
    let last = 0;
    for (const m of text.matchAll(pattern)) {
      if (m.index > last) spans.push({ t: 'text', v: text.slice(last, m.index) });
      if (m[1] !== undefined) spans.push({ t: 'code', v: m[1] });
      else if (m[2] !== undefined || m[3] !== undefined) spans.push({ t: 'b', v: m[2] ?? m[3] });
      else if (m[4] !== undefined || m[5] !== undefined) spans.push({ t: 'i', v: m[4] ?? m[5] });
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

  /** Spans may also be { t: 'br' } (line break inside a list item). Blocks: h (level, spans), p (spans), ul / ol (items: spans[]), quote (spans), code (text), table (rows). */
  function parse(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let paragraph = [];
    const closeLists = () => { for (const block of blocks) delete block.open; };
    const flush = () => {
      if (paragraph.length) blocks.push({ type: 'p', spans: inline(paragraph.join(' ')) });
      paragraph = [];
    };
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        flush();
        closeLists();
        const code = [];
        for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) code.push(lines[i]);
        blocks.push({ type: 'code', text: code.join('\n') });
        continue;
      }
      const heading = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        flush();
        closeLists();
        blocks.push({ type: 'h', level: heading[1].length, spans: inline(heading[2]) });
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && TABLE_RULE.test(lines[i + 1] ?? '')) {
        flush();
        const rows = [cells(line)];
        for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i += 1) rows.push(cells(lines[i]));
        i -= 1;
        blocks.push({ type: 'table', rows });
        continue;
      }
      const item = LIST.exec(line);
      if (item) {
        flush();
        const type = /^\s*\d/.test(line) ? 'ol' : 'ul';
        const previous = blocks[blocks.length - 1];
        if (previous && previous.type === type && previous.open) previous.items.push(inline(item[1]));
        else {
          closeLists();
          blocks.push({ type, items: [inline(item[1])], open: true });
        }
        continue;
      }
      const quote = /^\s*>\s?(.*)$/.exec(line);
      if (quote) {
        flush();
        closeLists();
        blocks.push({ type: 'quote', spans: inline(quote[1]) });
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
        continue;
      }
      if (previous && previous.open) delete previous.open;
      paragraph.push(line.trim());
    }
    flush();
    for (const block of blocks) delete block.open;
    return blocks;
  }

  const api = { parse, inline };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EGMMarkdown = api;
}(typeof window !== 'undefined' ? window : globalThis));
