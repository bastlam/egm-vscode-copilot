// A colleague's opinion: during a question of the Elephant, a short Markdown document that lets
// someone who has not followed the study answer it. An agent (same CLI as the action, read-only,
// one call) writes the context; this file puts the question and its options in word for word,
// removes the excerpts that are not in the files and says which sources it cannot find.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readEvents } from '../history.cjs';
import markdown from '../media/markdown.js';
import { runCopilot, goldfishFlagsFor, forgetCopilotSession, copilotSessionsDir, goldfishCopilotHome } from './copilot.ts';
import type { Engine } from './copilot.ts';
import { CODEX_SHELL } from './protocol.ts';
import { helperContext } from './helper.ts';
import type { HelperContext } from './helper.ts';

/** The document's own words, in the languages an action can work in. */
interface Words {
  title: string; intro: string; notShared: string; project: string; question: string; facts: string;
  options: string; option: string; change: string; excerpts: string; source: string; unknown: string;
  answer: string; fields: string[];
  /** When the reader settles points (review findings) rather than the question itself. */
  subject: string; points: string; others: string; origin: string; decision: string;
}
const WORDS: Record<string, Words> = {
  English: {
    title: 'Your opinion on a question', intro: 'Prepared by an agent from the project’s files, then read over by the person who sends it to you.',
    notShared: 'Not in the shared repository yet, or changed since', project: 'The project and the study', question: 'The question, word for word',
    facts: 'What to know before answering', options: 'What each option means here', option: 'Option', change: 'Changing your mind later',
    excerpts: 'Useful excerpts', source: 'Source', unknown: 'What we do not know', answer: 'Your answer',
    fields: ['Your choice', 'Why', 'Conditions, or points to check', 'Name and date'],
    subject: 'What you are asked to settle', points: 'The points, one by one', others: 'Other points still open',
    origin: 'Where this comes from: the question asked by the tool', decision: 'Your decision',
  },
  French: {
    title: 'Votre avis sur une question', intro: 'Préparé par un agent à partir des fichiers du projet, puis relu par la personne qui vous l’envoie.',
    notShared: 'Pas encore dans le dépôt partagé, ou modifié depuis', project: 'Le projet et l’étude', question: 'La question, mot pour mot',
    facts: 'Ce qu’il faut savoir pour répondre', options: 'Ce que chaque option implique ici', option: 'Option', change: 'Revenir sur ce choix plus tard',
    excerpts: 'Extraits utiles', source: 'Source', unknown: 'Ce qu’on ne sait pas', answer: 'Votre réponse',
    fields: ['Votre choix', 'Pourquoi', 'Conditions ou points à vérifier', 'Nom et date'],
    subject: 'Ce qu’on vous demande de trancher', points: 'Les points, un par un', others: 'Autres points encore ouverts',
    origin: 'D’où vient cette demande : la question posée par l’outil', decision: 'Votre décision',
  },
  Spanish: {
    title: 'Su opinión sobre una pregunta', intro: 'Preparado por un agente a partir de los archivos del proyecto y releído por la persona que se lo envía.',
    notShared: 'Aún no está en el repositorio compartido, o ha cambiado desde entonces', project: 'El proyecto y el estudio', question: 'La pregunta, palabra por palabra',
    facts: 'Lo que hay que saber para responder', options: 'Lo que implica aquí cada opción', option: 'Opción', change: 'Cambiar de decisión más adelante',
    excerpts: 'Extractos útiles', source: 'Fuente', unknown: 'Lo que no sabemos', answer: 'Su respuesta',
    fields: ['Su elección', 'Por qué', 'Condiciones o puntos por comprobar', 'Nombre y fecha'],
    subject: 'Lo que se le pide decidir', points: 'Los puntos, uno por uno', others: 'Otros puntos aún abiertos',
    origin: 'De dónde viene esta petición: la pregunta de la herramienta', decision: 'Su decisión',
  },
  German: {
    title: 'Ihre Meinung zu einer Frage', intro: 'Von einem Agenten aus den Projektdateien erstellt und von der Person gelesen, die es Ihnen schickt.',
    notShared: 'Noch nicht im gemeinsamen Repository oder seitdem geändert', project: 'Das Projekt und die Studie', question: 'Die Frage im Wortlaut',
    facts: 'Was man für die Antwort wissen muss', options: 'Was jede Option hier bedeutet', option: 'Option', change: 'Die Entscheidung später ändern',
    excerpts: 'Nützliche Auszüge', source: 'Quelle', unknown: 'Was wir nicht wissen', answer: 'Ihre Antwort',
    fields: ['Ihre Wahl', 'Warum', 'Bedingungen oder zu prüfende Punkte', 'Name und Datum'],
    subject: 'Was Sie entscheiden sollen', points: 'Die Punkte im Einzelnen', others: 'Weitere offene Punkte',
    origin: 'Woher diese Anfrage kommt: die Frage des Werkzeugs', decision: 'Ihre Entscheidung',
  },
  Italian: {
    title: 'La sua opinione su una domanda', intro: 'Preparato da un agente a partire dai file del progetto e riletto dalla persona che glielo invia.',
    notShared: 'Non ancora nel repository condiviso, o modificato da allora', project: 'Il progetto e lo studio', question: 'La domanda, parola per parola',
    facts: 'Cosa sapere per rispondere', options: 'Cosa comporta qui ogni opzione', option: 'Opzione', change: 'Cambiare idea più avanti',
    excerpts: 'Estratti utili', source: 'Fonte', unknown: 'Cosa non sappiamo', answer: 'La sua risposta',
    fields: ['La sua scelta', 'Perché', 'Condizioni o punti da verificare', 'Nome e data'],
    subject: 'Che cosa le si chiede di decidere', points: 'I punti, uno per uno', others: 'Altri punti ancora aperti',
    origin: 'Da dove viene la richiesta: la domanda dello strumento', decision: 'La sua decisione',
  },
  Portuguese: {
    title: 'A sua opinião sobre uma pergunta', intro: 'Preparado por um agente a partir dos ficheiros do projeto e relido pela pessoa que lho envia.',
    notShared: 'Ainda não está no repositório partilhado, ou foi alterado entretanto', project: 'O projeto e o estudo', question: 'A pergunta, palavra por palavra',
    facts: 'O que é preciso saber para responder', options: 'O que cada opção implica aqui', option: 'Opção', change: 'Mudar de decisão mais tarde',
    excerpts: 'Excertos úteis', source: 'Fonte', unknown: 'O que não sabemos', answer: 'A sua resposta',
    fields: ['A sua escolha', 'Porquê', 'Condições ou pontos a verificar', 'Nome e data'],
    subject: 'O que lhe pedimos que decida', points: 'Os pontos, um a um', others: 'Outros pontos ainda em aberto',
    origin: 'De onde vem este pedido: a pergunta da ferramenta', decision: 'A sua decisão',
  },
};
const wordsOf = (language: string): Words => WORDS[language] ?? WORDS.English;

/** Every heading and field of the part to fill in, in every language (media/markdown.js reads them). */
export const answerWords = Object.values(WORDS).map((w) => ({ heading: w.answer, labels: [...w.fields, w.decision] }));

/** Heading of the part the colleague fills in: what comes after it is their answer. */
export const answerHeading = (language: string): string => wordsOf(language).answer;

/** What the reader should be told about a document: excerpts removed, sources not found. */
export interface OpinionChecks {
  /** Excerpts taken out: their text is not in the file they name. */
  removed: number;
  /** Sources whose file, or section in the file, cannot be found. */
  missing: string[];
}

/** The questions already answered in this action, latest last (within a size). */
function decisions(runDir: string): string {
  const events: Record<string, any>[] = readEvents(runDir);
  const lines: string[] = [];
  let asked = '';
  for (const e of events) {
    if (e.type === 'gate') asked = String(e.gate?.question ?? '');
    else if (e.type === 'question') asked = String(e.question ?? '');
    else if (e.type === 'answer' && asked) lines.push(`- Question: ${asked}\n  Answer: ${String(e.answer ?? '')}`);
  }
  const text = lines.join('\n');
  return text.length > 8000 ? `…${text.slice(-8000)}` : text;
}

/** The file inside the project a source names, or undefined. */
function projectFile(project: string, name: string): string | undefined {
  const file = resolve(project, name.trim().replace(/^`|`$/g, ''));
  const rel = relative(project, file);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return undefined;
  return existsSync(file) && statSync(file).isFile() ? file : undefined;
}

/**
 * Those of `files` (paths in the project) the reader would not find as they are in the shared
 * repository: absent from the upstream branch, or different there. Empty outside git.
 */
export function notShared(project: string, files: string[]): string[] {
  const git = (...args: string[]): string => execFileSync('git', ['-C', project, ...args], { encoding: 'utf8', timeout: 10_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const ok = (...args: string[]): boolean => { try { git(...args); return true; } catch { return false; } };
  if (!ok('rev-parse', '--git-dir')) return [];
  const ref = ['@{upstream}', 'origin/HEAD'].find((r) => ok('rev-parse', '--verify', '--quiet', r));
  if (!ref) return files;
  return files.filter((file) => {
    const path = file.replace(/\\/g, '/');
    return !ok('cat-file', '-e', `${ref}:./${path}`) || !ok('diff', '--quiet', ref, '--', path);
  });
}

/** The agent's instructions: what bears on the choice, sourced, with nothing decided for the reader. */
export function opinionPrompt(ctx: HelperContext, o: { note?: string; language: string; decided?: string; local?: string[]; egmRoot?: string; codexProject?: string }): string {
  const list = (items: string[]): string => (items.length ? items.map((item) => `- ${item}`).join('\n') : '- (none)');
  return [
    'You prepare a short document that lets someone outside this work settle what is asked of them.',
    'The person running an EGM workflow was asked the question below by the lead agent (the Elephant)',
    'and is not the right one to answer it. They will send your document to a colleague who knows the',
    'subject but has not followed the study.',
    '',
    '# The question (put into the document by a program, word for word)',
    '',
    ctx.question || '(none)',
    ...(ctx.options ? ['', ...ctx.options.map((option, i) => `${i + 1}. ${option}`)] : ['', '(open question: no options)']),
    '',
    "# The Elephant's message around it",
    '',
    ctx.leadText || '(none)',
    '',
    '# Who it is for, and what the person wants to add',
    '',
    o.note?.trim() || '(nothing said)',
    '',
    '# First: what the reader has to settle',
    '',
    'What the person wants to add, just above, comes before the question. Pick one form:',
    '',
    '- POINTS: the person names points to settle (« the major points »...), or the question only asks',
    '  how to go on after a step (next step, update the document, pause) while a report lists',
    '  findings. The reader does not run the workflow: whether to go on or pause is not their',
    '  business, the findings are. The document states them one by one.',
    '- CHOICE: the question itself is about the subject (a technology, a scope, a behaviour).',
    '',
    'In the POINTS form, take the points from the report the question names, else from the latest one:',
    'every one the person designates (the severity or the numbers they give), none left out. When they',
    'designate none: the blockers and majors, or all of them when there are neither. A comment',
    '`<!-- ... -->` under a finding is the person\'s decision on it: a point settled that way is not',
    'asked again, but say so when it bears on another. Undecided points of the same severity in the',
    'earlier reports go to OTHERS.',
    '',
    '# Already decided by the person in this action',
    '',
    o.decided || '(nothing yet)',
    '',
    '# Files',
    '',
    `Action: ${ctx.workflow || '(unknown)'}, about: ${ctx.args || '(nothing named)'}`,
    'Documents this action wrote:',
    list(ctx.deliverables),
    'Reviewers\' reports of this action:',
    list(ctx.reports),
    ...(o.local?.length ? ['The reader CANNOT open these (they are only on the person\'s computer):', list(o.local)] : []),
    'Read the documents above that bear on the question in full, then the code or configuration that does.',
    ...(o.egmRoot ? [`The workflow's own steps are in ${o.egmRoot.replace(/\\/g, '/')}/skills/${ctx.workflow || '<workflow>'}/SKILL.md: read it only when the question is about them.`] : []),
    '',
    '# How to work: CHOICE form',
    '',
    '1. List for yourself the criteria that separate the possible answers to THIS question (for a',
    '   database: how many write at once, how many servers, who runs it, how it is backed up...).',
    '2. For each, look for what the files and the decisions above say, including when they say that',
    '   the information is missing, and including what follows from them (one server planned: a limit',
    '   on several servers weighs less).',
    '3. Write only what comes out of that. A fact that weighs the same on every answer is left out,',
    '   however important it is to the product.',
    '',
    '# How to work: POINTS form',
    '',
    '1. For each point, open the passage of the document it is about, not only the report.',
    '2. State the problem so that someone who has read neither understands it: what the document says',
    '   or lacks, and what goes wrong if nothing is done.',
    '3. Give what the reviewer recommends, named as theirs, and the possible answers, with what each',
    '   one changes. « Leave it as it is » is one of them when it is tenable.',
    '4. When a decision already taken changes the point, say how.',
    '',
    '# Rules',
    '',
    '- Read-only: never create, edit or delete a file, never run tests, a build or git, never browse',
    '  the web, never start a subagent.',
    ...(o.codexProject ? [`- ${CODEX_SHELL(o.codexProject)}`] : []),
    '- The reader is an expert of the subject: do not explain what a technology is, nor its well-known',
    '  strengths and limits. Say what it changes in this project.',
    '- The document must be understood without opening any file. Explain the study\'s own words and',
    '  EGM\'s, or do without them.',
    '- Name the source of every fact about the project right after it: [source: path | section], with',
    '  the path relative to the project and the exact title of the heading just above the text you',
    '  read (or the function\'s name in code). One source per bracket, never a line number. A decision',
    '  above has [source: decision] instead. Your own deduction has no source: word it as one.',
    '- Do not recommend an answer yourself, not even by the wording or by the room given to each.',
    '- Quotes (lines starting with "> ") are checked by a program: copy whole consecutive lines,',
    '  character for character. One that differs from its file is removed.',
    '- Never copy a password, a key, a token or personal data.',
    '- Do not repeat the question or the options.',
    `- Write in ${o.language}, plainly. CHOICE: 350 to 550 words in all, POINTS: 60 to 130 words a point; quotes not counted.`,
    '',
    '# Output',
    '',
    'Only the parts of the form you picked, each starting with its marker alone on a line, exactly as',
    'written here; no heading of your own, nothing before or after.',
    '',
    'POINTS form:',
    '',
    '[[PROJECT]]',
    '(at most 5 lines: what the product is, for whom, what document was reviewed)',
    '[[SUBJECT]]',
    '(1 to 3 lines: what the reader must decide, how many points, and in which report they are)',
    '[[POINT 1]]',
    '(first line: a short title that states the problem, alone, no number, no mark. Then 3 or 4',
    'bullets, each with a bold label: the problem; what the document says today, with its source; what',
    'the reviewer recommends, with its source; the possible answers. Then, when the wording itself is',
    'at stake, one quote of 8 lines at most with its [source: path | section] alone on the next line)',
    '[[POINT 2]]',
    '(and so on: one part for each point)',
    '[[OTHERS]]',
    '(one bullet each: the points left to OTHERS, with their source; empty when there are none)',
    '[[UNKNOWN]]',
    '(0 to 3 bullets: what is missing to settle a point; say which)',
    '',
    'CHOICE form:',
    '',
    '[[PROJECT]]',
    '(at most 5 lines: what the product is, for whom, what is being studied, why this question comes now)',
    '[[FACTS]]',
    '(3 to 6 bullets: **criterion**: the fact and its source, then what it changes between the answers)',
    ...(ctx.options ? [
      ...ctx.options.map((_, i) => `[[OPTION ${i + 1}]]`),
      '(2 or 3 bullets for each: what would have to be built, operated or accepted in this project.',
      'An option that only leaves room for another answer, such as « other », gets neither marker nor text)',
    ] : []),
    '[[CHANGE]]',
    '(1 or 2 lines: what changing the decision later would cost in this project)',
    '[[EXCERPTS]]',
    '(0 to 2 excerpts that weigh on the choice, 15 lines at most each: every line starts with "> ",',
    'then its [source: path | section] alone on the next line. Leave the part empty rather than fill it)',
    '[[UNKNOWN]]',
    '(2 to 4 bullets: what is missing that would tip the choice, and towards which answer; say so,',
    'with the source, when the study itself notes that it is missing)',
  ].join('\n');
}

/** The text compared with a file's: spaces, Markdown marks and the shape of quotes do not count. */
const plain = (text: string): string => text.replace(/[*`_]/g, '').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

// The name of a section may have brackets of its own (« [R1] Errors »).
const SOURCE = /\[source\s*:\s*((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\]/gi;

const FENCE = /^\s*```/;

/**
 * A part as the document can take it: its own titles become bold lines (a title would cut the
 * document, or pass for the answer part), and a code block left open is closed.
 */
function tidy(text: string): string {
  let code = false;
  const lines = text.trim().split('\n').map((line) => {
    if (FENCE.test(line)) code = !code;
    const h = !code && /^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
    return h ? `**${h[1].replace(/\*\*/g, '')}**` : line;
  });
  if (code) lines.push('```');
  return lines.join('\n');
}

/**
 * The agent's parts, by marker. Accepted beside the form asked for: a marker in another case, in
 * bold or as a title, with its text on the same line, and the whole answer in a code block.
 * `points` in their order; undefined when a number is missing, so that no point is lost unseen.
 */
function opinionParts(raw: string): { parts: Map<string, string>; points: string[] } | undefined {
  let text = raw.replace(/\r\n?/g, '\n');
  const MARK = /^[ \t#*]*\[\[[ \t]*(PROJECT|SUBJECT|POINT[ \t]*\d+|OTHERS|FACTS|OPTION[ \t]*\d+|CHANGE|EXCERPTS|UNKNOWN)[ \t]*\]\][ \t*:]*(.*)$/gim;
  const wrapped = /^[\s\S]*?\[\[/.exec(text)?.[0].split('\n').filter((line) => FENCE.test(line)).length ?? 0;
  if (wrapped % 2) text = text.replace(/\n\s*```\s*$/, '');
  const marks: { name: string; from: number; at: number }[] = [];
  for (const m of text.matchAll(MARK)) {
    const name = m[1].toUpperCase().replace(/[ \t]*(\d+)$/, (_, n) => ` ${Number(n)}`);
    // « [[POINT 1]] depends on... » in a later part speaks of the point: it does not start it.
    if (m[2].trim() && marks.some((mark) => mark.name === name)) continue;
    marks.push({ name, at: m.index, from: m.index + m[0].length - m[2].length });
  }
  // Written twice (a draft, then the answer): the last one.
  const start = marks.findLastIndex((mark) => mark.name === 'PROJECT');
  const kept = marks.slice(Math.max(0, start));
  const parts = new Map<string, string>();
  kept.forEach((mark, i) => {
    const part = tidy(text.slice(mark.from, kept[i + 1]?.at ?? text.length));
    parts.set(mark.name, [parts.get(mark.name), part].filter(Boolean).join('\n\n'));
  });
  const numbers = [...parts.keys()].filter((name) => name.startsWith('POINT ')).map((name) => Number(name.slice(6))).sort((a, b) => a - b);
  if (numbers.some((n, i) => n !== i + 1)) return undefined;
  return { parts, points: numbers.map((n) => parts.get(`POINT ${n}`)!) };
}

/**
 * True when `text` (made plain) has the section a source names: its title, cut short with « … » or
 * not, or several of them (« Goals / Corpus »), each found.
 */
function hasSection(text: string, section: string): boolean {
  const has = (title: string): boolean => {
    const wanted = plain(title.replace(/\s*(?:…|\.\.\.)\s*$/, '')).trim();
    return !!wanted && text.includes(wanted);
  };
  return has(section) || section.split(/\s+\/\s+|\s*;\s+/).every(has);
}

/**
 * True when the viewer reads the document as it was meant: every point is a question with its
 * title, its text and its two fields, and the name comes last (media/markdown.js, the same code).
 */
export function opinionReadable(text: string, points: number): boolean {
  const kinds = markdown.readAnswers(text)?.fields.map((field: { kind: string }) => field.kind).join(' ');
  const wanted = points ? `${'answer why '.repeat(points)}name` : 'answer why check name';
  const { questions } = markdown.readQuestions(text);
  return kinds === wanted && questions.length === points && questions.every((q: any) => q.twin && q.name && q.detail);
}

/**
 * The document to send, from the agent's parts: the question and the options as the Elephant asked
 * them, excerpts and sources checked against the project's files. Undefined when the agent's
 * answer has not the parts asked for, or when the viewer would not read every question back.
 */
export function opinionDocument(raw: string, ctx: HelperContext, o: { project: string; language: string; date?: string }): { text: string; checks: OpinionChecks } | undefined {
  const w = wordsOf(o.language);
  const found = opinionParts(raw);
  if (!found) return undefined;
  const { parts, points } = found;
  const titleOf = (text: string): string => text.split('\n')[0].replace(/^[#>*\-\s]+|[*\s]+$/g, '').replace(SOURCE, '').replace(/^\d+[.)]\s*/, '').trim();
  if (points.some((text) => !titleOf(text))) return undefined;
  if (!parts.get('PROJECT') || !(points.length || parts.get('FACTS'))) return undefined;

  const cited = new Set<string>();
  const missing = new Set<string>();
  const contents = new Map<string, string | undefined>();
  const read = (name: string): string | undefined => {
    if (!contents.has(name)) {
      const file = projectFile(o.project, name);
      contents.set(name, file ? plain(readFileSync(file, 'utf8')) : undefined);
    }
    return contents.get(name);
  };
  /** A source as shown, after a look at the file it names; a decision needs none. */
  const shown = (source: string): string => {
    const [name, ...rest] = source.split('|').map((s) => s.trim().replace(/^`([^`]*)`$/, '$1'));
    if (/^decision$/i.test(name)) return '';
    const path = name.replace(/\\/g, '/');
    const section = rest.join(' | ').replace(/^#+\s*/, '');
    const text = read(path);
    const label = section ? `${path}, ${section}` : path;
    if (text === undefined || (section && !hasSection(text, section))) missing.add(label);
    if (text !== undefined) cited.add(relative(o.project, projectFile(o.project, path)!).replace(/\\/g, '/'));
    return label;
  };
  const sourced = (text = ''): string => text.replace(SOURCE, (_, source) => { const s = shown(source); return s ? ` (${s})` : ''; }).replace(/(\S)[ \t]{2,}\(/g, '$1 (').replace(/[ \t]+([.,;)](?=\s|$)|$)/gm, '$1');

  // Quotes: each with the source under it; kept only when the file has it.
  let removed = 0;
  const QUOTE = /((?:^>.*(?:\n|$))+)\s*(?:\[source\s*:\s*((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\])?/gim;
  const checked = (block: string, source = ''): string => {
    const quote = block.trimEnd();
    const body = plain(quote.split('\n').map((line) => line.replace(/^>[ \t]?/, '')).join('\n'));
    if (!body) return '';
    const name = source.split('|')[0].trim().replace(/^`|`$/g, '').replace(/\\/g, '/');
    if (!name || !read(name)?.includes(body)) { removed += 1; return ''; }
    return `${quote}\n\n${w.source} : ${shown(source)}`;
  };
  const excerpts = [...(parts.get('EXCERPTS') ?? '').matchAll(QUOTE)].map((m) => checked(m[1], m[2])).filter(Boolean);

  // A point: its title on the first line, then its text, whose quotes are checked too.
  const stated = points.map((text, i) => {
    const [, ...rest] = text.split('\n');
    const title = titleOf(text);
    const body = rest.join('\n').replace(QUOTE, (_, block, source) => { const q = checked(block, source); return q ? `\n${q}\n` : ''; });
    return { title: `${i + 1}. ${title}`, text: sourced(body).replace(/\n{3,}/g, '\n\n').trim() };
  });

  const options = ctx.options?.flatMap((option, i) => {
    const text = parts.get(`OPTION ${i + 1}`);
    return text ? [`### ${w.option} ${i + 1}\n\n> ${option}\n\n${sourced(text)}`] : [];
  }) ?? [];
  // An open question may lean on the message around it: shown whole when it is short enough.
  const question = ctx.options || ctx.leadText.length > 2500 || !ctx.leadText.includes(ctx.question) ? ctx.question : ctx.leadText;
  const asked = question.split('\n').map((line) => `> ${line}`.trimEnd()).join('\n');
  const part = (heading: string, text: string): string[] => (text ? [`## ${heading}`, text] : []);
  const body = stated.length ? [
    // Points to settle: they are the subject; the step's question only says where they come from.
    ...part(w.project, sourced(parts.get('PROJECT'))),
    ...part(w.subject, sourced(parts.get('SUBJECT'))),
    ...part(w.points, stated.map((p) => `### ${p.title}\n\n${p.text}`.trim()).join('\n\n')),
    ...part(w.others, sourced(parts.get('OTHERS')).split('\n').filter((line) => line.trim()).map((line) => (/^\s*[-*] /.test(line) ? line : `- ${line.trim()}`)).join('\n')),
    ...part(w.unknown, sourced(parts.get('UNKNOWN'))),
    `## ${w.origin}`, asked,
    `## ${w.answer}`, stated.map((p) => `### ${p.title}\n\n- **${w.decision}** : \n- **${w.fields[1]}** : `).join('\n\n'),
    `- **${w.fields[3]}** : `,
  ] : [
    ...part(w.project, sourced(parts.get('PROJECT'))),
    `## ${w.question}`, asked,
    ...(ctx.options ? [ctx.options.map((option, i) => `${i + 1}. ${option}`).join('\n')] : []),
    ...part(w.facts, sourced(parts.get('FACTS'))),
    ...part(w.options, options.join('\n\n')),
    ...part(w.change, sourced(parts.get('CHANGE'))),
    ...part(w.excerpts, excerpts.join('\n\n')),
    ...part(w.unknown, sourced(parts.get('UNKNOWN'))),
    `## ${w.answer}`, w.fields.map((field) => `- **${field}** : `).join('\n'),
  ];
  const local = notShared(o.project, [...cited]);
  const head = [`# ${w.title}`, `_${[o.date, w.intro].filter(Boolean).join(' · ')}_`, ...(local.length ? [`_${w.notShared} : ${local.map((f) => `\`${f}\``).join(', ')}_`] : [])];
  const text = `${[...head, ...body].join('\n\n').trim()}\n`;
  return opinionReadable(text, stated.length) ? { text, checks: { removed, missing: [...missing] } } : undefined;
}

export interface OpinionAsk {
  engine?: Engine;
  project: string;
  runDir: string;
  model: string;
  effort?: string;
  language: string;
  /** Who it is for, what to insist on. */
  note?: string;
  readDirs?: string[];
  timeoutMs: number;
  signal?: AbortSignal;
  bin?: string;
  binArgs?: string[];
}

export interface OpinionReply {
  file?: string;
  checks?: OpinionChecks;
  /** `parts`: the answer cannot make a complete document; `raw` is the file it is kept in. */
  error?: string;
  raw?: string;
  stopped?: boolean;
}

const slug = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '') || 'question';

/** Prepares the document for the question asked now, in the run's `opinions/` folder (one call). */
export async function askOpinion(o: OpinionAsk): Promise<OpinionReply> {
  const engine = o.engine ?? 'copilot';
  const ctx = helperContext(o.runDir, o.project);
  // The target (a review's document, a draft's brief) is not one the action wrote.
  const target = ctx.args && ctx.args.length < 400 && projectFile(o.project, ctx.args) ? [ctx.args] : [];
  const local = notShared(o.project, [...new Set([...target, ...ctx.deliverables])].filter((f) => projectFile(o.project, f)));
  const prompt = opinionPrompt(ctx, { note: o.note, language: o.language, decided: decisions(o.runDir), local, egmRoot: o.readDirs?.[0], ...(engine === 'codex' ? { codexProject: o.project } : {}) });
  const home = engine === 'copilot' ? goldfishCopilotHome() : undefined;
  const sessionId = engine === 'codex' ? undefined : randomUUID();
  const result = await runCopilot({
    engine, prompt, cwd: o.project, model: o.model, effort: o.effort, bin: o.bin, binArgs: o.binArgs,
    flags: goldfishFlagsFor(engine, o.readDirs), timeoutMs: o.timeoutMs, signal: o.signal, home, ...(sessionId ? { sessionId } : {}),
  });
  if (sessionId && home) forgetCopilotSession(sessionId, copilotSessionsDir(home));
  if (o.signal?.aborted) return { stopped: true };
  if (result.timedOut) return { error: 'timeout' };
  if (result.code !== 0) return { error: result.stderr.trim().split('\n').filter(Boolean).pop()?.slice(0, 200) || `exit code ${result.code}` };
  const made = opinionDocument(result.stdout, ctx, { project: o.project, language: o.language, date: new Date().toISOString().slice(0, 10) });
  const dir = join(o.runDir, 'opinions');
  mkdirSync(dir, { recursive: true });
  if (!made) {
    // Kept for a look at what the agent wrote (it is in the action's archive); not a document.
    const kept = join(dir, 'rejected-answer.txt');
    writeFileSync(kept, result.stdout);
    return { error: 'parts', raw: kept };
  }
  const number = String(Math.max(0, ...readdirSync(dir).map((name) => (/^\d+\.json$/.test(name) ? parseInt(name, 10) : 0))) + 1).padStart(2, '0');
  const file = join(dir, `${number}-${slug(ctx.question)}.md`);
  writeFileSync(file, made.text);
  // Beside it, what the panel shows again after a resume: people answer days later.
  writeFileSync(join(dir, `${number}.json`), `${JSON.stringify({ file: relative(dir, file), question: ctx.question, note: o.note?.trim() || undefined, checks: made.checks }, null, 2)}\n`);
  return { file, checks: made.checks };
}

/** The latest document prepared for the question asked now, when there is one. */
export function lastOpinion(runDir: string, project: string): { file: string; checks: OpinionChecks } | undefined {
  const dir = join(runDir, 'opinions');
  if (!existsSync(dir)) return undefined;
  const { question } = helperContext(runDir, project);
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort().reverse()) {
    try {
      const saved = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      const file = join(dir, saved.file);
      // Not a reply received (restore.cjs, saveReceivedOpinion): it answers the document, it is not it.
      if (!saved.received && saved.question === question && existsSync(file)) return { file, checks: { removed: saved.checks?.removed ?? 0, missing: saved.checks?.missing ?? [] } };
    } catch { /* unreadable: the one before */ }
  }
  return undefined;
}
