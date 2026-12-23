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
      const heading = /^\s*(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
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

  /**
   * The answer part of a document prepared for someone's opinion (engine/opinion.ts, WORDS): its
   * heading and its field labels, in every language a document is written in.
   */
  const ANSWER_HEADINGS = ['Your answer', 'Votre réponse', 'Su respuesta', 'Ihre Antwort', 'La sua risposta', 'A sua resposta'];
  const ANSWER_LABELS = {
    answer: ['Your choice', 'Your decision', 'Votre choix', 'Votre décision', 'Su elección', 'Su decisión', 'Ihre Wahl', 'Ihre Entscheidung', 'La sua scelta', 'La sua decisione', 'A sua escolha', 'A sua decisão'],
    why: ['Why', 'Pourquoi', 'Por qué', 'Warum', 'Perché', 'Porquê'],
    check: ['Conditions, or points to check', 'Conditions ou points à vérifier', 'Condiciones o puntos por comprobar', 'Bedingungen oder zu prüfende Punkte', 'Condizioni o punti da verificare', 'Condições ou pontos a verificar'],
    name: ['Name and date', 'Nom et date', 'Nombre y fecha', 'Name und Datum', 'Nome e data', 'Nome e data'],
  };
  /** The languages of the lists above, in their order (`answer` has two labels for each). */
  const ANSWER_LANGUAGES = ['English', 'French', 'Spanish', 'German', 'Italian', 'Portuguese'];
  const labelKey = (text) => String(text).replace(/[*_#]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  const HEADING_KEYS = new Set(ANSWER_HEADINGS.map(labelKey));
  const LABEL_KINDS = new Map(Object.entries(ANSWER_LABELS).flatMap(([kind, labels]) => labels.map((label) => [labelKey(label), kind])));

  /** `- **Label** : value`, also as other editors rewrite it: { prefix, label, kind, value }, or null. */
  function answerField(line) {
    const colon = line.indexOf(':');
    if (colon < 0 || /^\s{2,}/.test(line)) return null;
    const before = line.slice(0, colon).replace(/^\s*[-*+•]\s+/, '');
    const kind = LABEL_KINDS.get(labelKey(before));
    if (!kind) return null;
    // « **Label :** value »: the bold closes after the colon.
    const closing = (before.split('**').length % 2 === 0 && /^\s*\*\*/.exec(line.slice(colon + 1))?.[0]) || '';
    const prefix = line.slice(0, colon + 1) + closing;
    return { prefix, label: before.replace(/\*\*|__/g, '').trim(), kind, value: line.slice(prefix.length).trim() };
  }

  /**
   * What someone answered in such a document: { heading, end, fields, loose }, or null when it has
   * no field left to read. `heading` and `end`: the part's first and last source lines. Each
   * field: { point, label, kind, value, start, end }, `point` being the title above it (« 1. … »,
   * empty for the choice form and for the name). An answer may run over several lines, up to the
   * next field or title. `loose`: lines of the part that belong to no field, [{ start, end }].
   */
  function readAnswers(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const all = titles(lines);
    const part = all.findLast((h) => HEADING_KEYS.has(labelKey(h.text)));
    if (!part) return null;
    const { line: heading, level } = part;
    const titleAt = new Map(all.map((h) => [h.line, h]));
    const fields = [];
    const loose = [];
    let point = '';
    let open = null;
    let end = lines.length - 1;
    for (let i = heading + 1; i < lines.length; i += 1) {
      const h = titleAt.get(i);
      if (h && h.level <= level) { end = i - 1; break; }
      if (h) {
        point = h.text.replace(/\*\*/g, '').trim();
        open = null;
        continue;
      }
      const field = answerField(lines[i]);
      if (field) {
        open = { point: field.kind === 'name' ? '' : point, label: field.label, kind: field.kind, lines: [field.value], start: i, end: i };
        fields.push(open);
      } else if (open) {
        open.lines.push(lines[i].replace(/^ {1,2}/, '').trimEnd());
        if (lines[i].trim()) open.end = i;
      } else if (lines[i].trim()) {
        const last = loose.at(-1);
        if (last && last.end === i - 1) last.end = i;
        else loose.push({ start: i, end: i });
      }
    }
    if (!fields.length) return null;
    return { heading, end, loose, fields: fields.map(({ lines: value, ...field }) => ({ ...field, value: value.join('\n').trim() })) };
  }

  const FENCE = /^\s*```/;
  /** Lines with their code block closed when it was left open: it would swallow what follows. */
  const closed = (lines) => (lines.filter((line) => FENCE.test(line)).length % 2 ? [...lines, '```'] : lines);

  /** An answer as typed, given as readAnswers reads it once written. */
  function answerText(value) {
    return closed(String(value ?? '').replace(/\r\n?/g, '\n').split('\n').map((line) => line.trimEnd()).join('\n').trim().split('\n')).join('\n');
  }

  /** True for a line every document of this kind has: the answer part's heading, or a field. */
  function answerLine(line) {
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    return h ? HEADING_KEYS.has(labelKey(h[1])) : !!answerField(line);
  }

  /**
   * Writes answers into the document: `changes` is [{ index, was, value }], `index` in the fields
   * of readAnswers and `was` the value the panel showed. Returns { text }, or { error: 'changed' }
   * when one of these fields reads otherwise now. Nothing else in the file is touched.
   */
  function fillAnswers(markdown, changes) {
    const source = String(markdown ?? '');
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    const lines = source.replace(/\r\n?/g, '\n').split('\n');
    const form = readAnswers(source);
    const list = [...(Array.isArray(changes) ? changes : [])].sort((a, b) => b.index - a.index);
    if (!form || !list.length) return { error: 'changed' };
    for (const change of list) {
      const field = form.fields[change?.index];
      if (!field || field.value !== change.was || typeof change.value !== 'string') return { error: 'changed' };
      const { prefix } = answerField(lines[field.start]);
      const value = answerText(change.value).split('\n');
      // A code block starts on a line of its own, else only its closing line would read as one.
      const [first, ...rest] = FENCE.test(value[0]) ? ['', ...value] : value;
      // The lines after the first are indented: they stay in the list item, and never read as a field.
      lines.splice(field.start, field.end - field.start + 1, `${prefix} ${first}`, ...rest.map((line) => (line ? `  ${line}` : '')));
    }
    return { text: lines.join(eol) };
  }

  /**
   * The titles of a text, those shown in code blocks left out: [{ line, level, text }]. A block
   * without its closing line before the next answer field is no block: it hides nothing.
   */
  function titles(lines) {
    const found = [];
    let codeEnd = -1;
    lines.forEach((line, i) => {
      if (i <= codeEnd) return;
      if (FENCE.test(line)) {
        const next = lines.findIndex((other, k) => k > i && (FENCE.test(other) || answerField(other)));
        if (next > 0 && FENCE.test(lines[next])) codeEnd = next;
        return;
      }
      const h = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line); // « C# » keeps its sign
      if (h) found.push({ line: i, level: h[1].length, text: h[2] });
    });
    return found;
  }
  const lastFull = (lines, from, to) => { let end = to; while (end > from && !lines[end].trim()) end -= 1; return end; };

  /**
   * The questions of an opinion document: the titles of its answer part, each with its text. The
   * text is under the same title higher in the document when there is one (« The points, one by
   * one »), else under the title itself, before its fields. Returns { heading, level, language,
   * end, tail, questions }, `heading` -1 without an answer part; `tail`: the line the name field
   * starts at, or one past the part's last line, where a new question goes. Each question:
   * { title, number, name, detail, source, start, end, text: [from, to], twin }, lines 0-based;
   * `source` is what it reads now, for editQuestion to compare.
   */
  function readQuestions(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const all = titles(lines);
    const at = all.findLastIndex((h) => HEADING_KEYS.has(labelKey(h.text)));
    if (at < 0) return { heading: -1, level: 2, language: undefined, end: lines.length - 1, tail: lines.length, questions: [] };
    const { line: heading, level, text: headingText } = all[at];
    const after = all.slice(at + 1).find((h) => h.level <= level);
    const end = lastFull(lines, heading, after ? after.line - 1 : lines.length - 1);
    let tail = end + 1;
    for (let i = heading + 1; i <= end; i += 1) if (answerField(lines[i])?.kind === 'name') { tail = i; break; }
    const inside = all.filter((h) => h.line > heading && h.line <= end);
    const questions = inside.map((h, i) => {
      let last = (inside[i + 1]?.line ?? end + 1) - 1;
      if (tail > h.line && tail <= last) last = tail - 1;
      last = lastFull(lines, h.line, last);
      const [, number, name] = /^(?:(\d+)[.)]\s+)?(.*)$/.exec(h.text);
      let above = null;
      const j = all.findIndex((other) => other.line < heading && labelKey(other.text) === labelKey(h.text));
      if (j >= 0) {
        const next = all.slice(j + 1).find((other) => other.level <= all[j].level);
        above = { start: all[j].line, end: lastFull(lines, all[j].line, next.line - 1), level: all[j].level };
      }
      let first = h.line + 1;
      while (first <= last && !answerField(lines[first])) first += 1;
      const text = above ? [above.start + 1, above.end] : [h.line + 1, first - 1];
      const detail = lines.slice(text[0], text[1] + 1).join('\n').trim();
      return { title: h.text, number: Number(number) || 0, name, detail, source: `${h.text}\n${detail}`, start: h.line, end: last, text, twin: above };
    });
    const language = ANSWER_LANGUAGES[ANSWER_HEADINGS.findIndex((text) => labelKey(text) === labelKey(headingText))];
    return { heading, level, language, end, tail, questions };
  }

  /**
   * The context of a questionnaire: all that is written between its title and its answer part.
   * Returns { from, to, text }, the lines 0-based (`to` < `from` when nothing is written).
   */
  function readContext(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const { heading } = readQuestions(markdown);
    const first = titles(lines)[0];
    const named = first && first.level === 1 && first.line !== heading && !lines.slice(0, first.line).some((line) => line.trim());
    const from = named ? first.line + 1 : 0;
    const to = (heading < 0 ? lines.length : heading) - 1;
    return { from, to, text: lines.slice(from, to + 1).join('\n').trim() };
  }

  /** Heading of what the person adds to a document prepared by the dunce, in the languages above. */
  const NOTE_HEADINGS = ['Added information', 'Informations ajoutées', 'Información añadida', 'Ergänzende Informationen', 'Informazioni aggiunte', 'Informações adicionadas'];
  const NOTE_KEYS = new Set(NOTE_HEADINGS.map(labelKey));

  /**
   * What the person added to a prepared document: a section of its own, just before the answer
   * part, so that it is never taken for the text checked against the files. Returns { from, to, title, text },
   * the lines 0-based, heading included; without one, `from` is where it goes and `to` < `from`.
   */
  function readNote(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const { heading } = readQuestions(markdown);
    const all = titles(lines).filter((h) => h.level <= 2);
    const at = all.findIndex((h) => h.level === 2 && NOTE_KEYS.has(labelKey(h.text)) && (heading < 0 || h.line < heading));
    if (at < 0) {
      const from = heading < 0 ? lines.length : heading;
      return { from, to: from - 1, title: '', text: '' };
    }
    const { line: from, text: title } = all[at];
    const to = (all[at + 1]?.line ?? lines.length) - 1;
    return { from, to, title, text: lines.slice(from + 1, to + 1).join('\n').trim() };
  }

  /** Puts `block` in place of `count` lines at `at`, with one blank line on each side of it. */
  function place(lines, at, count, block) {
    lines.splice(at, count);
    let from = at;
    while (from > 0 && !(lines[from - 1] ?? '').trim()) from -= 1;
    let to = at;
    while (to < lines.length && !lines[to].trim()) to += 1;
    const more = to < lines.length;
    lines.splice(from, to - from, ...(from ? [''] : []), ...block, ...(block.length && more ? [''] : []), ...(more ? [] : block.length ? [''] : []));
  }

  /**
   * The text of a question as typed: a title in it would cut the document, so it becomes bold
   * (not in a code block, where « # » is a comment).
   */
  function detailLines(detail, level) {
    let code = false;
    return freeLines(detail).map((line) => {
      if (FENCE.test(line)) code = !code;
      const h = !code && /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
      const safe = h && h[1].length <= level ? `**${h[2]}**` : line.trimEnd();
      return answerField(safe) ? `  ${safe}` : safe;
    });
  }
  /** A text typed freely, by lines, its code block closed. */
  function freeLines(detail) {
    const text = String(detail ?? '').replace(/\r\n?/g, '\n').trim();
    return text ? closed(text.split('\n')) : [];
  }
  const titleText = (title) => String(title ?? '').replace(/\s+/g, ' ').replace(/^[#\s]+/, '').replace(/^\d+[.)]\s+/, '').trim();

  /**
   * Adds, changes or removes a question of an opinion document. op: { action: 'add', title,
   * detail, language } (language: of the answer part to create, when there is none);
   * { action: 'edit', index, source, title, detail }; { action: 'delete', index, source };
   * { action: 'context', source, detail } for the text before the questions (readContext), and
   * { action: 'note', source, detail, language } for the section added to a prepared one (readNote).
   * `source`: the question as readQuestions gave it. Its answer is kept by an edit, and goes with a
   * deletion. The other questions keep their numbers: the text may refer to them. Returns { text },
   * or { error: 'changed' } when the file no longer has that question as it was shown.
   */
  function editQuestion(markdown, op) {
    const original = String(markdown ?? '');
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    const lines = original.replace(/\r\n?/g, '\n').split('\n');
    const form = readQuestions(original);
    const name = titleText(op?.title);
    if (op?.action === 'context') {
      const now = readContext(original);
      if (now.text !== op.source) return { error: 'changed' };
      const block = freeLines(op.detail);
      place(lines, now.from, Math.max(0, now.to - now.from + 1), block);
      return { text: lines.join(eol) };
    }
    if (op?.action === 'note') {
      const now = readNote(original);
      if (now.text !== op.source) return { error: 'changed' };
      const block = freeLines(op.detail);
      // Its own titles stay under the section's.
      for (const h of titles(block)) if (h.level <= 2) block[h.line] = `### ${h.text}`;
      const title = now.title || NOTE_HEADINGS[Math.max(0, ANSWER_LANGUAGES.indexOf(form.language ?? op.language))];
      // Removed, then written before the answers: one written higher up moves there.
      if (now.title) place(lines, now.from, now.to - now.from + 1, []);
      if (block.length) place(lines, readNote(lines.join('\n')).from, 0, [`## ${title}`, '', ...block]);
      return { text: lines.join(eol) };
    }
    if (op?.action === 'add') {
      if (!name) return { error: 'changed' };
      const lang = Math.max(0, ANSWER_LANGUAGES.indexOf(form.language ?? op.language));
      const level = Math.min(6, form.level + 1);
      const title = `${Math.max(0, ...form.questions.map((q) => q.number)) + 1}. ${name}`;
      const fields = [`- **${ANSWER_LABELS.answer[lang * 2 + 1]}** : `, `- **${ANSWER_LABELS.why[lang]}** : `];
      const above = form.questions.findLast((q) => q.twin)?.twin;
      const detail = String(op.detail ?? '').trim() ? detailLines(op.detail, above ? above.level : 6) : [];
      const block = [`${'#'.repeat(level)} ${title}`, '', ...(detail.length && !above ? [...detail, ''] : []), ...fields];
      if (form.heading < 0) {
        place(lines, lines.length, 0, [`## ${ANSWER_HEADINGS[lang]}`, '', ...block, '', `- **${ANSWER_LABELS.name[lang]}** : `]);
      } else {
        place(lines, form.tail, 0, block);
        if (above) place(lines, above.end + 1, 0, [`${'#'.repeat(above.level)} ${title}`, ...(detail.length ? ['', ...detail] : [])]);
      }
      return { text: lines.join(eol) };
    }
    const q = form.questions[op?.index];
    if (!q || q.source !== op.source) return { error: 'changed' };
    if (op.action === 'delete') {
      place(lines, q.start, q.end - q.start + 1, []);
      if (q.twin) place(lines, q.twin.start, q.twin.end - q.twin.start + 1, []);
      return { text: lines.join(eol) };
    }
    if (op.action !== 'edit' || !name) return { error: 'changed' };
    const title = q.number ? `${q.number}. ${name}` : name;
    const retitle = (line) => { lines[line] = `${/^#+/.exec(lines[line])[0]} ${title}`; };
    retitle(q.start);
    if (q.twin) retitle(q.twin.start);
    if (String(op.detail ?? '').trim() !== q.detail) {
      const detail = String(op.detail ?? '').trim() ? detailLines(op.detail, q.twin ? q.twin.level : 6) : [];
      place(lines, q.text[0], Math.max(0, q.text[1] - q.text[0] + 1), detail);
    }
    return { text: lines.join(eol) };
  }

  /** A new document of questions, still without any: its title, and the name to fill in. */
  function newQuestions(title, language) {
    const lang = Math.max(0, ANSWER_LANGUAGES.indexOf(language));
    return `# ${titleText(title)}\n\n## ${ANSWER_HEADINGS[lang]}\n\n- **${ANSWER_LABELS.name[lang]}** : \n`;
  }

  const api = { parse, inline, editComment, commentLines, readAnswers, fillAnswers, answerText, answerLine, readQuestions, readContext, readNote, editQuestion, newQuestions };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EGMMarkdown = api;
}(typeof window !== 'undefined' ? window : globalThis));
