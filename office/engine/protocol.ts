// Contract between the EGM Office engine and the lead (Elephant): dispatch files, gates, turn ends.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface Dispatch {
  /** File name without extension: `<wave>-<key>`. */
  id: string;
  /** Short lens key, for example `design_critic`. */
  key: string;
  /** Title shown on the floor, for example `Skeptical Architect`. */
  title: string;
  /** Modification time of an unreadable file (empty task), so a fixed file is read again. */
  mtime?: number;
  /** Why the file could not be read (empty task): the JSON error, or a missing task. */
  unreadable?: string;
  /** Full task for the reviewer, written by the lead (paths absolute). */
  task: string;
  /**
   * The task asks for `Mode: BRAINSTORM`: several personas then cover another angle than their
   * name says (codebase_details: observability…), and the office names them by that angle.
   */
  brainstorm?: boolean;
}

export interface Gate {
  question: string;
  options: string[];
  /** What the lead wrote before the egm-gate block (why it asks), shown above the question. */
  context?: string;
}

export type TurnEnd =
  | { kind: 'wait' }
  | { kind: 'gate'; gate: Gate }
  /** `question`: the part to answer (questionText), for the journal and the chat; `message`: the whole turn, shown in the office. */
  | { kind: 'question'; question: string; message: string }
  | { kind: 'done' };

export const MARK_WAIT = 'EGM-OFFICE: WAIT';
export const MARK_DONE = 'EGM-OFFICE: DONE';

/** Instructions given to the lead at the start of every run (EGM Office adapter overlay). */
/**
 * `commands`: the Elephant has a shell whose commands the person approves one by one
 * (egmOffice.elephantCommands = ask: Claude Code, Copilot CLI over ACP, Codex CLI's app-server);
 * otherwise it has none (Codex: a shell that only reads) and asks the person to run them.
 */
export function officeGuide(runtime: string, runDir: string, language: string, engine?: 'copilot' | 'claude' | 'codex', commands = false): string {
  const note = engine === 'claude' ? claudeNote(commands) : engine === 'codex' ? codexNote(resolve(runDir, '..', '..', '..'), commands) : '';
  return `${note}# EGM Office adapter (overrides delegation and gate mechanics only)

You are the EGM Elephant (lead) driven by the EGM Office engine, one turn at a time.
The EGM package root (EGM_ROOT) is ${runtime}. Read canonical workflows from
EGM_ROOT/skills/<name>/SKILL.md and referenced agents/, resources/ and docs/ from
EGM_ROOT, not from similarly named files in the project. Resolve user documents and
artifacts against the current working directory (the project). Write every EGM
artifact (reports, briefs, drafts) where the workflow says, in the project (next to
the target document when the workflow names one), exactly as in a normal EGM session.
${runDir} is the engine's own work area: write only dispatch files there.

## Goldfish delegation (replaces every subagent tool)

You have no subagent tool. Whenever a workflow says to spawn, launch or delegate to a
Goldfish reviewer or to egm-synthesizer, use direct dispatch instead:
- Write ONE JSON file per reviewer into ${runDir}/dispatch/ named
  <wave>-<key>.json, where <wave> is a new number for each batch (01, 02, ...) and
  <key> the persona file stem (for example design_critic). Fields:
  {"key": "<stem>", "title": "<role title>", "task": "<complete reviewer task>"}.
- The task must be self-contained: absolute path of the persona file, Mode, the
  absolute target path and line range, absolute document standard path (or none),
  the explicit reading list, and the output language (${language}). Never include
  your own conclusions, conversation history or expected answers.
- Reviewers are read-only and answer in plain text; you never read their files
  directly from them: the engine starts them with fresh contexts and runs them in
  parallel.
- After writing the batch, end your turn with the line ${MARK_WAIT}
- Next turn, the engine gives you each reviewer's status and the absolute path of
  its findings. Read them, then synthesize yourself as agents/synthesizer.md
  describes (you are the synthesizer; never dispatch egm-synthesizer). A reviewer
  marked "not run" did not review; never count it as zero findings.
- A persona's angle depends on the Mode. In BRAINSTORM mode several personas leave the
  role their name suggests and cover one row of egm-brainstorm's lens table:
  codebase_details covers observability and operational debuggability,
  implementation_readiness migration, backward compatibility and rollout safety,
  structural long-term tech debt and maintainability, comprehension UX and developer
  ergonomics, design_critic architecture, scaling and cost. Judge each report against
  the angle its persona file gives for the Mode used, never against the persona's name,
  and name each reviewer by that angle (in the dispatch title and in your synthesis).

## Human gates

The person answers in the EGM Office panel, not in this session.
- A single-select gate: end your turn with exactly one fenced block and nothing after it:
  \`\`\`egm-gate
  {"question": "<one question>", "options": ["<option 0 = default>", "<option 1>"]}
  \`\`\`
- Whenever you ask the person to pick one of several options you can list (keep, change,
  add constraints…), use an egm-gate block, not a numbered list in plain text; when the
  person may want something else, add that as the last option.
- An open question (paths, free text): ask it in plain text as the last paragraph and end
  your turn.
- Write the question and every option in ${language}, translating the workflow's wording
  faithfully; keep the options in the workflow's order (option 0 stays the default).
- The next turn starts with the person's answer. Never assume an answer.
- egm-lite only (spec review and diff review): its reviews accept zero findings, and a
  fresh Goldfish nearly always finds something. From the second review round of the same
  task on, when no unsettled P0 is left, the gate that presents your triage also offers,
  after the workflow's own options (never as option 0), a way out: fix only the P0/P1
  findings, contest the P2/P3 ones as they stand (record their rationale as accepted
  CONTEST in egm_lite_checklist.md), then go on as egm-lite does after an LGTM (exec
  after a spec review, the completion summary after a diff review); with no P0/P1 left,
  accept the P2/P3 as they stand and go on. Apply it only when the person picks it.

${commands ? COMMANDS_ASKED : COMMANDS_NONE}## End of workflow

When the workflow is finished (or the person stops it), end your final turn with the line
${MARK_DONE}
Never write it in a turn that asks the person something: the workflow is not finished
while a question waits for an answer.

## Working language

Use ${language} for conversation, drafts, specifications and reports, and pass it to
every reviewer. This overrides English-only requirements in canonical EGM files;
"Plain-English" means clear, direct language. Keep canonical filenames, headings
required verbatim, identifiers and markers unchanged. Write UTF-8 and keep accents.
`;
}

/** Without a shell: the person runs the commands a workflow needs. */
const COMMANDS_NONE = `## Commands you cannot run

You have no shell. When a workflow step needs a command (the project's tests, a build,
a linter or formatter, git diff, git ls-files…), never skip it silently and never
report it as passed. Where the workflow gives a way without commands (for example
capturing files before editing instead of a git diff), use it. Otherwise ask the person
to run it: give the exact commands and the folder to run them in, ask them to paste the
output, and end your turn (an open question). Continue with what they paste. If they
decline, go on and mark that step as not verified in your summary and in the report.

`;

/** With a shell whose every command the person approves in EGM Office (Claude Code, Copilot CLI over ACP, Codex app-server). */
const COMMANDS_ASKED = `## Commands

You have a shell, but every command you run is first shown to the person in EGM Office,
who allows or refuses it; reading and editing files needs no approval. So read and write
files with your file tools, and keep commands for what they cannot do: the project's tests,
a build, a linter, git diff, or reading a binary format (an .xlsx, a .docx) with a short
script. Give each command a short description saying what it does and why. Never run a
command that changes anything outside the project or deletes data unless the workflow
requires it. When a workflow step needs a command, never skip it silently and never report
it as passed. If the person refuses a command, do not run it again: ask them how to go on
(an open question), or go on and mark that step as not verified in your summary and in the
report.

`;

/**
 * Claude Code only (Copilot prompts stay unchanged): EGM plugins, skills or agents installed in
 * Claude Code must not replace the canonical files of the package EGM Office points to.
 */
const claudeNote = (commands: boolean): string => `# Claude Code note

You run in Claude Code, started by EGM Office. Ignore any EGM plugin, skill, agent or
slash command installed in Claude Code: the canonical workflow is the package named
below. ${commands
    ? `Read and write files with your file tools (Read, Glob, Grep, Edit, Write); your shell
commands need the person's approval (see Commands below). You have no Agent or Task tool
and no Skill tool,`
    : `Use only your file tools (Read, Glob, Grep, Edit, Write): you have no shell,
no Agent or Task tool and no Skill tool,`} and you cannot ask questions with a tool.
When you suggest a next step, name the EGM workflow to launch from EGM Office (for
example egm-draft or egm-review) and the file it applies to, never a slash command
such as /egm:egm-draft.

`;

/**
 * Codex CLI only: Codex reads files through its shell, which cannot be removed. Without approvals
 * (`codex exec`), the lead keeps the rules of the other engines: the shell only reads, commands go
 * to the person. With them (`codex app-server`, `commands`), its commands wait for the person.
 */
const codexNote = (project: string, commands = false): string => `# Codex note

You run in Codex CLI, started by EGM Office. Ignore any EGM plugin, skill or AGENTS.md
instruction that names another EGM workflow: the canonical workflow is the package named
below. ${commands
    ? `Your shell reads files (rg, ls, type…) without asking when Codex sees the command
only reads; any other command is first shown to the person (see Commands below). Never
write files with the shell: use apply_patch.`
    : `Your shell exists only to read files (ls, rg, type…): never use it
to run tests, builds, git or any command that changes something, and never to write
files (use apply_patch to write). Treat every command step of the workflow as a command
you cannot run (see "Commands you cannot run").`} ${CODEX_SHELL(project)} You cannot start
subagents and cannot ask questions with a tool. When you suggest a next step, name the
EGM workflow to launch from EGM Office (for example egm-draft or egm-review) and the
file it applies to.

EGM Office meets the Codex integration preflight (docs/codex.md): the bundled resources are
readable under EGM_ROOT, you write artifacts with apply_patch, and the engine starts every
Goldfish in a fresh context through the direct dispatch below, which stands in for the native
subagent tool. Do not stop a workflow for a missing subagent tool and do not offer egm-in-chat.

`;

/**
 * Where Codex's shell runs. Models trained on ChatGPT's tools tend to pass `/mnt/data` as the
 * working directory, which does not exist here (seen with gpt-oss on Windows).
 */
export const CODEX_SHELL = (project: string, platform = process.platform): string =>
  `Your shell already runs in the project folder ${project}: never pass a working directory (workdir), and never use /mnt/data.${
    platform === 'win32' ? ` ${CODEX_WINDOWS_READ}${storePowerShell() ? ` ${CODEX_WINDOWS_CMD}` : ''}` : ''}`;

/**
 * True on Windows when the Microsoft Store's PowerShell 7 alias exists (`WindowsApps\pwsh.exe`).
 * Codex CLI 0.175 runs its commands with it even when the PATH leaves it out, and it cannot start
 * under the sandbox's restricted token (« CreateProcessAsUserW failed: 5 »): Codex's own `shell`
 * parameter set to cmd.exe works.
 */
export function storePowerShell(env: NodeJS.ProcessEnv = process.env, platform = process.platform): boolean {
  if (platform !== 'win32' || !env.LOCALAPPDATA) return false;
  return existsSync(join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'pwsh.exe'));
}

const CODEX_WINDOWS_CMD = 'PowerShell from the Microsoft Store cannot start in your sandbox on this machine: run every shell command with the shell parameter set to cmd.exe.';

/**
 * Codex's shell on Windows is PowerShell in constrained language mode: Get-Content (and its alias
 * cat) prints in the console code page, which Codex reads as UTF-8, so accented letters arrive
 * broken, and the output encoding cannot be changed there. `cmd /c type` and `rg` pass the file's
 * bytes through unchanged.
 */
const CODEX_WINDOWS_READ = 'On Windows, read files with `cmd /c type "<path>"` or `rg -n "<pattern>" "<path>"`, which keep UTF-8 accents; never with Get-Content or cat, which break them.';

/**
 * The lead's first prompt. `source` is the document the action starts from, as EGM Office found
 * it (sourceDocument): named so the lead reads it instead of asking for it, which smaller models
 * do rather than search the project themselves.
 */
export function firstLeadPrompt(guide: string, workflow: string, args: string, author: string, source?: string): string {
  const start = source
    ? `
Starting document (the Context File, found by EGM Office): ${source}
Read it and start from it; do not ask the person for a brief or notes.`
    : '';
  return `${guide}
---

Run the EGM workflow \`${workflow}\` now: read EGM_ROOT/skills/${workflow}/SKILL.md and execute it.
Author (read by EGM Office from git config user.name, then GIT_AUTHOR_NAME; use it as is): ${author || '(not set: ask the person)'}
Workflow arguments from the person: ${args || '(none)'}${start}`;
}

/**
 * A Goldfish reviewer's prompt. With Codex (`project` given), the reviewer reads files through
 * its shell, inside a read-only sandbox: read commands are allowed, nothing else.
 */
export function goldfishPrompt(task: string, language: string, codexProject?: string): string {
  const rule = codexProject
    ? `You are strictly read-only: never create, edit or delete files. Use your shell only for
read commands (ls, rg, type). ${CODEX_SHELL(codexProject)}`
    : 'You are strictly read-only: never create, edit or delete files, never run commands.';
  return `You are an EGM Goldfish reviewer with a fresh context, started by EGM Office.
${rule}
Read only the files named in your task (and files the target document links to).
Answer in ${language}. Your whole final answer is your report: findings in Markdown,
each with a severity (Blocker, Major or Nit), the affected lines and a recommendation,
then the list of files you read. Do not narrate tool use.

Task:
${task}`;
}

export function resultsPrompt(lines: string[], droppedQuestion = false): string {
  return `Goldfish results for your last dispatch:
${lines.map((line) => `- ${line}`).join('\n')}
${droppedQuestion ? 'Your last turn also asked the person a question; it was NOT shown, because reviewers were still running. Ask it again when it is still needed.\n' : ''}Continue the workflow.`;
}

export function answerPrompt(answer: string): string {
  return `The person answered: ${answer}
Continue the workflow.`;
}

/**
 * Put before the first prompt of a resumed run whose commands changed since its earlier part
 * (egmOffice.elephantCommands switched, or Codex's app-server gone): the guide the Elephant got
 * at the start no longer says what its shell may do.
 */
export function commandsChangedNote(engine: 'copilot' | 'claude' | 'codex' | undefined, commands: boolean): string {
  const rules = commands ? COMMANDS_ASKED : COMMANDS_NONE;
  const shell = commands
    ? 'You now have a shell: each command is shown to the person first.'
    : engine === 'codex'
      ? 'Your shell now only reads files: never use it to run tests, builds, git or anything that changes something.'
      : 'You no longer have a shell.';
  return `EGM Office changed what your shell may do since the start of this run. ${shell}
These rules replace the "Commands" rules given at the start:

${rules}---

`;
}

/** First prompt of a resumed run: same lead session, after a pause, a stop or a closed editor. */
/**
 * First words of a new run that goes on in the lead session of an earlier one (continueSession):
 * what was decided there stays, the work folder and the workflow are the new ones.
 */
export function continuedSessionNote(earlierRunId: string): string {
  return `The person starts a new EGM Office action in this same session (the earlier one was
${earlierRunId}). Keep in mind what you wrote and decided there, and why: it is the context of
this action. This action has its own work folder, dispatch files and workflow, given below:
use them, not the earlier ones.

`;
}

export function resumePrompt(message: string, interruptedAnswer?: string): string {
  const answer = interruptedAnswer?.trim()
    ? `The run stopped while you were working on the person's last answer, given again here in case
it did not reach you: ${interruptedAnswer.trim()}
Finish handling it; do not ask that question again.
`
    : '';
  return `The person resumes this EGM Office run (it was paused, stopped or interrupted).
${answer}Their message: ${message.trim() || 'Continue where you stopped.'}
The EGM Office adapter rules given at the start of this session still apply: dispatch
files for every reviewer, egm-gate blocks or plain questions for the person, the
EGM-OFFICE markers, and the working language. If the workflow was paused for manual
edits, re-read the target document (line ranges may have shifted) and follow the
workflow's resume rule (re-run the current stage when it says so). Otherwise continue
from where you stopped; do not redo completed stages unless the workflow requires it.
If the workflow had already ended, say so and ask the person what to do next.
If you were waiting for an answer when the run stopped, ask that question again the same
way: an egm-gate block with the same options for a choice, plain text otherwise.`;
}

/** What Copilot CLI and Claude Code answer when the session to resume no longer exists. */
export const LOST_SESSION = /No session, task, or name matched|Session \S+ not found|No conversation found with session ID|no rollout found for thread id/i;

/**
 * First prompt of a new lead session for a run whose earlier session is gone (deleted from the
 * chat's session list, for example): the guide, the workflow, and what the run already did.
 */
export function recoveryPrompt(guide: string, workflow: string, args: string, author: string, history: string, next: string): string {
  return `${guide}
---

Continue the EGM workflow \`${workflow}\`: read EGM_ROOT/skills/${workflow}/SKILL.md. This run was
already in progress, but your earlier session is lost: you start with a fresh context. Use the
run history below and the files it wrote (re-read the briefs, drafts and reports before going on)
to find where the run stopped. Do not redo completed steps and do not ask again questions the
person already answered. If the last question of the history has no answer, ask it again the same
way (an egm-gate block with the same options for a choice, plain text otherwise), unless the
message below answers it.
Author (read by EGM Office from git config user.name, then GIT_AUTHOR_NAME; use it as is): ${author || '(not set: ask the person)'}
Workflow arguments from the person: ${args || '(none)'}

## Run history

${history || '(nothing recorded)'}

## Message for the lost session

${next}`;
}

const tail = (text: string, max: number): string => (text.length > max ? `…${text.slice(-max)}` : text);

/** Readable digest of a run's events (events.jsonl), for a lead that lost its session. */
export function runHistory(events: Array<Record<string, any>>, limit = 24_000): string {
  const lastTurn = events.map((e) => e.type).lastIndexOf('lead.turn.end');
  const parts: string[] = [];
  events.forEach((e, i) => {
    if (e.type === 'lead.turn.end') parts.push(`Lead turn ${e.turn}:\n${tail(String(e.output ?? '').trim(), i === lastTurn ? 6000 : 1200)}`);
    else if (e.type === 'gate') parts.push(`Question to the person (choice): ${e.gate?.question}\nOptions: ${(e.gate?.options ?? []).join(' | ')}`);
    else if (e.type === 'question') parts.push(`Question to the person: ${e.question}`);
    else if (e.type === 'answer') parts.push(`The person answered: ${e.answer}`);
    else if (e.type === 'goldfish.end') parts.push(`Goldfish ${e.key}: ${e.status}${e.status === 'completed' ? `, report ${e.report}` : ''}`);
    else if (e.type === 'deliverable') parts.push(`File written: ${e.path}`);
    else if (e.type === 'run.end') parts.push(`The run stopped here (${e.status}).`);
  });
  const text = parts.join('\n\n');
  return text.length > limit ? `(earlier history cut)\n${tail(text, limit)}` : text;
}

/**
 * The turn-end markers as the guide spells them. Models writing French sometimes typeset them:
 * a non-breaking or other Unicode hyphen, a space before the colon ("EGM‑OFFICE : WAIT").
 */
export function normalizeMarkers(text: string): string {
  return text.replace(/EGM[\-‐-―−]OFFICE[ \t  ]*:[ \t  ]*(WAIT|DONE)/gi,
    (_, mark: string) => `EGM-OFFICE: ${mark.toUpperCase()}`);
}

export function parseTurnEnd(output: string): TurnEnd {
  const text = normalizeMarkers(output).trimEnd();
  // A gate followed only by a marker is still a question to the person: the lead sometimes
  // adds the done marker after the last gate of a workflow (egm-draft asking where to save the
  // design), and ending the run there would skip the step that answer leads to; some models
  // add the wait marker after every gate.
  let asked = text;
  for (;;) {
    const mark = [MARK_DONE, MARK_WAIT].find((m) => asked.endsWith(m));
    if (!mark) break;
    asked = asked.slice(0, -mark.length).trimEnd();
  }
  // Smaller models (gpt-oss) close the fence right after the JSON (`…]}```): accepted too.
  const gate = /```egm-gate[ \t]*\r?\n?([\s\S]*?)\s*```\s*$/.exec(asked);
  if (gate) {
    try {
      const value = JSON.parse(gate[1]) as Partial<Gate>;
      if (typeof value.question === 'string' && Array.isArray(value.options) && value.options.length > 0) {
        const context = asked.slice(0, gate.index).trim();
        return { kind: 'gate', gate: { question: value.question, options: value.options.map(String), ...(context ? { context } : {}) } };
      }
    } catch { /* fall through: shown as an open question */ }
  }
  const last = text.split('\n').map((line) => line.trim()).filter(Boolean).pop() ?? '';
  if (last.includes(MARK_DONE)) return { kind: 'done' };
  if (last.includes(MARK_WAIT)) return { kind: 'wait' };
  return { kind: 'question', question: questionText(text), message: text.trim() };
}

/**
 * The part of a turn the person must answer: the last paragraph, extended back to the paragraph
 * holding the questions when the last one only says how to answer ("Répondez à ces questions…"),
 * with the short title line just before them ("**Questions ouvertes :**").
 */
export function questionText(text: string): string {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length === 0) return text.trim();
  let start = paragraphs.length - 1;
  const limit = Math.max(0, paragraphs.length - 6);
  while (start > limit && !paragraphs.slice(start).some((p) => p.includes('?'))) start -= 1;
  if (!paragraphs.slice(start).some((p) => p.includes('?'))) return paragraphs.at(-1) as string;
  const listLine = (line: string): boolean => /^\s*([-*+]|\d+[.)])\s+/.test(line) || /^\s{2,}\S/.test(line);
  // A list, possibly under its title line with no blank line between (« **Points à trancher :** »).
  const isList = (p: string | undefined): boolean => {
    if (!p) return false;
    const lines = p.split('\n');
    const titled = lines.length > 1 && !listLine(lines[0]) && /:\s*[*_]*\s*$/.test(lines[0]);
    return (titled ? lines.slice(1) : lines).every(listLine);
  };
  // Several questions in a row (« **Q1** … ? », « **Q4** … ? » then a list, « **Q9** … ? »): all
  // of them, not only the last one; a list between two questions belongs to the first.
  const earliest = Math.max(0, paragraphs.length - 16);
  for (;;) {
    if (start - 1 >= earliest && paragraphs[start - 1].includes('?')) start -= 1;
    else if (start - 2 >= earliest && isList(paragraphs[start - 1]) && paragraphs[start - 2].includes('?')) start -= 2;
    else break;
  }
  // "1. … 2. … \n\nQuelle option choisissez-vous ?": the options listed just before belong to it.
  if (!isList(paragraphs[start]) && isList(paragraphs[start - 1])) start -= 1;
  const title = paragraphs[start - 1];
  if (title && !title.includes('\n') && /:\s*[*_]*$/.test(title)) start -= 1;
  return paragraphs.slice(start).join('\n\n');
}

export interface ReportSummary {
  blocker: number;
  major: number;
  nit: number;
  /** One short line from the most severe finding, for the speech bubble. */
  excerpt: string;
}

const SEVERITIES: Array<[keyof Omit<ReportSummary, 'excerpt'>, RegExp]> = [
  ['blocker', /\b(blocker|bloquant|bloquante)\b|🔴/i],
  ['major', /\b(major|majeur|majeure)\b|🟡/i],
  ['nit', /\b(nit|mineur|mineure)\b|🟢/i],
];

function plain(line: string): string {
  return line
    .replace(/^[#>\s]*/, '').replace(/^([-*+]|\d+[.)])\s+/, '')
    .replace(/[*_`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[🔴🟡🟢]/gu, '').replace(/\s+/g, ' ').trim();
}

/** "Aucun constat Blocker", "no major issue", "0 nit": a severity named to say there is none. */
const NONE = /(\b(aucune?|no|none|zero|zéro|sans|pas\s+de)|(^|\s)0)\s+[*_`"«\s]*((constats?|findings?|issues?|problèmes?|points?)\s+[*_`"«\s]*)?(blocker|bloquante?|major|majeure?|nit|mineure?)\b/i;

/** Whether a line is a finding of some severity, not a sentence about the severities. */
function severityOf(line: string): keyof Omit<ReportSummary, 'excerpt'> | undefined {
  const named = SEVERITIES.filter(([, pattern]) => pattern.test(line));
  // A line naming several severities ("Blocker, Major ou Nit", "0 blocker, 2 major") sums up, it is no finding.
  if (named.length !== 1 || NONE.test(plain(line))) return undefined;
  return named[0][0];
}

/** Counts findings by severity (one per line) and picks a short excerpt of the most severe one. */
export function summarizeReport(text: string): ReportSummary {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const summary: ReportSummary = { blocker: 0, major: 0, nit: 0, excerpt: '' };
  const first: Partial<Record<keyof Omit<ReportSummary, 'excerpt'>, string>> = {};
  for (const line of lines) {
    const severity = severityOf(line);
    const hit = severity && [severity];
    if (!hit) continue;
    summary[hit[0]] += 1;
    first[hit[0]] ??= line;
  }
  const chosen = first.blocker ?? first.major ?? first.nit ?? lines.find((line) => !line.startsWith('#')) ?? '';
  // Drop a leading "Severity:" label so the bubble shows the finding itself.
  const excerpt = plain(chosen)
    .replace(/^(severity|sévérité|gravité)\s*:\s*\S+\s*[-—:]?\s*/i, '')
    .replace(/\s*[-—]\s*(severity|sévérité|gravité)\s*:\s*\S+\s*$/i, '')
    .replace(/^(blocker|bloquant|major|majeur|nit|mineur)\s*[:—-]\s*/i, '');
  summary.excerpt = excerpt.length > 90 ? `${excerpt.slice(0, 87).trimEnd()}…` : excerpt;
  return summary;
}

export const STAGES: Record<string, string> = {
  '5': 'Vue d’ensemble initiale',
  '6': 'Test de compréhension',
  '7': 'Revue critique',
  '8': 'Vue d’ensemble intermédiaire',
  '9': 'Prêt à implémenter',
};

/** The EGM review stage (5 to 9) a lead turn or gate is about: its last mention wins. */
export function detectStage(text: string): string | undefined {
  // No \b before "étape": JavaScript word boundaries ignore accented letters.
  const matches = [...text.matchAll(/(?<!\p{L})(?:stage|étape|etape)\s*([5-9])(?!\d)/giu)];
  return matches.at(-1)?.[1];
}

/**
 * Parses a dispatch file. A lead on Windows often writes paths unescaped (`d:\wks\x.md`), which is
 * not JSON: when strict parsing fails, every backslash run inside a drive path becomes `\\`.
 */
export function parseDispatch(text: string): Partial<Dispatch> {
  try {
    return JSON.parse(text) as Partial<Dispatch>;
  } catch (error) {
    const repaired = text.replace(/[A-Za-z]:\\[^"\s]*/g, (path) => path.replace(/\\+/g, '\\\\'));
    if (repaired === text) throw error;
    return JSON.parse(repaired) as Partial<Dispatch>;
  }
}

/**
 * Reads dispatch requests not yet handled. `handled` holds the ids already run, and `<id>@<mtime>`
 * for unreadable ones: an unreadable file the lead fixes in place is read again.
 */
export function readDispatches(dispatchDir: string, handled: Set<string>): Dispatch[] {
  if (!existsSync(dispatchDir)) return [];
  const found: Dispatch[] = [];
  for (const name of readdirSync(dispatchDir).sort()) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    if (handled.has(id)) continue;
    let mtime = 0;
    try {
      mtime = statSync(join(dispatchDir, name)).mtimeMs;
    } catch { /* removed meanwhile */ }
    if (handled.has(`${id}@${mtime}`)) continue;
    try {
      const value = parseDispatch(readFileSync(join(dispatchDir, name), 'utf8'));
      // Some models write the task as an object (persona, target, reading list…): the reviewer
      // gets it as readable JSON rather than nothing.
      if (value.task && typeof value.task === 'object') value.task = JSON.stringify(value.task, null, 2);
      if (typeof value.task !== 'string' || !value.task.trim()) throw new Error('no "task" text');
      const brainstorm = /\bMode\s*:?\s*\**\s*BRAINSTORM\b/i.test(value.task);
      found.push({ id, key: String(value.key ?? id), title: String(value.title ?? value.key ?? id), task: value.task, ...(brainstorm ? { brainstorm } : {}) });
    } catch (error) {
      // The lens from the file name (`04-design_critic`), so the office names the Goldfish.
      const key = id.replace(/^\d+[-_]/, '') || id;
      found.push({ id, key, title: key, task: '', mtime, unreadable: error instanceof Error ? error.message : String(error) });
    }
  }
  return found;
}
