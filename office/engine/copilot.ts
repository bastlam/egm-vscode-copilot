// Runs the agent CLI in non-interactive mode and captures its answer: GitHub Copilot CLI
// (`copilot -p`, the default), Claude Code (`claude -p`) or Codex CLI (`codex exec`).
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Activity, activityLines, claudeActivity, codexActivity, copilotActivity, followFile, lineReader } from './activity.ts';
import { groupOptions, killTree } from './kill.ts';

/** Where Copilot CLI saves its sessions, one folder per session id. */
export function copilotSessionsDir(home = join(homedir(), '.copilot')): string {
  return join(home, 'session-state');
}

/**
 * Copilot CLI home (COPILOT_HOME) of the Goldfish reviewers. In the person's own `~/.copilot`,
 * every running reviewer shows in their session list and in VS Code's chat sessions, where it
 * looks like a stuck chat. Sign-in is kept by the system's credential store, so it still works.
 */
export function goldfishCopilotHome(): string {
  return join(tmpdir(), 'egm-office-copilot');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Deletes a finished Copilot CLI session that nobody will resume (a Goldfish reviewer's): without
 * this, every reviewer adds a session to the CLI's list, and to VS Code's chat sessions. Only a
 * session id the engine generated (a UUID) is accepted; a failure is ignored.
 */
export function forgetCopilotSession(id: string, root = copilotSessionsDir()): void {
  if (!UUID.test(id)) return;
  try {
    rmSync(join(root, id), { recursive: true, force: true });
  } catch { /* still in use or already gone: harmless */ }
}

/** Claude Code's own folder: `CLAUDE_CONFIG_DIR`, else ~/.claude. */
export function claudeConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
}

/**
 * Deletes a finished Claude Code session that nobody will resume (one of the dunce's): its
 * transcript in the project's folder under `projects/` and its `session-env/` folder. Without
 * this, each help conversation shows in the person's `claude --resume` list for the project. Only
 * a UUID is accepted; a failure is ignored.
 */
export function forgetClaudeSession(id: string, root = claudeConfigDir()): void {
  if (!UUID.test(id)) return;
  const remove = (path: string): void => {
    try { rmSync(path, { recursive: true, force: true }); } catch { /* still in use or already gone: harmless */ }
  };
  let projects: string[] = [];
  try { projects = readdirSync(join(root, 'projects')); } catch { /* no project yet */ }
  for (const project of projects) {
    remove(join(root, 'projects', project, `${id}.jsonl`));
    remove(join(root, 'projects', project, id));
  }
  remove(join(root, 'session-env', id));
}

/** Which agent CLI runs the lead and the Goldfish reviewers. */
export type Engine = 'copilot' | 'claude' | 'codex';

export const ENGINE_NAMES: Record<Engine, string> = { copilot: 'Copilot CLI', claude: 'Claude Code', codex: 'Codex CLI' };

/** Executable of an engine when none is given. */
export function engineCommand(engine: Engine | undefined): string {
  return engine === 'claude' ? 'claude' : engine === 'codex' ? 'codex' : 'copilot';
}

export interface CopilotRun {
  /** Agent CLI; defaults to `copilot`. */
  engine?: Engine;
  prompt: string;
  cwd: string;
  model: string;
  /** Start a new session with this id (lead first turn; Codex picks its own id and returns it). */
  sessionId?: string;
  /** Continue this session (lead next turns). */
  resume?: string;
  /** Extra flags (permissions). */
  flags: string[];
  /** Reasoning effort (low, medium, high…); the CLI's own default when absent or `auto`. */
  effort?: string;
  timeoutMs: number;
  /** Executable; defaults to `copilot` or `claude` depending on the engine (override for tests). */
  bin?: string;
  /** Arguments placed before the CLI's own (for example a script run by `node` in tests). */
  binArgs?: string[];
  signal?: AbortSignal;
  /** Copilot CLI home (COPILOT_HOME) for this run; the person's own by default. */
  home?: string;
  /**
   * What the agent does while it works (thoughts, tools, messages), as it happens: read from the
   * JSON events of Claude Code and Codex, and from the session file Copilot CLI keeps anyway.
   */
  onActivity?: (activity: Activity) => void;
  /**
   * The model the CLI says it uses (`claude-opus-5-5` for `opus`, the model `auto` picked…), as
   * soon as it says so; again if it changes. An error in it is ignored.
   */
  onModel?: (model: string) => void;
  /** Variables added to the CLI's environment. */
  env?: Record<string, string>;
  /**
   * True while the agent waits for the person (a command to approve): that time does not count
   * against `timeoutMs`, so a person away for a while does not end the turn.
   */
  paused?: () => boolean;
}

/**
 * What one CLI call consumed, as the CLI reports it. Tokens for every engine; Copilot CLI adds its
 * premium requests and AI credits, Claude Code a cost in dollars (an estimate on a subscription).
 */
export interface Usage {
  inputTokens: number;
  outputTokens: number;
  /** Input tokens served from the prompt cache (part of inputTokens for Copilot and Codex). */
  cachedTokens: number;
  premiumRequests?: number;
  aiCredits?: number;
  costUsd?: number;
}

/** Account usage limit Claude Code reports with a call (`rate_limit_event`). */
export interface UsageLimit {
  /** `allowed`, `allowed_warning` or `rejected`. */
  status: string;
  /** Which limit (`five_hour`, `seven_day`…), when given. */
  kind?: string;
  /** Share used, 0 to 1, when given. */
  utilization?: number;
  /** When the limit resets (ms since the epoch), when given. */
  resetsAt?: number;
}

export interface CopilotResult {
  code: number | null;
  stdout: string;
  stderr: string;
  ms: number;
  timedOut: boolean;
  /** Session the CLI reports (Codex: the thread it started or resumed). */
  sessionId?: string;
  /** What the call consumed, when the CLI reported it. */
  usage?: Usage;
  limit?: UsageLimit;
  /** The model the CLI said it used last, when it said so. */
  model?: string;
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/** Sum of usages; undefined when there is none. */
export function addUsage(a: Usage | undefined, b: Usage | undefined): Usage | undefined {
  if (!a || !b) return a ?? b;
  const optional = (x?: number, y?: number): number | undefined => (x === undefined && y === undefined ? undefined : (x ?? 0) + (y ?? 0));
  return {
    inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, cachedTokens: a.cachedTokens + b.cachedTokens,
    premiumRequests: optional(a.premiumRequests, b.premiumRequests), aiCredits: optional(a.aiCredits, b.aiCredits), costUsd: optional(a.costUsd, b.costUsd),
  };
}

/**
 * Copilot CLI's `--usage-output-file` JSON: premium requests, AI credits (10^9 nano AIU each) and,
 * per model, input (cache reads included), output, cache and reasoning tokens.
 */
export function copilotUsage(json: string): Usage | undefined {
  let data: { totalPremiumRequestCost?: unknown; totalNanoAiu?: unknown; modelMetrics?: Record<string, { usage?: Record<string, unknown> }> };
  try { data = JSON.parse(json); } catch { return undefined; }
  if (!data || typeof data !== 'object') return undefined;
  const usage: Usage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  for (const metric of Object.values(data.modelMetrics ?? {})) {
    usage.inputTokens += count(metric?.usage?.inputTokens);
    usage.outputTokens += count(metric?.usage?.outputTokens);
    usage.cachedTokens += count(metric?.usage?.cacheReadTokens);
  }
  if (typeof data.totalPremiumRequestCost === 'number') usage.premiumRequests = data.totalPremiumRequestCost;
  if (typeof data.totalNanoAiu === 'number' && data.totalNanoAiu > 0) usage.aiCredits = data.totalNanoAiu / 1e9;
  return usage;
}

/** Names that are no model: a placeholder, or Claude Code's synthetic messages. */
const NOT_A_MODEL = new Set(['auto', 'none', 'default', '<synthetic>']);
const modelName = (value: unknown): string | undefined =>
  (typeof value === 'string' && value.trim() && !NOT_A_MODEL.has(value.trim()) ? value.trim() : undefined);

/**
 * The model named in one JSON event of an agent CLI, if any: Claude Code's `system/init` and its
 * assistant messages; Copilot CLI's session events (the model chosen at the start or resume, then
 * the one of each answer); the `turn_context` of a Codex session file (`~/.codex/sessions`).
 */
export function eventModel(event: unknown): string | undefined {
  const e = event as { type?: string; subtype?: string; model?: unknown; message?: { model?: unknown }; data?: Record<string, unknown>; payload?: { model?: unknown } };
  if (!e || typeof e !== 'object') return undefined;
  if (e.type === 'system' && e.subtype === 'init') return modelName(e.model);
  if (e.type === 'assistant') return modelName(e.message?.model);
  if (e.type === 'assistant.message' || e.type === 'session.tool_baseline') return modelName(e.data?.model);
  if (e.type === 'session.start' || e.type === 'session.resume') return modelName(e.data?.selectedModel);
  if (e.type === 'turn_context') return modelName(e.payload?.model);
  return undefined;
}

/** The last model named in a JSON-lines file (a Copilot or Codex session), or undefined. */
export function fileModel(file: string): string | undefined {
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch { return undefined; }
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('odel')) continue;
    try {
      const model = eventModel(JSON.parse(lines[i]));
      if (model) return model;
    } catch { /* a line being written */ }
  }
  return undefined;
}

/**
 * The file Codex keeps for the session (thread) `threadId`:
 * `$CODEX_HOME/sessions/YYYY/MM/DD/rollout-…-<threadId>.jsonl`, looked for in the latest days.
 */
export function codexSessionFile(threadId: string, home = process.env.CODEX_HOME || join(homedir(), '.codex')): string | undefined {
  const root = join(home, 'sessions');
  const desc = (dir: string): string[] => { try { return readdirSync(dir).filter((name) => /^\d+$/.test(name)).sort().reverse(); } catch { return []; } };
  let days = 0;
  for (const year of desc(root)) {
    for (const month of desc(join(root, year))) {
      for (const day of desc(join(root, year, month))) {
        const dir = join(root, year, month, day);
        let names: string[] = [];
        try { names = readdirSync(dir); } catch { /* gone */ }
        const name = names.find((n) => n.endsWith(`${threadId}.jsonl`));
        if (name) return join(dir, name);
        if (++days >= 3) return undefined;
      }
    }
  }
  return undefined;
}

/**
 * The model of Copilot CLI's `--usage-output-file`: the one of its metrics that wrote the most
 * (a call may use a second, small model on the side).
 */
export function copilotUsageModel(json: string): string | undefined {
  let data: { modelMetrics?: Record<string, { usage?: Record<string, unknown> }> };
  try { data = JSON.parse(json); } catch { return undefined; }
  const metrics = Object.entries(data?.modelMetrics ?? {}).filter(([name]) => modelName(name));
  metrics.sort((a, b) => count(b[1]?.usage?.outputTokens) - count(a[1]?.usage?.outputTokens));
  return metrics[0]?.[0];
}

/**
 * Reads Claude Code's `stream-json` events: the answer and session of its `result` event, its
 * usage and cost, and the last account limit reported. Output that is not JSON (an older CLI, a
 * crash) is kept as the answer; an error result goes to the errors.
 */
export function claudeOutput(events: string): { text: string; errors: string[]; failed: boolean; sessionId?: string; usage?: Usage; limit?: UsageLimit; model?: string } {
  const lines = events.split(/\r?\n/).filter((line) => line.trim());
  const parsed = lines.flatMap((line) => { try { const value = JSON.parse(line); return value && typeof value === 'object' ? [value] : []; } catch { return []; } });
  const model = parsed.map(eventModel).findLast(Boolean);
  const result = parsed.findLast((event) => event.type === 'result');
  if (!result) return { text: parsed.length > 0 ? '' : events, errors: parsed.length > 0 ? lines.filter((line) => !line.trim().startsWith('{')) : [], failed: false, ...(model ? { model } : {}) };
  const u = result.usage ?? {};
  const usage: Usage = {
    inputTokens: count(u.input_tokens) + count(u.cache_read_input_tokens) + count(u.cache_creation_input_tokens),
    outputTokens: count(u.output_tokens), cachedTokens: count(u.cache_read_input_tokens),
    ...(typeof result.total_cost_usd === 'number' ? { costUsd: result.total_cost_usd } : {}),
  };
  const info = parsed.findLast((event) => event.type === 'rate_limit_event')?.rate_limit_info;
  const limit: UsageLimit | undefined = info && typeof info.status === 'string' ? {
    status: info.status,
    ...(typeof info.rateLimitType === 'string' ? { kind: info.rateLimitType } : {}),
    ...(typeof info.utilization === 'number' ? { utilization: info.utilization } : {}),
    ...(typeof info.resetsAt === 'number' ? { resetsAt: info.resetsAt < 1e12 ? info.resetsAt * 1000 : info.resetsAt } : {}),
  } : undefined;
  const text = typeof result.result === 'string' ? result.result : '';
  const failed = result.is_error === true;
  return { text: failed ? '' : text, errors: failed ? [text || String(result.subtype ?? 'error')] : [], failed, sessionId: result.session_id, usage, limit, ...(model ? { model } : {}) };
}

/** Reasoning efforts each engine accepts (the model may support fewer). */
export const EFFORTS: Record<Engine, string[]> = {
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  copilot: ['low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['minimal', 'low', 'medium', 'high', 'xhigh'],
};

/**
 * The effort to pass, if any: `auto`, empty or a level the engine does not know passes none, nor
 * does Copilot's `auto` model, which refuses any (« Reasoning effort is not supported when using
 * the "auto" model »): an action started before the panel stopped asking still goes on.
 */
export function effortOf(run: { engine?: Engine; effort?: string; model?: string }): string | undefined {
  const engine = run.engine ?? 'copilot';
  if (!effortAllowed(engine, run.model)) return undefined;
  const effort = String(run.effort ?? '').trim().toLowerCase();
  return EFFORTS[engine].includes(effort) ? effort : undefined;
}

/** False when the engine's model takes no effort at all: Copilot's `auto`. */
export function effortAllowed(engine: Engine, model?: string): boolean {
  return !(engine === 'copilot' && String(model ?? '').trim().toLowerCase() === 'auto');
}

/** The effort flag of the run's CLI (Claude Code `--effort`, Copilot CLI `--reasoning-effort`, Codex a config key). */
export function effortArgs(run: { engine?: Engine; effort?: string }): string[] {
  const effort = effortOf(run);
  if (!effort) return [];
  if (run.engine === 'claude') return ['--effort', effort];
  if (run.engine === 'codex') return ['-c', `model_reasoning_effort="${effort}"`];
  return ['--reasoning-effort', effort];
}

export function copilotArgs(run: CopilotRun, usageFile?: string): string[] {
  const args = ['-p', run.prompt, '-s', '--model', run.model, ...effortArgs(run)];
  if (run.sessionId) args.push(`--session-id=${run.sessionId}`);
  if (run.resume) args.push(`--resume=${run.resume}`);
  if (usageFile) args.push('--usage-output-file', usageFile);
  return [...args, ...run.flags];
}

/**
 * Claude Code arguments. `auto` leaves the model to Claude Code's own default. The extra flags come
 * last: variadic options such as `--disallowedTools` would otherwise swallow the following words.
 */
export function claudeArgs(run: CopilotRun): string[] {
  return [
    '-p', run.prompt, '--output-format', 'stream-json', '--verbose',
    ...(run.model && run.model !== 'auto' ? ['--model', run.model] : []),
    ...effortArgs(run),
    ...(run.sessionId ? ['--session-id', run.sessionId] : []),
    ...(run.resume ? ['--resume', run.resume] : []),
    ...run.flags,
  ];
}

/**
 * Codex CLI arguments: `codex exec` (or `codex exec resume <id>`) with JSON events on stdout and
 * the prompt on stdin (`-`), which avoids the command line's length and quoting limits. Codex
 * chooses the session id itself: it is read from the events (see codexOutput). `auto` leaves the
 * model to the person's Codex configuration (~/.codex/config.toml: provider, local model…).
 */
export function codexArgs(run: CopilotRun): string[] {
  return [
    'exec', ...(run.resume ? ['resume'] : []),
    '--json', '--skip-git-repo-check',
    ...(run.model && run.model !== 'auto' ? ['-m', run.model] : []),
    ...effortArgs(run),
    ...run.flags,
    ...(run.resume ? [run.resume] : []),
    '-',
  ];
}

/** Arguments for the run's engine; `usageFile`: where Copilot CLI writes what the call consumed. */
export function engineArgs(run: CopilotRun, usageFile?: string): string[] {
  return run.engine === 'claude' ? claudeArgs(run) : run.engine === 'codex' ? codexArgs(run) : copilotArgs(run, usageFile);
}

/**
 * Reads Codex's JSON events: the session (thread) id, the agent's last message (its answer, as
 * stdout is for the other CLIs) and the errors. Lines that are not JSON are kept as errors.
 */
export function codexOutput(events: string): { sessionId?: string; text: string; errors: string[]; failed: boolean; usage?: Usage } {
  let sessionId: string | undefined;
  let text = '';
  let failed = false;
  let usage: Usage | undefined;
  const errors: string[] = [];
  for (const line of events.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event: { type?: string; thread_id?: string; message?: string; error?: { message?: string }; item?: { type?: string; text?: string }; usage?: Record<string, unknown> };
    try {
      event = JSON.parse(line);
    } catch {
      errors.push(line);
      continue;
    }
    if (event.type === 'turn.completed' && event.usage && typeof event.usage === 'object') {
      usage = addUsage(usage, {
        inputTokens: count(event.usage.input_tokens), outputTokens: count(event.usage.output_tokens), cachedTokens: count(event.usage.cached_input_tokens),
      });
    }
    if (event.type === 'thread.started' && event.thread_id) sessionId = event.thread_id;
    else if (event.type === 'item.completed' && event.item?.type === 'agent_message') text = event.item.text ?? '';
    else if (event.type === 'turn.failed') {
      failed = true;
      errors.push(event.error?.message ?? 'turn failed');
    } else if (event.type === 'error' && event.message && !/^Reconnecting\.\.\./.test(event.message)) errors.push(event.message);
  }
  return { sessionId, text, errors, failed, usage };
}

/**
 * `convert`, also telling `onModel` each model an event names (the same one once). For the live
 * watchers: an error in `onModel` is ignored.
 */
export function watchingModel(convert: (event: unknown) => Activity[], onModel?: (model: string) => void, hasActivity = true): (event: unknown) => Activity[] {
  let last: string | undefined;
  return (event) => {
    const model = onModel ? eventModel(event) : undefined;
    if (model && model !== last) {
      last = model;
      try { onModel!(model); } catch { /* the watcher's problem */ }
    }
    return hasActivity ? convert(event) : [];
  };
}

/**
 * Reads what the agent does as it works: Claude Code and Codex write it on stdout (JSON lines),
 * Copilot CLI in its session's events file, followed from where it stands. An error in `on` is
 * ignored: watching never stops the run. The model the CLI names goes to `run.onModel`.
 */
function liveActivity(run: CopilotRun, codex: boolean, claude: boolean, on: (activity: Activity) => void): { stdout(chunk: string): void; stop(): void } {
  const safe = (activity: Activity): void => { try { on(activity); } catch { /* the watcher's problem */ } };
  const watch = (convert: (event: unknown) => Activity[]) => watchingModel(convert, run.onModel, !!run.onActivity);
  let stopped = false;
  if (codex || claude) {
    const lines = lineReader();
    const handle = activityLines(watch(codex ? codexActivity : claudeActivity), safe);
    return { stdout: (chunk) => handle(lines.push(chunk)), stop: () => { if (!stopped) { stopped = true; handle(lines.end()); } } };
  }
  const id = run.sessionId ?? run.resume;
  if (!id) return { stdout: () => {}, stop: () => {} };
  const home = run.home ?? process.env.COPILOT_HOME ?? join(homedir(), '.copilot');
  const follower = followFile(join(copilotSessionsDir(home), id, 'events.jsonl'), activityLines(watch(copilotActivity), safe));
  return { stdout: () => {}, stop: () => { if (!stopped) { stopped = true; follower.stop(); } } };
}

export function runCopilot(run: CopilotRun): Promise<CopilotResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    if (run.signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: 'stopped', ms: 0, timedOut: false });
      return;
    }
    const codex = run.engine === 'codex';
    const claude = run.engine === 'claude';
    const usageFile = !codex && !claude ? join(tmpdir(), `egm-office-usage-${randomUUID()}.json`) : undefined;
    const base = run.home ? { ...process.env, COPILOT_HOME: run.home } : codex ? codexEnv(process.env) : process.env;
    const env = run.env ? { ...base, ...run.env } : base;
    const child = spawn(run.bin ?? engineCommand(run.engine), [...(run.binArgs ?? []), ...engineArgs(run, usageFile)], {
      cwd: run.cwd,
      env,
      windowsHide: true,
      ...groupOptions(),
      stdio: [codex ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });
    if (codex) {
      child.stdin!.on('error', () => { /* the CLI ended before reading it: its exit code tells */ });
      child.stdin!.end(run.prompt, 'utf8');
    }
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const live = run.onActivity || run.onModel ? liveActivity(run, codex, claude, run.onActivity ?? (() => {})) : undefined;
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; live?.stdout(chunk); });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
    const stop = (): void => { killTree(child); };
    // The time spent waiting for the person (paused) does not count.
    let waited = 0;
    let last = Date.now();
    const TICK = Math.min(1000, run.timeoutMs);
    const timer = setInterval(() => {
      const now = Date.now();
      if (run.paused?.()) waited += now - last;
      last = now;
      if (now - started - waited >= run.timeoutMs) { timedOut = true; stop(); }
    }, TICK);
    run.signal?.addEventListener('abort', stop, { once: true });
    const finish = (code: number | null): void => {
      live?.stop();
      clearInterval(timer);
      run.signal?.removeEventListener('abort', stop);
      const ms = Date.now() - started;
      // The model the CLI used: its session file (Copilot: before the session is forgotten; Codex,
      // whose JSON events never name it), else its usage file or its own events (Claude Code).
      const told = (model: string | undefined): string | undefined => {
        if (model) { try { run.onModel?.(model); } catch { /* the watcher's problem */ } }
        return model;
      };
      if (usageFile) {
        let usage: Usage | undefined;
        let json = '';
        try { json = readFileSync(usageFile, 'utf8'); usage = copilotUsage(json); } catch { /* not written (stopped, older CLI) */ }
        rmSync(usageFile, { force: true });
        const id = run.sessionId ?? run.resume;
        const home = run.home ?? process.env.COPILOT_HOME ?? join(homedir(), '.copilot');
        const model = told((id ? fileModel(join(copilotSessionsDir(home), id, 'events.jsonl')) : undefined) ?? copilotUsageModel(json));
        resolve({ code, stdout: stdout.trim(), stderr: stderr.trim(), ms, timedOut, ...(usage ? { usage } : {}), ...(model ? { model } : {}) });
        return;
      }
      const out = codex ? codexOutput(stdout) : claudeOutput(stdout);
      const thread = codex ? out.sessionId : undefined;
      const model = codex ? told(thread ? fileModel(codexSessionFile(thread) ?? '') : undefined) : 'model' in out ? out.model : undefined;
      resolve({
        code: code === 0 && out.failed ? 1 : code, stdout: out.text.trim(),
        stderr: [...out.errors, stderr.trim()].filter(Boolean).join('\n'),
        ms, timedOut, ...(codex ? { sessionId: out.sessionId } : {}),
        ...(out.usage ? { usage: out.usage } : {}), ...('limit' in out && out.limit ? { limit: out.limit } : {}),
        ...(model ? { model } : {}),
      });
    };
    child.on('error', (error) => { stderr += String(error); finish(null); });
    child.on('close', finish);
  });
}

/** Flags for the lead (Elephant): reads and writes the project, no shell, no hidden subagents. */
export function leadFlags(): string[] {
  return [
    '--allow-all-tools', '--no-ask-user', '--deny-tool=shell',
    '--excluded-tools', 'task', 'run_dynamic_workflow', 'write_agent',
  ];
}

/**
 * Flags for the lead through `copilot --acp` (egmOffice.elephantCommands = ask, see acp.ts): file
 * reads and edits run freely, anything else that needs a permission (a shell command, a URL, an MCP
 * tool, a file outside the project and `dirs`) is asked to the person. No memory, no question
 * tool, no hidden subagents, as with `copilot -p`.
 */
export function copilotAcpLeadFlags(dirs: string[] = []): string[] {
  return [
    '--no-ask-user', '--allow-tool=write', '--allow-tool=read', '--deny-tool=memory',
    ...dirs.flatMap((dir) => ['--add-dir', dir]),
    '--excluded-tools', 'task', 'run_dynamic_workflow', 'write_agent',
  ];
}

/** Flags for a Goldfish reviewer: read-only, no shell, no subagents; its answer is stdout. */
export function goldfishFlags(): string[] {
  return [
    '--allow-all-tools', '--no-ask-user', '--deny-tool=shell', '--deny-tool=write', '--deny-tool=memory',
    '--excluded-tools', 'task', 'run_dynamic_workflow', 'write_agent',
  ];
}

/**
 * Engine flags for the lead (Elephant). `dirs`: extra readable directories (the EGM package), Claude
 * only. `approvals`: Claude only, the MCP config of the approval server (approval-mcp.mjs): the
 * Elephant may then run commands, each one approved by the person in the panel.
 */
export function leadFlagsFor(engine: Engine | undefined, dirs: string[] = [], approvals?: string): string[] {
  return engine === 'claude' ? claudeLeadFlags(dirs, approvals) : engine === 'codex' ? codexLeadFlags() : leadFlags();
}

/** The approval tool Claude Code calls for each permission prompt (server `egm_office`). */
export const APPROVAL_TOOL = 'mcp__egm_office__approve';

/**
 * Engine flags for a Goldfish reviewer. `dirs`: the EGM package, readable even outside the project
 * (a user install lives in `~/.copilot`, which is no longer the reviewer's Copilot CLI home).
 */
export function goldfishFlagsFor(engine: Engine | undefined, dirs: string[] = []): string[] {
  if (engine === 'claude') return claudeGoldfishFlags(dirs);
  if (engine === 'codex') return codexGoldfishFlags();
  return [...goldfishFlags(), ...dirs.flatMap((dir) => ['--add-dir', dir])];
}

const addDirs = (dirs: string[]): string[] => (dirs.length > 0 ? ['--add-dir', ...dirs] : []);

/**
 * Claude Code lead: no permission prompt (none can be answered in `-p`), reads the EGM package
 * outside the project, writes the project and its dispatch files; no shell (Bash, and PowerShell
 * on Windows), no subagent, no plugin skill, no interactive question tool, no MCP server.
 */
export function claudeLeadFlags(dirs: string[] = [], approvals?: string): string[] {
  // With the approval server: file reads and edits run freely (acceptEdits), anything else that
  // needs a permission (a shell command) is asked to the person through APPROVAL_TOOL.
  if (approvals) {
    return [
      '--permission-mode', 'acceptEdits', '--strict-mcp-config', '--mcp-config', approvals,
      '--permission-prompt-tool', APPROVAL_TOOL, ...addDirs(dirs),
      '--disallowedTools', 'Task', 'Agent', 'Skill', 'AskUserQuestion', 'NotebookEdit',
    ];
  }
  return [
    '--permission-mode', 'bypassPermissions', '--strict-mcp-config', ...addDirs(dirs),
    '--disallowedTools', 'Bash', 'PowerShell', 'Task', 'Agent', 'Skill', 'AskUserQuestion', 'NotebookEdit',
  ];
}

/**
 * Claude Code Goldfish reviewer: read-only (no Edit, Write or NotebookEdit), no shell, no subagent,
 * no MCP server, nothing kept on disk; its answer is stdout.
 */
export function claudeGoldfishFlags(dirs: string[] = []): string[] {
  return [
    '--permission-mode', 'bypassPermissions', '--no-session-persistence', '--strict-mcp-config', ...addDirs(dirs),
    '--disallowedTools', 'Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Task', 'Agent', 'Skill', 'AskUserQuestion',
  ];
}

/**
 * Environment of a Codex process. On Windows, Codex runs its shell as PowerShell under a
 * restricted token, and prefers `pwsh` when the PATH has it: the Microsoft Store's `pwsh.exe`
 * alias (in a WindowsApps folder) cannot start under that token ("Access denied"), so those
 * folders are left out and Codex falls back to an installed PowerShell 7 or Windows PowerShell.
 */
export function codexEnv(env: NodeJS.ProcessEnv, platform = process.platform): NodeJS.ProcessEnv {
  if (platform !== 'win32') return env;
  const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'Path';
  const kept = String(env[key] ?? '').split(';').filter((dir) => dir && !/[\\/]WindowsApps[\\/]?$/i.test(dir.trim()));
  return { ...env, [key]: kept.join(';') };
}

/** On Windows, Codex's sandbox needs a mode: `unelevated` works without administrator rights. */
const CODEX_WINDOWS = process.platform === 'win32' ? ['-c', 'windows.sandbox="unelevated"'] : [];

/**
 * Codex features turned off for every EGM Office run: subagents (the engine runs the Goldfish),
 * plugins (an installed EGM plugin would bring its own workflow), hooks, apps, browser and
 * computer use. No question can be answered in `codex exec`: approvals are never asked.
 */
const CODEX_COMMON = [
  '-c', 'approval_policy="never"', ...CODEX_WINDOWS,
  '--disable', 'multi_agent', '--disable', 'multi_agent_v2', '--disable', 'plugins', '--disable', 'hooks',
  '--disable', 'apps', '--disable', 'browser_use', '--disable', 'computer_use',
];

/**
 * Codex lead: writes the project in the workspace-write sandbox (no network, nothing written
 * outside the project). Codex reads files through its shell, which therefore stays: the guide
 * tells the lead to use it only to read (see CODEX_NOTE in protocol.ts). The sandbox reads the
 * whole disk, so the EGM package needs no extra directory.
 */
export function codexLeadFlags(): string[] {
  return ['-c', 'sandbox_mode="workspace-write"', ...CODEX_COMMON];
}

/** Codex Goldfish reviewer: read-only sandbox, nothing kept on disk; its answer is its last message. */
export function codexGoldfishFlags(): string[] {
  return ['-c', 'sandbox_mode="read-only"', '--ephemeral', ...CODEX_COMMON];
}
