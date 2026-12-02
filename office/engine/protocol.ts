// Contract between the EGM Office engine and the lead (Elephant): dispatch files, gates, turn ends.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export interface Dispatch {
  /** File name without extension: `<wave>-<key>`. */
  id: string;
  /** Short lens key, for example `design_critic`. */
  key: string;
  /** Title shown on the floor, for example `Skeptical Architect`. */
  title: string;
  /** Full task for the reviewer, written by the lead (paths absolute). */
  task: string;
}

export interface Gate {
  question: string;
  options: string[];
}

export type TurnEnd =
  | { kind: 'wait' }
  | { kind: 'gate'; gate: Gate }
  | { kind: 'question'; question: string }
  | { kind: 'done' };

export const MARK_WAIT = 'EGM-OFFICE: WAIT';
export const MARK_DONE = 'EGM-OFFICE: DONE';

/** Instructions given to the lead at the start of every run (EGM Office adapter overlay). */
export function officeGuide(runtime: string, runDir: string, language: string): string {
  return `# EGM Office adapter (overrides delegation and gate mechanics only)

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

## Human gates

The person answers in the EGM Office panel, not in this session.
- A single-select gate: end your turn with exactly one fenced block and nothing after it:
  \`\`\`egm-gate
  {"question": "<one question>", "options": ["<option 0 = default>", "<option 1>"]}
  \`\`\`
- An open question (paths, free text): ask it in plain text as the last paragraph and end
  your turn.
- Write the question and every option in ${language}, translating the workflow's wording
  faithfully; keep the options in the workflow's order (option 0 stays the default).
- The next turn starts with the person's answer. Never assume an answer.

## End of workflow

When the workflow is finished (or the person stops it), end your final turn with the line
${MARK_DONE}

## Working language

Use ${language} for conversation, drafts, specifications and reports, and pass it to
every reviewer. This overrides English-only requirements in canonical EGM files;
"Plain-English" means clear, direct language. Keep canonical filenames, headings
required verbatim, identifiers and markers unchanged. Write UTF-8 and keep accents.
`;
}

export function firstLeadPrompt(guide: string, workflow: string, args: string, author: string): string {
  return `${guide}
---

Run the EGM workflow \`${workflow}\` now: read EGM_ROOT/skills/${workflow}/SKILL.md and execute it.
Author (from git config user.name; you cannot run commands): ${author || '(not set: ask the person)'}
Workflow arguments from the person: ${args || '(none)'}`;
}

export function goldfishPrompt(task: string, language: string): string {
  return `You are an EGM Goldfish reviewer with a fresh context, started by EGM Office.
You are strictly read-only: never create, edit or delete files, never run commands.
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

/** First prompt of a resumed run: same lead session, after a pause, a stop or a closed editor. */
export function resumePrompt(message: string): string {
  return `The person resumes this EGM Office run (it was paused, stopped or interrupted).
Their message: ${message.trim() || 'Continue where you stopped.'}
The EGM Office adapter rules given at the start of this session still apply: dispatch
files for every reviewer, egm-gate blocks or plain questions for the person, the
EGM-OFFICE markers, and the working language. If the workflow was paused for manual
edits, re-read the target document (line ranges may have shifted) and follow the
workflow's resume rule (re-run the current stage when it says so). Otherwise continue
from where you stopped; do not redo completed stages unless the workflow requires it.
If the workflow had already ended, say so and ask the person what to do next.`;
}

export function parseTurnEnd(output: string): TurnEnd {
  const text = output.trimEnd();
  const gate = /```egm-gate\s*\n([\s\S]*?)\n```\s*$/.exec(text);
  if (gate) {
    try {
      const value = JSON.parse(gate[1]) as Partial<Gate>;
      if (typeof value.question === 'string' && Array.isArray(value.options) && value.options.length > 0) {
        return { kind: 'gate', gate: { question: value.question, options: value.options.map(String) } };
      }
    } catch { /* fall through: shown as an open question */ }
  }
  const last = text.split('\n').map((line) => line.trim()).filter(Boolean).pop() ?? '';
  if (last.includes(MARK_DONE)) return { kind: 'done' };
  if (last.includes(MARK_WAIT)) return { kind: 'wait' };
  return { kind: 'question', question: text.split(/\n\s*\n/).pop()?.trim() ?? text };
}

/** Reads dispatch requests not yet handled. */
export function readDispatches(dispatchDir: string, handled: Set<string>): Dispatch[] {
  if (!existsSync(dispatchDir)) return [];
  const found: Dispatch[] = [];
  for (const name of readdirSync(dispatchDir).sort()) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    if (handled.has(id)) continue;
    try {
      const value = JSON.parse(readFileSync(join(dispatchDir, name), 'utf8')) as Partial<Dispatch>;
      if (typeof value.task !== 'string' || !value.task.trim()) throw new Error('missing task');
      found.push({ id, key: String(value.key ?? id), title: String(value.title ?? value.key ?? id), task: value.task });
    } catch (error) {
      found.push({ id, key: id, title: id, task: '' });
    }
  }
  return found;
}
