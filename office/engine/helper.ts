// The dunce's help: during a question of the Elephant, the person asks an agent for advice. Same
// agent CLI as the action, read-only like a Goldfish reviewer, but with a session so the person can
// ask several messages in a row (and resume the conversation at the next question).
// Study: docs/designs/egm-office-aide-etude.md.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  runCopilot, goldfishFlags, claudeGoldfishFlags, codexGoldfishFlags, forgetCopilotSession, copilotSessionsDir, goldfishCopilotHome, forgetClaudeSession, claudeConfigDir,
} from './copilot.ts';
import type { CopilotResult, Engine } from './copilot.ts';
import { LOST_SESSION } from './protocol.ts';

/** What the person sees during the question, read from the run's files. */
export interface HelperContext {
  workflow: string;
  args: string;
  /** The Elephant's question (a gate's or an open one). */
  question: string;
  /** A gate's options; absent for an open question. */
  options?: string[];
  /** The Elephant's last text (its last turn, without the gate block). */
  leadText: string;
  /** Goldfish reports of the run, relative to the project when inside it. */
  reports: string[];
  /** Deliverables the run wrote, relative to the project when inside it. */
  deliverables: string[];
}

/** The Elephant's message given whole up to this size (a long synthesis included); its end beyond. */
const LEAD_TEXT_MAX = 30_000;

function readEvents(runDir: string): Record<string, any>[] {
  const file = join(runDir, 'events.jsonl');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

function shown(project: string, path: string): string {
  const rel = relative(project, path);
  return rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel.replace(/\\/g, '/') : path;
}

/** The context of the current question, from `events.jsonl` and `run.json` of the run. */
export function helperContext(runDir: string, project: string): HelperContext {
  const events = readEvents(runDir);
  let record: { workflow?: string; args?: string } = {};
  try { record = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')); } catch { /* fresh run: events only */ }
  const start = events.find((e) => e.type === 'run.start');
  const asked = [...events].reverse().find((e) => e.type === 'gate' || e.type === 'question');
  const lead = [...events].reverse().find((e) => e.type === 'lead.turn.end');
  const unique = (paths: string[]): string[] => [...new Set(paths.map((p) => shown(project, p)))];
  // The whole message shown with an open question (its `message`), else the last turn's text.
  const shownText = asked?.type === 'question' && typeof asked.message === 'string' ? asked.message : lead?.output;
  let leadText = String(shownText ?? '').replace(/```egm-gate[\s\S]*$/, '').replace(/EGM-OFFICE:\s*\w+\s*$/, '').trim();
  if (leadText.length > LEAD_TEXT_MAX) leadText = `…${leadText.slice(-LEAD_TEXT_MAX)}`;
  return {
    workflow: record.workflow ?? start?.workflow ?? '',
    args: record.args ?? '',
    question: asked?.type === 'gate' ? String(asked.gate?.question ?? '') : String(asked?.question ?? ''),
    options: asked?.type === 'gate' && Array.isArray(asked.gate?.options) ? asked.gate.options.map(String) : undefined,
    leadText,
    reports: unique(events.filter((e) => e.type === 'goldfish.end' && e.status === 'completed' && e.report).map((e) => e.report)),
    deliverables: unique(events.filter((e) => e.type === 'deliverable' && e.path).map((e) => e.path)),
  };
}

function contextText(ctx: HelperContext): string {
  const list = (items: string[]): string => (items.length ? items.map((item) => `- ${item}`).join('\n') : '- (none)');
  return [
    `Workflow: ${ctx.workflow || '(unknown)'}`,
    `Target and instructions of the action: ${ctx.args || '(none)'}`,
    '',
    "## The Elephant's question",
    '',
    ctx.question || '(none)',
    ...(ctx.options ? ['', 'Options:', ...ctx.options.map((option, i) => `${i + 1}. ${option}`)] : ['', '(open question: the person answers in their own words)']),
    '',
    "## The Elephant's last message",
    '',
    ctx.leadText || '(none)',
    '',
    '## Goldfish reports of this action',
    '',
    list(ctx.reports),
    '',
    '## Documents this action wrote',
    '',
    list(ctx.deliverables),
  ].join('\n');
}

/**
 * How the dunce answers, in every message: a recommendation first, short, and the reply to send in
 * an `answer` block, which « Use in my answer » takes alone (the rest stays in the conversation).
 */
const ANSWER_FORMAT = [
  'Be pragmatic: your job is to help the person make the choice, not to describe it. They already',
  "see the Elephant's question and options: do not restate or paraphrase them, do not list the",
  'options back; bring what they do not have (what the files say, what each choice leads to).',
  'Exception: when the person says they do not understand the question, start with the explanation,',
  "before any recommendation: in plain words, what the Elephant is asking, why now, and what is at",
  "stake (EGM's jargon spelled out). Then go on with the steps below.",
  'Address the person formally, as the office does (« vous » in French, « usted » in Spanish,',
  '« Sie » in German), in every message.',
  'Answer in concise Markdown (about 150 words unless the person asks for more), in this order:',
  '1. Your recommendation, in one sentence: the option you would pick, or what to answer. Take a',
  '   side; « it depends » only with what it depends on and how to settle it.',
  '2. Why, in 2 or 3 bullet points, naming the files you relied on.',
  '3. Other options, one line each, only when they are close calls or the person asks to compare.',
  '4. Last, the reply the person could send to the Elephant as it is, in its language, in a',
  '   fenced block opened with ```answer and closed with ```. For a question with options: the',
  '   option you recommend, then any precision to send with it. Answer only what the Elephant',
  '   asked: no extra decision or commitment it did not ask for. Leave the block out when the',
  '   person only asks for an explanation.',
  'When the project does not let you decide, say so and say what to check: never invent.',
].join('\n');

/** Where the workflow's steps are written: what an option leads to is read there, not guessed. */
function workflowRule(ctx: HelperContext, egmRoot?: string): string[] {
  if (!egmRoot) return [];
  const skill = `${egmRoot.replace(/\\/g, '/')}/skills/${ctx.workflow || '<workflow>'}/SKILL.md`;
  return [
    `- What an option leads to is written in the workflow: ${skill} and the resources it names.`,
    "  Read it when you need to know what comes next: do not guess EGM's steps.",
  ];
}

/** First message of a new conversation: the role, the rules, the context, then the person's message. */
/**
 * What Willy may run. He has no shell, except with Codex, whose shell (read-only sandbox) is how
 * it reads files. A check that needs a command belongs to the Elephant, which may run commands.
 */
function shellRule(engine?: Engine): string[] {
  return engine === 'codex'
    ? ['- Your shell only reads files (ls, rg, type): never use it to run tests, builds, git or anything',
      '  else. If checking something needs such a command, advise the person to ask the Elephant for it.']
    : ['- You have no shell. If checking something needs a command (tests, a build, git diff), advise',
      '  the person to ask the Elephant for it in their answer.'];
}

export function helperPrompt(ctx: HelperContext, message: string, language: string, egmRoot?: string, engine?: Engine): string {
  return [
    'You are Willy, the dunce of EGM Office: the person running an EGM workflow asks you for advice',
    "before answering a question of the Elephant (EGM's lead agent).",
    '',
    'Rules:',
    '- You only advise. You never answer the Elephant: the person decides and sends the answer.',
    '- Read-only: read the project files and the reports listed below when useful; never write,',
    '  edit or delete a file, never start a subagent.',
    ...shellRule(engine),
    '- The Elephant may have changed the documents since the reports were written: check the files.',
    ...workflowRule(ctx, egmRoot),
    `- Write in ${language}.`,
    '',
    '# How to answer',
    '',
    ANSWER_FORMAT,
    '',
    '# Context (what the person sees)',
    '',
    contextText(ctx),
    '',
    '# The person asks',
    '',
    message,
  ].join('\n');
}

/** Next message of the same conversation. */
export function helperFollowUp(message: string): string {
  return `Next message from the person (same rules: advice only, read-only; same way to answer, with the \`answer\` block when you suggest a reply):\n\n${message}`;
}

/** First message on an earlier conversation, at a new question: the new context, then the message. */
export function helperResumePrompt(ctx: HelperContext, message: string, egmRoot?: string): string {
  return [
    'A new question from the Elephant: the person resumes your earlier conversation. The documents and',
    'the reports may have changed since: read them again before relying on what you said. Same rules',
    '(advice only, read-only, same language) and same way to answer:',
    '',
    ANSWER_FORMAT,
    ...workflowRule(ctx, egmRoot),
    '',
    '# Context now',
    '',
    contextText(ctx),
    '',
    '# The person asks',
    '',
    message,
  ].join('\n');
}

/** One message of a conversation, as the panel shows it. */
export interface HelperEntry {
  who: 'you' | 'dunce' | 'bad';
  text: string;
}

/** The exchanges written in a conversation's file (`help/NN.md`). */
export function helperEntries(file: string): HelperEntry[] {
  if (!existsSync(file)) return [];
  const entries: HelperEntry[] = [];
  let current: HelperEntry | null = null;
  const close = (): void => {
    if (current) {
      current.text = current.text.trim();
      if (current.who === 'dunce' && /^_\(no answer: .*\)_$/s.test(current.text)) current.who = 'bad';
      if (current.text) entries.push(current);
    }
    current = null;
  };
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^### The person \(/.test(line)) { close(); current = { who: 'you', text: '' }; continue; }
    if (line === '### The dunce') { close(); current = { who: 'dunce', text: '' }; continue; }
    if (line === '## Question' || line === '## New question' || /^<!-- session: /.test(line)) { close(); continue; }
    if (current) current.text += `${line}\n`;
  }
  close();
  return entries;
}

/**
 * The run's latest conversation with the dunce, read back from its file: after VS Code was
 * reloaded, the person can still resume it at the next question.
 */
export function lastHelperConversation(runDir: string): { conversation: HelperConversation; entries: HelperEntry[] } | undefined {
  const dir = join(runDir, 'help');
  if (!existsSync(dir)) return undefined;
  const name = readdirSync(dir).filter((n) => /^\d+\.md$/.test(n)).sort().pop();
  if (!name) return undefined;
  const file = join(dir, name);
  const text = readFileSync(file, 'utf8');
  // The first files (before these markers) said it on their third line: "<workflow> · <engine> · session <id>".
  const older = /^.* · (copilot|claude|codex) · session ([\w-]+)$/m.exec(text);
  const engine = (/<!-- engine: (copilot|claude|codex) -->/.exec(text)?.[1] ?? older?.[1]) as Engine | undefined;
  const sessions = [...text.matchAll(/<!-- session: ([\w-]*) -->/g)];
  const entries = helperEntries(file);
  if (!engine || entries.length === 0) return undefined;
  const sessionId = sessions.at(-1)?.[1] ?? (older?.[2] === '(none)' ? '' : older?.[2] ?? '');
  return { conversation: { engine, sessionId, file }, entries };
}

/** A new session for a conversation whose own is gone: the context now, the exchanges so far, the message. */
function recoveredPrompt(ctx: HelperContext, o: HelperAsk, file: string): string {
  const earlier = helperEntries(file).map((e) => `### ${e.who === 'you' ? 'The person' : 'You'}\n\n${e.text}`).join('\n\n');
  const prompt = helperPrompt(ctx, o.message, o.language, o.readDirs?.[0], o.engine ?? 'copilot');
  if (!earlier) return prompt;
  const at = prompt.lastIndexOf('# The person asks');
  return `${prompt.slice(0, at)}# Your earlier conversation with the person (for an earlier question; the documents may have changed since)\n\n${earlier}\n\n${prompt.slice(at)}`;
}

/**
 * Flags of the help: those of a Goldfish reviewer (read-only, no shell, no subagent), but the
 * session is kept so the conversation can go on (Claude without --no-session-persistence, Codex
 * without --ephemeral). `dirs`: the EGM package, readable outside the project.
 */
export function helperFlagsFor(engine: Engine | undefined, dirs: string[] = []): string[] {
  if (engine === 'claude') return claudeGoldfishFlags(dirs).filter((flag) => flag !== '--no-session-persistence');
  if (engine === 'codex') return codexGoldfishFlags().filter((flag) => flag !== '--ephemeral');
  return [...goldfishFlags(), ...dirs.flatMap((dir) => ['--add-dir', dir])];
}

/** One conversation with the dunce: its agent session and where it is written down. */
export interface HelperConversation {
  engine: Engine;
  /** Agent session; empty until Codex has named it. */
  sessionId: string;
  /** `.egm-office/runs/<id>/help/NN.md`. */
  file: string;
}

export interface HelperAsk {
  engine?: Engine;
  project: string;
  runDir: string;
  model: string;
  /** Reasoning effort (the CLI's default when absent). */
  effort?: string;
  language: string;
  message: string;
  /** The conversation to continue; a new one is started without it. */
  conversation?: HelperConversation;
  /** Continue `conversation` at a new question (its context is given again). */
  newQuestion?: boolean;
  /** Directories outside the project the help may read: the EGM package first (EGM_ROOT). */
  readDirs?: string[];
  timeoutMs: number;
  signal?: AbortSignal;
  bin?: string;
  binArgs?: string[];
  /** Copilot CLI home of the help (the Goldfish's, out of the person's session lists, by default). */
  copilotHome?: string;
}

export interface HelperReply {
  conversation: HelperConversation;
  text?: string;
  error?: string;
  stopped?: boolean;
}

function newConversation(engine: Engine, runDir: string): HelperConversation {
  const dir = join(runDir, 'help');
  mkdirSync(dir, { recursive: true });
  const count = readdirSync(dir).filter((name) => /^\d+\.md$/.test(name)).length;
  const file = join(dir, `${String(count + 1).padStart(2, '0')}.md`);
  return { engine, sessionId: engine === 'codex' ? '' : randomUUID(), file };
}

/**
 * Sends one message to the dunce and waits for its answer. Starts a conversation (new session,
 * with the question's context) or continues one; a session the CLI no longer knows is replaced by
 * a new one, given the context again. Each exchange is appended to the conversation's file.
 */
export async function askHelper(o: HelperAsk): Promise<HelperReply> {
  const engine = o.engine ?? 'copilot';
  const ctx = helperContext(o.runDir, o.project);
  let conversation = o.conversation && o.conversation.engine === engine ? { ...o.conversation } : undefined;
  // An earlier conversation whose session never got an id (Codex failed at once) cannot be resumed.
  const earlier = conversation && !conversation.sessionId ? conversation : undefined;
  if (earlier) conversation = { ...earlier, sessionId: engine === 'codex' ? '' : randomUUID() };
  let fresh = !conversation || !!earlier;
  if (!conversation) conversation = newConversation(engine, o.runDir);
  const prompt = earlier ? recoveredPrompt(ctx, o, conversation.file)
    : fresh ? helperPrompt(ctx, o.message, o.language, o.readDirs?.[0], o.engine ?? 'copilot')
      : o.newQuestion ? helperResumePrompt(ctx, o.message, o.readDirs?.[0]) : helperFollowUp(o.message);
  let result = await call(o, engine, conversation, prompt, fresh);
  if (!o.signal?.aborted && result.code !== 0 && !result.timedOut && !fresh && LOST_SESSION.test(`${result.stderr}\n${result.stdout}`)) {
    // The session is gone (Copilot's temporary home cleaned, the action ended): a new session gets
    // the context and the conversation so far, from its file.
    conversation = { ...conversation, sessionId: engine === 'codex' ? '' : randomUUID() };
    fresh = true;
    result = await call(o, engine, conversation, recoveredPrompt(ctx, o, conversation.file), true);
  }
  if (engine === 'codex' && result.sessionId) conversation.sessionId = result.sessionId;
  if (o.signal?.aborted) return { conversation, stopped: true };
  const ok = result.code === 0 && !result.timedOut && result.stdout.length > 0;
  if (!existsSync(conversation.file)) {
    mkdirSync(dirname(conversation.file), { recursive: true });
    writeFileSync(conversation.file, `# Help from the dunce\n\n${ctx.workflow} · ${engine}\n\n<!-- engine: ${engine} -->\n<!-- session: ${conversation.sessionId} -->\n`);
  } else if (conversation.sessionId !== o.conversation?.sessionId) {
    appendFileSync(conversation.file, `\n<!-- session: ${conversation.sessionId} -->\n`);
  }
  const heading = fresh ? '## Question' : o.newQuestion ? '## New question' : '';
  appendFileSync(conversation.file, [
    '',
    ...(heading ? [heading, '', ctx.question, ''] : []),
    `### The person (${o.model})`, '', o.message, '',
    '### The dunce', '', ok ? result.stdout : `_(no answer: ${errorOf(result)})_`, '',
  ].join('\n'));
  return ok ? { conversation, text: result.stdout } : { conversation, error: errorOf(result) };
}

function errorOf(result: CopilotResult): string {
  if (result.timedOut) return 'timeout';
  const line = (result.stderr.trim().split('\n').filter(Boolean).pop() ?? '').trim();
  if (!line) return result.stdout.trim() ? `exit code ${result.code}` : 'empty answer';
  return line.length > 200 ? `${line.slice(0, 197)}…` : line;
}

function call(o: HelperAsk, engine: Engine, conversation: HelperConversation, prompt: string, fresh: boolean): Promise<CopilotResult> {
  const session = fresh
    ? (conversation.sessionId ? { sessionId: conversation.sessionId } : {})
    : { resume: conversation.sessionId };
  return runCopilot({
    engine, prompt, cwd: o.project, model: o.model, effort: o.effort, bin: o.bin, binArgs: o.binArgs,
    flags: helperFlagsFor(engine, o.readDirs), timeoutMs: o.timeoutMs, signal: o.signal,
    home: engine === 'copilot' ? o.copilotHome ?? goldfishCopilotHome() : undefined,
    ...session,
  });
}

/**
 * Deletes a finished conversation's Copilot CLI or Claude Code session (nobody will resume it; a
 * later « Resume the previous conversation » starts a new session from the written exchanges).
 * Codex keeps its sessions with the action's own.
 */
export function forgetHelper(conversation: HelperConversation | undefined, copilotHome = goldfishCopilotHome(), claudeHome = claudeConfigDir()): void {
  if (!conversation?.sessionId) return;
  if (conversation.engine === 'copilot') forgetCopilotSession(conversation.sessionId, copilotSessionsDir(copilotHome));
  if (conversation.engine === 'claude') forgetClaudeSession(conversation.sessionId, claudeHome);
}
