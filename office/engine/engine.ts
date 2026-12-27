// EGM Office engine: drives the lead turn by turn and runs Goldfish reviewers in parallel.
import { EventEmitter } from 'node:events';
import { mkdirSync, writeFileSync, appendFileSync, existsSync, readdirSync, readFileSync, statSync, lstatSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { readEvents, localRecord } from '../history.cjs';
import { runCopilot, leadFlagsFor, goldfishFlagsFor, forgetCopilotSession, copilotSessionsDir, goldfishCopilotHome, copilotAcpLeadFlags } from './copilot.ts';
import { runCopilotAcp } from './acp.ts';
import { codexServerProbe, codexServerSupported, runCodexServer } from './codex-server.ts';
import type { ApprovalAnswer, ApprovalRequest } from './acp.ts';
import type { CopilotResult, Engine, Usage, UsageLimit } from './copilot.ts';
import type { Activity } from './activity.ts';
import {
  officeGuide, commandsChangedNote, continuedSessionNote, firstLeadPrompt, goldfishPrompt, resultsPrompt, answerPrompt, resumePrompt, recoveryPrompt, runHistory, LOST_SESSION,
  parseTurnEnd, readDispatches, summarizeReport, detectStage, STAGES,
} from './protocol.ts';
import type { Dispatch, Gate, ReportSummary } from './protocol.ts';

export { summarizeReport };
export { askHelper, forgetHelper, lastHelperConversation } from './helper.ts';
export type { HelperConversation, HelperReply } from './helper.ts';
export { askOpinion, lastOpinion, answerHeading } from './opinion.ts';

export interface RunOptions {
  project: string;
  /** Installed EGM package root (runtime). */
  runtime: string;
  /** Agent CLI for the lead and the Goldfish reviewers; defaults to `copilot`. */
  engine?: Engine;
  workflow: string;
  args: string;
  /** Model of the lead (the Elephant). */
  model: string;
  /** Model of the Goldfish reviewers; the lead's model when absent. */
  goldfishModel?: string;
  /** Reasoning effort of the lead and of the Goldfish (`auto` or absent: the CLI's default). */
  effort?: string;
  goldfishEffort?: string;
  language: string;
  maxParallel: number;
  leadTimeoutMs: number;
  goldfishTimeoutMs: number;
  maxTurns: number;
  /** Supplies the person's answer to a gate (option text) or open question. */
  answer: (prompt: { gate?: Gate; question?: string }) => Promise<string>;
  bin?: string;
  binArgs?: string[];
  /**
   * Continue an earlier run on the same lead session instead of starting a new one. `pending`: the
   * question the run stopped on (see pendingQuestion), asked again as it was, without a lead turn.
   */
  resume?: { runDir: string; sessionId: string; message: string; pending?: PendingQuestion };
  /**
   * A new run (its own folder, workflow and journal) whose Elephant goes on in the lead session of
   * an earlier run, `runId`, with the same engine: a resolve in the session that wrote the document,
   * remembering why it was written so. That session must exist in the engine's CLI.
   */
  continueSession?: { sessionId: string; runId: string };
  /**
   * Commands of the Elephant: 'ask' gives it a shell whose every command the person allows or
   * refuses in the panel (`approval` events, answerApproval); 'never' (default) keeps it without a
   * shell (Codex: a shell told to only read). Copilot CLI's lead then runs through `copilot --acp`,
   * Codex CLI's through `codex app-server` (when it is there and recent enough, else as 'never').
   */
  commands?: 'ask' | 'never';
  /**
   * Where the person's approvals are kept (see approvalsFolder): never in the project, where the
   * Elephant writes freely and could answer for the person. EGM Office gives VS Code's own storage.
   */
  approvalsRoot?: string;
}

/**
 * The private folder of an action's approvals: « always allow », and Claude Code's requests and
 * answers. Named after the action's whole path, two projects having actions of the same name.
 */
export function approvalsFolder(runDir: string, root = join(homedir(), '.egm-office', 'approvals')): string {
  const dir = resolve(runDir);
  return join(root, `${basename(dir)}-${createHash('sha256').update(dir).digest('hex').slice(0, 16)}`);
}

/** Forgets what the person allowed for an action: it asks again. */
export function forgetApprovals(runDir: string, root?: string): void {
  rmSync(approvalsFolder(runDir, root), { recursive: true, force: true });
}

export type RunStatus = 'done' | 'failed' | 'max-turns' | 'stopped';

/** A question of the Elephant left unanswered when its run stopped (VS Code reloaded, Stop). */
export interface PendingQuestion {
  gate?: Gate;
  question?: string;
  /** With an open question: the Elephant's whole message, shown in the office (see TurnEnd). */
  message?: string;
}

/**
 * `.egm-office/` holds EGM Office's work files (requests, Goldfish reports, journals, help
 * conversations): a `.gitignore` inside it (`*`) keeps them out of git without touching the
 * project's own `.gitignore`. Written once, when the folder is first used; never overwritten.
 */
export function ignoreWorkFolder(project: string): void {
  const dir = resolve(project, '.egm-office');
  const file = join(dir, '.gitignore');
  if (existsSync(file)) return;
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, '# EGM Office work files (requests, Goldfish reports, journals): kept out of git.\n*\n');
  } catch { /* read-only project: the work files will fail to be written anyway */ }
}

/**
 * Writes a file through `<file>.tmp` and a rename, so a crash or a full disk leaves the old file or
 * the new one, never half of it (run.json would otherwise vanish from « Resume »). On Windows a
 * reader (antivirus, the panel) can briefly block the rename: it is retried, then written in place.
 */
export function writeAtomic(file: string, content: string): void {
  const temporary = `${file}.tmp`;
  writeFileSync(temporary, content);
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(temporary, file);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt < 5 && (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES')) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
        continue;
      }
      if (code === 'ENOENT') throw error;
      writeFileSync(file, content);
      rmSync(temporary, { force: true });
      return;
    }
  }
}

/** A path as a key: Windows paths compare without case (VS Code may give `d:` or `D:`). */
const pathKey = (path: string): string => (process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path));

function physicalPath(path: string): string {
  const absolute = resolve(path);
  try {
    return realpathSync(absolute);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    try {
      lstatSync(absolute);
      throw new Error(`Cannot resolve path: ${absolute}`);
    } catch (missing) {
      if ((missing as NodeJS.ErrnoException).code !== 'ENOENT') throw missing;
    }
    const parent = dirname(absolute);
    if (parent === absolute) throw error;
    return join(physicalPath(parent), basename(absolute));
  }
}

function insidePath(path: string, root: string): boolean {
  const rel = relative(pathKey(root), pathKey(path));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) && !isAbsolute(rel));
}

/**
 * A Markdown document's text without its `<!-- -->` comments (and with spaces evened out), hashed:
 * comments left for the Elephant leave it unchanged, any other edit changes it. Undefined when
 * the file cannot be read.
 */
export function documentPrint(path: string): string | undefined {
  try {
    const text = readFileSync(path, 'utf8').replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/\s+/g, ' ').trim();
    return createHash('sha256').update(text).digest('hex');
  } catch {
    return undefined;
  }
}

/**
 * The question a run stopped on, when it can be asked again as it was: it is the run's last
 * exchange (no answer and no lead turn after it) and no Markdown file of the project changed
 * since (otherwise the Elephant must re-read them: the usual resume turn does it). Comments
 * added to the Elephant's documents (an answer « in comments » not announced yet) are not a
 * change: the question's `docs` keeps those documents' prints from when it was asked.
 */
export function pendingQuestion(runDir: string, project: string): PendingQuestion | undefined {
  const events = readEvents(runDir);
  const at = events.findLastIndex((e) => e.type === 'gate' || e.type === 'question');
  if (at < 0) return undefined;
  if (events.slice(at + 1).some((e) => e.type === 'answer' || e.type === 'lead.turn.start' || e.type === 'lead.error')) return undefined;
  const asked = events[at];
  if (typeof asked.ts !== 'number') return undefined;
  const prints = new Map(Object.entries(asked.docs ?? {}).map(([path, print]) => [pathKey(path), print]));
  const changed = writtenFiles(project, asked.ts).filter((file) => {
    const print = prints.get(pathKey(file.path));
    return !print || documentPrint(file.path) !== print;
  });
  if (changed.length > 0) return undefined;
  if (asked.type === 'gate' && asked.gate?.question && Array.isArray(asked.gate.options)) return { gate: asked.gate };
  if (asked.type === 'question' && asked.question) {
    const last = lastLeadQuestion(runDir, events.slice(0, at));
    return last ?? { question: asked.question, message: asked.message };
  }
  return undefined;
}

/**
 * The person's last answer when the run stopped before the lead finished the turn that handled it
 * (stopped or VS Code closed while the Elephant was working on it, possibly more than once): the
 * resume turn gives it again, so it is not lost when that turn never reached the session.
 */
export function interruptedAnswer(runDir: string): string | undefined {
  const events = readEvents(runDir);
  const at = events.findLastIndex((e) => e.type === 'answer');
  if (at < 0 || typeof events[at].answer !== 'string') return undefined;
  const after = events.slice(at + 1);
  if (!after.some((e) => e.type === 'lead.turn.start')) return undefined;
  if (after.some((e) => e.type === 'lead.turn.end' || e.type === 'gate' || e.type === 'question')) return undefined;
  return events[at].answer;
}

/**
 * The open question of the lead's last turn, read again from its output (`lead-turn-NN.md`):
 * questions recorded by older versions may miss the first ones of a series (see questionText).
 */
function lastLeadQuestion(runDir: string, before: any[]): { question: string; message: string } | undefined {
  const turn = before.findLast((e) => e.type === 'lead.turn.end')?.turn;
  if (typeof turn !== 'number') return undefined;
  try {
    const end = parseTurnEnd(readFileSync(join(runDir, `lead-turn-${String(turn).padStart(2, '0')}.md`), 'utf8'));
    return end.kind === 'question' && end.question ? { question: end.question, message: end.message } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The document a draft starts from, as egm-draft finds it: a Markdown file named in the
 * arguments (its « Context File »), otherwise `concepts_brief.md`, then `discussion_summary.md`,
 * at the project's root or in `scratch/`. Undefined for other workflows or when there is none
 * (the Elephant then asks for the context in its questions).
 */
export function sourceDocument(project: string, workflow: string, args: string): string | undefined {
  if (workflow !== 'egm-draft') return undefined;
  const isFile = (file: string): boolean => {
    try { return statSync(file).isFile(); } catch { return false; }
  };
  for (const [named] of args.matchAll(/[^\s"'`<>()[\]]+\.md\b/gi)) {
    const file = resolve(project, named);
    if (isFile(file)) return file;
  }
  for (const name of ['concepts_brief.md', 'scratch/concepts_brief.md', 'discussion_summary.md', 'scratch/discussion_summary.md']) {
    const file = resolve(project, name);
    if (isFile(file)) return file;
  }
  return undefined;
}

/**
 * The document an action works on, when it names one: the document a review (or a review loop,
 * a drift report) reads, the start of its arguments; the document a resolve corrects, after
 * « Document: ». Undefined for other workflows, or when it is not a file of the project.
 */
export function targetDocument(project: string, workflow: string, args: string): string | undefined {
  let named: string | undefined;
  if (['egm-review', 'egm-review-loop', 'egm-drift-report'].includes(workflow)) {
    named = /^\s*([^\s"'`<>()[\]]+\.md)\b/i.exec(args)?.[1];
  } else if (workflow === 'egm-resolve') {
    named = /Document:\s*([^\s"'`<>()[\]]+\.md)\b/i.exec(args)?.[1];
  }
  if (!named) return undefined;
  const file = resolve(project, named);
  try { return statSync(file).isFile() ? file : undefined; } catch { return undefined; }
}

/** What `.egm-office/runs/<id>/run.json` keeps so a run can be listed and resumed. */
export interface RunRecord {
  runId: string;
  runDir: string;
  sessionId: string;
  /** Absent in runs from versions before 0.7.0: those ran on Copilot CLI. */
  engine?: Engine;
  workflow: string;
  args: string;
  model: string;
  /** Absent in runs from versions before 0.8.0: their Goldfish used the lead's model. */
  goldfishModel?: string;
  /** Absent before 0.37.0 (and when left to the CLI): no effort passed. */
  effort?: string;
  goldfishEffort?: string;
  language: string;
  /** Whether the Elephant's commands were asked (absent before 0.22.0): see commandsChangedNote. */
  commands?: 'ask' | 'never';
  status: RunStatus | 'running';
  turns: number;
  created: string;
  updated: string;
}

/** Runs of a project, most recently updated first; unreadable records are skipped. */
export function listRuns(project: string): RunRecord[] {
  const root = resolve(project, '.egm-office', 'runs');
  if (!existsSync(root)) return [];
  const records: RunRecord[] = [];
  for (const name of readdirSync(root)) {
    try {
      const record = JSON.parse(readFileSync(join(root, name, 'run.json'), 'utf8')) as RunRecord;
      if (record.sessionId && record.workflow) records.push({ ...localRecord(record, join(root, name)), engine: record.engine ?? 'copilot' });
    } catch { /* runs from older versions have no run.json */ }
  }
  return records.sort((a, b) => b.updated.localeCompare(a.updated));
}

/**
 * What the lead (in a turn) or a reviewer (in an attempt) does as it works: shown live in the
 * panel, kept in memory only, never in events.jsonl.
 */
export type LiveActivity = Activity & ({ who: 'lead'; turn: number } | { who: 'goldfish'; id: string; attempt: number });

export type OfficeEvent =
  | { type: 'run.start'; runId: string; runDir: string; workflow: string; model: string; goldfishModel: string; resumed: boolean }
  | { type: 'lead.turn.start'; turn: number }
  | { type: 'lead.turn.end'; turn: number; ms: number; output: string; end: string }
  | { type: 'lead.error'; turn: number; detail: string }
  /** The lead's session was gone (deleted): the run goes on in a new session, from its history. */
  | { type: 'lead.session.new'; turn: number; lost: string; sessionId: string }
  /** `mode`: 'brainstorm' when the task asks for Mode: BRAINSTORM (see Dispatch.brainstorm). */
  | { type: 'goldfish.start'; id: string; key: string; title: string; attempt: number; mode?: 'brainstorm' }
  | { type: 'goldfish.end'; id: string; key: string; status: 'completed' | 'not run'; ms: number; report: string; attempt: number; summary?: ReportSummary; detail?: string }
  | { type: 'stage'; stage: string; label: string }
  /** `docs`: prints of the Elephant's documents when asked (documentPrint), see pendingQuestion. */
  | { type: 'gate'; gate: Gate; docs?: Record<string, string> }
  /** `message`: the Elephant's whole message (absent in runs of older versions). */
  | { type: 'question'; question: string; message?: string; docs?: Record<string, string> }
  | { type: 'answer'; answer: string }
  /** The Elephant asks to run a tool that needs a permission (a shell command): see answerApproval. */
  | { type: 'approval'; id: string; tool: string; input: Record<string, unknown>; auto?: boolean }
  /** The person's choice; `stopped`: the turn ended before any (refused). */
  | { type: 'approval.done'; id: string; allow: boolean; stopped?: boolean; always?: boolean; auto?: boolean }
  | { type: 'deliverable'; path: string; turn: number }
  /**
   * The document the action starts from (a draft's brief, sourceDocument): read, never written;
   * with role 'target', the one it works on (targetDocument).
   */
  | { type: 'source'; path: string; role?: 'target' }
  /** What one CLI call consumed (the lead's turn or a Goldfish attempt), and the account limit when reported. */
  | { type: 'usage'; who: 'lead' | 'goldfish'; key?: string; usage?: Usage; limit?: UsageLimit }
  /**
   * The model the agent CLI says it uses for `who` (`claude-opus-5-5` for `opus`, the model `auto`
   * picked…), once known and again when it changes; `requested`: the model asked for.
   */
  | { type: 'model'; who: 'lead' | 'goldfish'; requested: string; model: string }
  | { type: 'run.end'; status: RunStatus; turns: number };

/** The `usage` event of a CLI call, when the CLI reported anything. */
export function usageEvent(who: 'lead' | 'goldfish', result: CopilotResult, key?: string): OfficeEvent | undefined {
  // A call that failed before the model answered reports zeros (Copilot CLI): nothing consumed.
  const u = result.usage;
  const usage = u && (u.inputTokens || u.outputTokens || u.premiumRequests || u.aiCredits || u.costUsd) ? u : undefined;
  if (!usage && !result.limit) return undefined;
  return { type: 'usage', who, ...(key ? { key } : {}), ...(usage ? { usage } : {}), ...(result.limit ? { limit: result.limit } : {}) };
}

// Tool folders: EGM itself is installed under .github, and its files are not deliverables.
const SKIPPED_DIRS = new Set(['.git', '.github', '.vscode', '.claude', '.copilot', 'node_modules', '.egm-office', '.venv', 'venv', '__pycache__', 'dist', 'build', 'out', 'target']);

/**
 * Markdown files of the project modified since `since` (ms): the deliverables a lead turn wrote
 * (reports, briefs, drafts). Goldfish cannot write and run between lead turns, so they never count.
 */
export function writtenFiles(project: string, since: number, limit = 20_000): { path: string; mtime: number }[] {
  const found: { path: string; mtime: number }[] = [];
  const pending = [resolve(project)];
  let seen = 0;
  while (pending.length > 0 && seen < limit) {
    const dir = pending.pop() as string;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      seen += 1;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) pending.push(full);
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
        try {
          const mtime = statSync(full).mtimeMs;
          if (mtime >= since) found.push({ path: full, mtime });
        } catch { /* removed meanwhile */ }
      }
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * The brief's author, as EGM resolves it (git config user.name, then GIT_AUTHOR_NAME), read here
 * so the lead needs no command (and no approval) to get it.
 */
export function gitAuthor(project: string): string {
  try {
    return execFileSync('git', ['config', 'user.name'], { cwd: project, encoding: 'utf8', windowsHide: true }).trim();
  } catch {
    return process.env.GIT_AUTHOR_NAME ?? '';
  }
}

export class OfficeRun extends EventEmitter {
  readonly runId: string;
  readonly runDir: string;
  readonly options: RunOptions;
  /** The lead's session; replaced when the agent CLI no longer knows it (see recover()). */
  sessionId: string;
  private readonly handled = new Set<string>();
  /** Deliverables already announced, with the modification time they had then. */
  private readonly delivered = new Map<string, number>();
  private readonly abort = new AbortController();
  /** Lead turns already played by an earlier part of this run (resume). */
  private readonly turnOffset: number;
  /** The lead turn under way, for its live activity. */
  private turn = 0;
  private readonly created: string;
  /** Resumed run: whether its earlier part asked the Elephant's commands (unknown before 0.22.0). */
  private earlierCommands?: 'ask' | 'never';
  /** Codex CLI's lead runs through `codex app-server` (commands asked): see start(). */
  private codexServer = false;
  /** The last model announced for the Elephant and for the Goldfish (event `model`). */
  private readonly models: { lead?: string; goldfish?: string } = {};

  constructor(options: RunOptions) {
    super();
    this.options = options;
    if (options.resume) {
      this.runDir = resolve(options.resume.runDir);
      this.runId = basename(this.runDir);
      this.sessionId = options.resume.sessionId;
      const files = existsSync(this.runDir) ? readdirSync(this.runDir) : [];
      this.turnOffset = files.filter((name) => /^lead-turn-\d+\.md$/.test(name)).length;
      // Reviewers of the earlier part were already run: never start them again.
      for (const dispatch of readDispatches(join(this.runDir, 'dispatch'), new Set())) this.handled.add(dispatch.id);
      const earlier = listRuns(options.project).find((r) => r.runId === this.runId);
      this.created = earlier?.created ?? new Date().toISOString();
      this.earlierCommands = earlier?.commands;
    } else {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      this.runId = `${options.workflow}-${stamp}`;
      this.runDir = resolve(options.project, '.egm-office', 'runs', this.runId);
      this.sessionId = options.continueSession?.sessionId || randomUUID();
      this.turnOffset = 0;
      this.created = new Date().toISOString();
    }
  }

  private record(status: RunRecord['status'], turns: number): void {
    const o = this.options;
    const record: RunRecord = {
      runId: this.runId, runDir: this.runDir, sessionId: this.sessionId, engine: o.engine ?? 'copilot', workflow: o.workflow, args: o.args,
      model: o.model, goldfishModel: o.goldfishModel ?? o.model, effort: o.effort, goldfishEffort: o.goldfishEffort, language: o.language, commands: this.commandsAsked ? 'ask' : 'never', status, turns, created: this.created, updated: new Date().toISOString(),
    };
    writeAtomic(join(this.runDir, 'run.json'), JSON.stringify(record, null, 2) + '\n');
  }

  /** Stops the run: kills the lead and every running Goldfish. Reports stay on disk. */
  stop(): void {
    this.abort.abort();
  }

  /** Approval requests of the lead turn under way: 'asked' until the person answers. */
  private readonly approvals = new Map<string, 'asked' | 'done'>();

  /** Copilot CLI's and Codex CLI's requests, answered in the process rather than through files. */
  private readonly approvalWaiters = new Map<string, (answer: ApprovalAnswer) => void>();

  /** The Elephant has a shell whose commands the person approves (Claude Code, Copilot CLI, Codex CLI's app-server). */
  private get commandsAsked(): boolean {
    const engine = this.options.engine ?? 'copilot';
    return this.options.commands === 'ask' && (engine === 'claude' || engine === 'copilot' || (engine === 'codex' && this.codexServer));
  }

  /** Copilot CLI's lead runs through `copilot --acp`: the only way it can ask for a permission. */
  private get acpLead(): boolean {
    return (this.options.engine ?? 'copilot') === 'copilot' && this.commandsAsked;
  }

  /** A permission Copilot CLI (acp.ts) or Codex CLI (codex-server.ts) asks for: shown in the panel, settled by answerApproval. */
  private requestApproval(request: ApprovalRequest): Promise<ApprovalAnswer> {
    let id = request.id;
    for (let n = 2; this.approvals.has(id); n += 1) id = `${request.id}-${n}`;
    return new Promise((settle) => {
      this.approvals.set(id, 'asked');
      this.approvalWaiters.set(id, settle);
      // « Always allow for this action » already given: shown in the journal, allowed at once.
      const auto = this.allowAll;
      this.emitEvent({ type: 'approval', id, tool: request.tool, input: request.input, ...(auto ? { auto: true } : {}) });
      if (auto) this.answerApproval(id, true, undefined, false, true);
    });
  }

  private get approvalDir(): string {
    return approvalsFolder(this.runDir, this.options.approvalsRoot);
  }

  /**
   * The MCP config of the approval server (approval-mcp.mjs) when the Elephant may run commands
   * (Claude Code, `commands: 'ask'`); undefined otherwise. Written beside its
   * answers, out of the project.
   */
  private approvalConfig(): string | undefined {
    const o = this.options;
    if (o.engine !== 'claude' || o.commands !== 'ask') return undefined;
    mkdirSync(this.approvalDir, { recursive: true, mode: 0o700 });
    const file = join(this.approvalDir, 'approval-mcp.json');
    // The Node of VS Code (or of the CLI) runs the server: ELECTRON_RUN_AS_NODE makes VS Code's
    // executable a plain Node.
    const server = { command: process.execPath, args: [join(import.meta.dirname, 'approval-mcp.mjs')], env: { EGM_OFFICE_APPROVALS: this.approvalDir, ELECTRON_RUN_AS_NODE: '1' } };
    writeFileSync(file, JSON.stringify({ mcpServers: { egm_office: server } }, null, 2));
    return file;
  }

  /**
   * « Always allow for this action »: the Elephant's later commands run without asking (they still
   * show in the journal). Kept in memory, and in a marker only read when the action is resumed.
   */
  private allowAll = false;
  private get allowAllFile(): string {
    return join(this.approvalDir, 'allow-all');
  }

  /** A new action starts with nothing allowed; a resumed one keeps « always allow », not its old requests. */
  private openApprovals(): void {
    this.allowAll = !!this.options.resume && existsSync(this.allowAllFile);
    forgetApprovals(this.runDir, this.options.approvalsRoot);
    if (this.allowAll) this.keepAllowAll();
  }

  private keepAllowAll(): void {
    mkdirSync(this.approvalDir, { recursive: true, mode: 0o700 });
    writeFileSync(this.allowAllFile, `${new Date().toISOString()}\n`);
  }

  /**
   * The person's choice for an `approval` event: the Elephant's command runs only when allowed.
   * `always` also allows every later command of this action, and those already waiting.
   */
  answerApproval(id: string, allow: boolean, message?: string, always = false, auto = false): void {
    if (this.approvals.get(id) !== 'asked') return;
    if (allow && always && !this.allowAll) {
      this.allowAll = true;
      this.keepAllowAll();
    }
    // A refusal with the person's words: the Elephant reads why (the server's default otherwise).
    const said = !allow && message ? `The person refused this command in EGM Office and says: ${message}\nDo not run it again as is.` : undefined;
    const waiter = this.approvalWaiters.get(id);
    if (waiter) {
      this.approvalWaiters.delete(id);
      waiter({ allow, ...(said ? { message: said } : {}) });
    } else {
      writeAtomic(join(this.approvalDir, `${id}.answer.json`), JSON.stringify({ allow, ...(said ? { message: said } : {}) }));
    }
    this.approvals.set(id, 'done');
    this.emitEvent({ type: 'approval.done', id, allow, ...(always && allow ? { always: true } : {}), ...(auto ? { auto: true } : {}) });
    if (allow && always) {
      for (const [other, state] of this.approvals) if (state === 'asked') this.answerApproval(other, true, undefined, false, true);
    }
  }

  /** Announces the approval server's new requests (polled while a lead turn runs). */
  private watchApprovals(): void {
    if (!existsSync(this.approvalDir)) return;
    for (const name of readdirSync(this.approvalDir)) {
      const match = /^(.+)\.request\.json$/.exec(name);
      if (!match || this.approvals.has(match[1])) continue;
      let request: { tool?: string; input?: Record<string, unknown> };
      try { request = JSON.parse(readFileSync(join(this.approvalDir, name), 'utf8')); } catch { continue; }
      this.approvals.set(match[1], 'asked');
      const auto = this.allowAll;
      this.emitEvent({ type: 'approval', id: match[1], tool: String(request.tool ?? ''), input: request.input ?? {}, ...(auto ? { auto: true } : {}) });
      if (auto) this.answerApproval(match[1], true, undefined, false, true);
    }
  }

  /** The lead turn ended (or was stopped) with requests still unanswered: they are refused. */
  private closeApprovals(): void {
    this.watchApprovals();
    for (const [id, state] of this.approvals) {
      if (state !== 'asked') continue;
      const waiter = this.approvalWaiters.get(id);
      this.approvalWaiters.delete(id);
      if (waiter) waiter({ allow: false });
      else try { writeAtomic(join(this.approvalDir, `${id}.answer.json`), JSON.stringify({ allow: false })); } catch { /* folder gone */ }
      this.approvals.set(id, 'done');
      this.emitEvent({ type: 'approval.done', id, allow: false, stopped: true });
    }
  }

  /** True while a command waits for the person: that time does not count against the turn's timeout. */
  private waitingApproval(): boolean {
    for (const state of this.approvals.values()) if (state === 'asked') return true;
    return false;
  }

  get stopped(): boolean {
    return this.abort.signal.aborted;
  }

  /** Announces the model the CLI uses for `who`, when it is new. */
  private noteModel(who: 'lead' | 'goldfish', model: string | undefined): void {
    if (!model || this.models[who] === model) return;
    this.models[who] = model;
    const o = this.options;
    this.emitEvent({ type: 'model', who, requested: who === 'lead' ? o.model : o.goldfishModel ?? o.model, model });
  }

  /** Live only, never written to events.jsonl (listeners: `run.on('activity', …)`). */
  private emitActivity(activity: LiveActivity): void {
    this.emit('activity', activity);
  }

  private emitEvent(event: OfficeEvent): void {
    appendFileSync(join(this.runDir, 'events.jsonl'), JSON.stringify({ ts: Date.now(), ...event }) + '\n');
    this.emit('event', event);
  }

  private finish(status: RunStatus, turns: number): RunStatus {
    this.emitEvent({ type: 'run.end', status, turns });
    this.record(status, turns);
    return status;
  }

  async start(): Promise<RunStatus> {
    const o = this.options;
    if (o.commands === 'ask') {
      const storage = resolve(o.approvalsRoot ?? join(homedir(), '.egm-office', 'approvals'));
      const paths = [storage, this.approvalDir];
      try {
        if ([o.project, o.runtime].some((root) => paths.some((path) =>
          insidePath(path, root) || insidePath(physicalPath(path), physicalPath(root))))) {
          throw new Error('Approval storage is inside a writable root');
        }
      } catch (error) {
        throw new Error(`Cannot use command approvals: storage must be outside the project and EGM runtime (${String(error)})`);
      }
    }
    const interrupted = o.resume && !o.resume.pending ? interruptedAnswer(this.runDir) : undefined;
    ignoreWorkFolder(o.project);
    this.openApprovals();
    if (o.engine === 'codex' && o.commands === 'ask') {
      // Codex asks for approvals only through its app-server (experimental): without it, or when
      // it is older than EGM Office knows, the lead stays on `codex exec` with a read-only shell.
      this.codexServer = codexServerSupported(await codexServerProbe({ bin: o.bin, binArgs: o.binArgs, cwd: o.project }));
    }
    mkdirSync(join(this.runDir, 'dispatch'), { recursive: true });
    mkdirSync(join(this.runDir, 'results'), { recursive: true });
    this.emitEvent({ type: 'run.start', runId: this.runId, runDir: this.runDir, workflow: o.workflow, model: o.model, goldfishModel: o.goldfishModel ?? o.model, resumed: !!o.resume });
    this.record('running', this.turnOffset);
    if (o.workflow === 'egm-brainstorm') this.emitEvent({ type: 'stage', stage: 'brainstorm', label: 'Brainstorm' });
    const source = sourceDocument(o.project, o.workflow, o.args);
    if (source) this.emitEvent({ type: 'source', path: source });
    // The document a review reads (a resolve corrects): shown first among the Elephant's files.
    const target = targetDocument(o.project, o.workflow, o.args);
    if (target) this.emitEvent({ type: 'source', path: target, role: 'target' });
    // Commands asked in the earlier part and not now (or the reverse): the Elephant is told.
    const changed = o.resume && this.earlierCommands && (this.earlierCommands === 'ask') !== this.commandsAsked
      ? commandsChangedNote(o.engine, this.commandsAsked) : '';
    let prompt = o.resume
      ? changed + resumePrompt(o.resume.message, interrupted)
      : (o.continueSession ? continuedSessionNote(o.continueSession.runId) : '')
        + firstLeadPrompt(officeGuide(o.runtime, this.runDir, o.language, o.engine, this.commandsAsked), o.workflow, o.args, gitAuthor(o.project), source);
    const pending = o.resume?.pending;
    if (pending) {
      // The run stopped on this question: asked again as it was; the answer is the lead's next turn,
      // on its session, as if the run had never stopped.
      this.emitAsked(pending);
      const answer = await this.ask(pending);
      if (this.stopped) return this.finish('stopped', this.turnOffset);
      this.emitEvent({ type: 'answer', answer });
      this.record('running', this.turnOffset);
      prompt = changed + answerPrompt(answer);
    }
    for (let step = 1; step <= o.maxTurns; step += 1) {
      const turn = this.turnOffset + step;
      if (this.stopped) return this.finish('stopped', turn - 1);
      this.emitEvent({ type: 'lead.turn.start', turn });
      this.turn = turn;
      const turnStarted = Date.now() - 1000;
      // An earlier run's session goes on (resume, continueSession): never a new session.
      let result = await this.lead(prompt, step === 1 && !o.resume && !o.continueSession);
      if (this.stopped) return this.finish('stopped', turn);
      if (result.code !== 0 && !result.timedOut && LOST_SESSION.test(`${result.stderr}\n${result.stdout}`)) {
        // Only when the CLI says the session no longer exists: any other failure fails the run.
        result = await this.recover(turn, prompt);
        if (this.stopped) return this.finish('stopped', turn);
      }
      if (result.code !== 0 || result.timedOut) {
        this.emitEvent({ type: 'lead.error', turn, detail: result.timedOut ? 'timeout' : (result.stderr || result.stdout).slice(-2000) });
        return this.finish('failed', turn);
      }
      const end = parseTurnEnd(result.stdout);
      writeFileSync(join(this.runDir, `lead-turn-${String(turn).padStart(2, '0')}.md`), result.stdout);
      this.emitEvent({ type: 'lead.turn.end', turn, ms: result.ms, output: result.stdout, end: end.kind });
      for (const file of writtenFiles(o.project, turnStarted)) {
        if (this.delivered.get(file.path) === file.mtime) continue;
        this.delivered.set(file.path, file.mtime);
        this.emitEvent({ type: 'deliverable', path: file.path, turn });
      }
      // Options of a gate name the next stage ("Proceed to Stage 8"): only the question counts.
      // Before any reviewer ran, no more than the question: the lead explains there which stages it
      // will run or skip ("Stage 9 has nothing to review").
      const dispatches = readDispatches(join(this.runDir, 'dispatch'), this.handled);
      const reviewing = this.handled.size > 0 || dispatches.length > 0;
      this.trackStage((reviewing ? result.stdout.replace(/```egm-gate[\s\S]*$/, '') : '') + (end.kind === 'gate' ? `\n${end.gate.question}` : ''));
      if (end.kind === 'done') return this.finish('done', turn);
      if (dispatches.length > 0) {
        // Reviewers run before any question: the lead must not ask while they are pending.
        const lines = await this.runWave(dispatches);
        if (this.stopped) return this.finish('stopped', turn);
        prompt = resultsPrompt(lines, end.kind === 'gate' || end.kind === 'question');
        continue;
      }
      let answer: string;
      if (end.kind === 'gate') {
        this.emitAsked({ gate: end.gate });
        answer = await this.ask({ gate: end.gate });
      } else if (end.kind === 'question') {
        this.emitAsked({ question: end.question, message: end.message });
        answer = await this.ask({ question: end.question });
      } else {
        prompt = 'You announced a dispatch but no new file is in the dispatch directory. Check the path and the file names, then continue.';
        continue;
      }
      if (this.stopped) return this.finish('stopped', turn);
      this.emitEvent({ type: 'answer', answer });
      this.record('running', turn);
      prompt = answerPrompt(answer);
    }
    return this.finish('max-turns', this.turnOffset + o.maxTurns);
  }

  private stage?: string;

  /** Emits a `stage` event when a lead turn moves the review to another EGM stage (5 to 9). */
  private trackStage(text: string): void {
    const stage = detectStage(text);
    if (!stage || stage === this.stage) return;
    this.stage = stage;
    this.emitEvent({ type: 'stage', stage, label: `Étape ${stage} — ${STAGES[stage]}` });
  }

  /** Waits for the person, or for a stop. */
  private ask(prompt: { gate?: Gate; question?: string }): Promise<string> {
    return new Promise((resolveAnswer) => {
      const onAbort = (): void => resolveAnswer('');
      this.abort.signal.addEventListener('abort', onAbort, { once: true });
      this.options.answer(prompt).then(
        (value) => { this.abort.signal.removeEventListener('abort', onAbort); resolveAnswer(value); },
        () => resolveAnswer(''),
      );
    });
  }

  /**
   * The Elephant's question, with the prints of its documents so far (every `deliverable` of the
   * run, earlier parts included): see pendingQuestion.
   */
  private emitAsked(asked: PendingQuestion): void {
    const docs: Record<string, string> = {};
    for (const event of readEvents(this.runDir)) {
      if (event.type !== 'deliverable' || typeof event.path !== 'string' || docs[event.path]) continue;
      const print = documentPrint(event.path);
      if (print) docs[event.path] = print;
    }
    this.emitEvent(asked.gate ? { type: 'gate', gate: asked.gate, docs } : { type: 'question', question: asked.question ?? '', message: asked.message, docs });
  }

  /**
   * The lead's session is gone (deleted from the chat's session list, for example): starts a new
   * session that gets the guide, the workflow, the run history and the message meant for the lost
   * session, so the run goes on where it stopped.
   */
  private async recover(turn: number, next: string): Promise<CopilotResult> {
    const o = this.options;
    const events = readEvents(this.runDir);
    const lost = this.sessionId;
    this.sessionId = randomUUID();
    this.emitEvent({ type: 'lead.session.new', turn, lost, sessionId: this.sessionId });
    this.record('running', turn - 1);
    const prompt = recoveryPrompt(officeGuide(o.runtime, this.runDir, o.language, o.engine, this.commandsAsked), o.workflow, o.args, gitAuthor(o.project), runHistory(events), next);
    return this.lead(prompt, true);
  }

  private async lead(prompt: string, first: boolean): Promise<CopilotResult> {
    const o = this.options;
    const run = {
      prompt, cwd: o.project, model: o.model, effort: o.effort, bin: o.bin, binArgs: o.binArgs, engine: o.engine,
      timeoutMs: o.leadTimeoutMs, signal: this.abort.signal,
      ...(first ? { sessionId: this.sessionId } : { resume: this.sessionId }),
      onActivity: (activity: Activity) => this.emitActivity({ who: 'lead', turn: this.turn, ...activity }),
      onModel: (model: string) => this.noteModel('lead', model),
    };
    if (this.acpLead) {
      // Copilot CLI asks each permission over ACP; a person away does not time out the turn.
      const result = await runCopilotAcp({
        ...run, flags: copilotAcpLeadFlags([o.runtime]), roots: [o.project, o.runtime],
        approve: (request) => this.requestApproval(request), paused: () => this.waitingApproval(),
      });
      this.closeApprovals();
      return this.leadDone(result, first);
    }
    if (this.codexServer) {
      // Codex CLI asks each command through its app-server; a person away does not time out the turn.
      const result = await runCodexServer({
        ...run, flags: [], roots: [o.project, o.runtime],
        approve: (request) => this.requestApproval(request), paused: () => this.waitingApproval(),
      });
      this.closeApprovals();
      return this.leadDone(result, first);
    }
    const approvals = this.approvalConfig();
    // The approval server's requests are announced as they come; a person away does not time out the turn.
    const watcher = approvals ? setInterval(() => this.watchApprovals(), 250) : undefined;
    const result = await runCopilot({
      ...run, flags: leadFlagsFor(o.engine, [o.runtime], approvals),
      // Claude Code waits for the approval tool (MCP) at most this long: a day.
      ...(approvals ? { env: { MCP_TOOL_TIMEOUT: String(24 * 3600_000) }, paused: () => this.waitingApproval() } : {}),
    });
    if (watcher) {
      clearInterval(watcher);
      this.closeApprovals();
    }
    return this.leadDone(result, first);
  }

  /** Records what a lead turn consumed and the session a new one started. */
  private leadDone(result: CopilotResult, first: boolean): CopilotResult {
    this.noteModel('lead', result.model);
    const usage = usageEvent('lead', result);
    if (usage) this.emitEvent(usage);
    // Codex (and Copilot CLI over ACP) picks the session id of a new session itself: keep it so
    // the next turns (and a later Reprendre, through run.json) resume that session.
    if (first && result.sessionId && result.sessionId !== this.sessionId) {
      this.sessionId = result.sessionId;
      this.record('running', this.turnOffset);
    }
    return result;
  }

  private async runWave(dispatches: Dispatch[]): Promise<string[]> {
    for (const dispatch of dispatches) this.handled.add(dispatch.task ? dispatch.id : `${dispatch.id}@${dispatch.mtime ?? 0}`);
    const o = this.options;
    const outcomes = await runGoldfishWave(dispatches, {
      project: o.project, resultsDir: join(this.runDir, 'results'), model: o.goldfishModel ?? o.model, effort: o.goldfishEffort, language: o.language,
      maxParallel: o.maxParallel, timeoutMs: o.goldfishTimeoutMs, bin: o.bin, binArgs: o.binArgs,
      engine: o.engine, readDirs: [o.runtime], signal: this.abort.signal, emit: (event) => this.emitEvent(event),
      activity: (activity) => this.emitActivity(activity), onModel: (model) => this.noteModel('goldfish', model),
    });
    return outcomes.map(outcomeLine).sort();
  }
}

export interface WaveContext {
  project: string;
  /** Where each reviewer's report (`<id>.md`) and error logs are written. */
  resultsDir: string;
  model: string;
  /** Reasoning effort of the reviewers (the CLI's default when absent). */
  effort?: string;
  language: string;
  maxParallel: number;
  timeoutMs: number;
  bin?: string;
  binArgs?: string[];
  /** Agent CLI of the reviewers; defaults to `copilot`. */
  engine?: Engine;
  /** Directories outside the project the reviewers may read (the EGM package). */
  readDirs?: string[];
  /** Copilot CLI home of the reviewers, kept apart from the person's (tests override it). */
  copilotHome?: string;
  signal: AbortSignal;
  emit: (event: OfficeEvent) => void;
  /** What each reviewer does as it works (live, not saved). */
  activity?: (activity: LiveActivity) => void;
  /** The model the CLI says a reviewer uses. */
  onModel?: (model: string) => void;
}

export interface GoldfishOutcome {
  id: string;
  key: string;
  title: string;
  status: 'completed' | 'not run';
  /** Absolute path of the report (only written when completed). */
  report: string;
  /** Why it did not run, when it did not. */
  reason?: string;
}

export function outcomeLine(outcome: GoldfishOutcome): string {
  return outcome.status === 'completed'
    ? `${outcome.id} (${outcome.key}): completed, findings in ${outcome.report}`
    : `${outcome.id} (${outcome.key}): not run (${outcome.reason})`;
}

/**
 * Runs Goldfish reviewers in parallel, each as a fresh read-only `copilot -p` (or `claude -p`) whose stdout is its
 * report; a failed reviewer is retried once. Shared by OfficeRun and the chat tool.
 */
export async function runGoldfishWave(dispatches: Dispatch[], ctx: WaveContext): Promise<GoldfishOutcome[]> {
  mkdirSync(ctx.resultsDir, { recursive: true });
  const outcomes: GoldfishOutcome[] = [];
  const queue = [...dispatches];
  const workers = Array.from({ length: Math.min(ctx.maxParallel, queue.length) }, async () => {
    for (let item = queue.shift(); item && !ctx.signal.aborted; item = queue.shift()) outcomes.push(await runGoldfish(item, ctx));
  });
  await Promise.all(workers);
  return outcomes;
}

/** One short line on why a reviewer failed, for the office log ("Last error: 503 …" from Copilot CLI). */
export function failureDetail(result: Pick<CopilotResult, 'timedOut' | 'stderr' | 'stdout' | 'code'>): string {
  if (result.timedOut) return 'timeout';
  const text = result.stderr.trim();
  const line = (text.match(/Last error:\s*(.+)/)?.[1] ?? text.split('\n').filter(Boolean).pop() ?? '').trim();
  if (!line) return result.stdout.trim() ? `exit code ${result.code}` : 'empty answer';
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}

async function runGoldfish(dispatch: Dispatch, ctx: WaveContext): Promise<GoldfishOutcome> {
  const report = join(ctx.resultsDir, `${dispatch.id}.md`);
  const base = { id: dispatch.id, key: dispatch.key, title: dispatch.title, report };
  if (!dispatch.task) {
    const why = dispatch.unreadable ? `: ${dispatch.unreadable}` : '';
    const detail = `${dispatch.id}.json${why}`;
    ctx.emit({ type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'not run', ms: 0, report, attempt: 0, detail });
    return { ...base, status: 'not run', reason: `unreadable dispatch file (invalid JSON or no task${why}); fix that file in place or write a new one` };
  }
  for (let attempt = 1; attempt <= 2 && !ctx.signal.aborted; attempt += 1) {
    ctx.emit({ type: 'goldfish.start', id: dispatch.id, key: dispatch.key, title: dispatch.title, attempt, ...(dispatch.brainstorm ? { mode: 'brainstorm' as const } : {}) });
    // Copilot CLI saves every session: the reviewer's goes to a home of its own, out of the person's
    // session lists, and a known id lets it be deleted once done (Claude Code keeps none).
    const copilot = (ctx.engine ?? 'copilot') === 'copilot';
    const sessionId = copilot ? randomUUID() : undefined;
    const home = copilot ? ctx.copilotHome ?? goldfishCopilotHome() : undefined;
    let result: CopilotResult;
    try {
      result = await runCopilot({
        prompt: goldfishPrompt(dispatch.task, ctx.language, ctx.engine === 'codex' ? ctx.project : undefined), cwd: ctx.project, model: ctx.model, effort: ctx.effort, bin: ctx.bin, binArgs: ctx.binArgs,
        engine: ctx.engine, flags: goldfishFlagsFor(ctx.engine, ctx.readDirs), timeoutMs: ctx.timeoutMs, signal: ctx.signal, sessionId, home,
        ...(ctx.activity ? { onActivity: (activity: Activity) => ctx.activity!({ who: 'goldfish', id: dispatch.id, attempt, ...activity }) } : {}),
        ...(ctx.onModel ? { onModel: ctx.onModel } : {}),
      });
    } finally {
      if (sessionId && home) forgetCopilotSession(sessionId, copilotSessionsDir(home));
    }
    const usage = usageEvent('goldfish', result, dispatch.key);
    if (usage) ctx.emit(usage);
    if (result.code === 0 && !result.timedOut && result.stdout.length > 0) {
      writeFileSync(report, result.stdout + '\n');
      ctx.emit({
        type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'completed', ms: result.ms, report, attempt,
        summary: summarizeReport(result.stdout),
      });
      return { ...base, status: 'completed' };
    }
    writeFileSync(report.replace(/\.md$/, `.attempt${attempt}.err.txt`), `${result.timedOut ? 'timeout\n' : ''}${result.stderr}`);
    ctx.emit({ type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'not run', ms: result.ms, report, attempt, detail: failureDetail(result) });
  }
  return { ...base, status: 'not run', reason: ctx.signal.aborted ? 'stopped' : 'failed twice' };
}
