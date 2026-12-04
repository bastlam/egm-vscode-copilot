// Runs the agent CLI in non-interactive mode and captures its answer: GitHub Copilot CLI
// (`copilot -p`, the default) or Claude Code (`claude -p`).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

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

/** Which agent CLI runs the lead and the Goldfish reviewers. */
export type Engine = 'copilot' | 'claude';

export const ENGINE_NAMES: Record<Engine, string> = { copilot: 'Copilot CLI', claude: 'Claude Code' };

export interface CopilotRun {
  /** Agent CLI; defaults to `copilot`. */
  engine?: Engine;
  prompt: string;
  cwd: string;
  model: string;
  /** Start a new session with this id (lead first turn). */
  sessionId?: string;
  /** Continue this session (lead next turns). */
  resume?: string;
  /** Extra flags (permissions). */
  flags: string[];
  timeoutMs: number;
  /** Executable; defaults to `copilot` or `claude` depending on the engine (override for tests). */
  bin?: string;
  /** Arguments placed before the CLI's own (for example a script run by `node` in tests). */
  binArgs?: string[];
  signal?: AbortSignal;
  /** Copilot CLI home (COPILOT_HOME) for this run; the person's own by default. */
  home?: string;
}

export interface CopilotResult {
  code: number | null;
  stdout: string;
  stderr: string;
  ms: number;
  timedOut: boolean;
}

export function copilotArgs(run: CopilotRun): string[] {
  const args = ['-p', run.prompt, '-s', '--model', run.model];
  if (run.sessionId) args.push(`--session-id=${run.sessionId}`);
  if (run.resume) args.push(`--resume=${run.resume}`);
  return [...args, ...run.flags];
}

/**
 * Claude Code arguments. `auto` leaves the model to Claude Code's own default. The extra flags come
 * last: variadic options such as `--disallowedTools` would otherwise swallow the following words.
 */
export function claudeArgs(run: CopilotRun): string[] {
  return [
    '-p', run.prompt,
    ...(run.model && run.model !== 'auto' ? ['--model', run.model] : []),
    ...(run.sessionId ? ['--session-id', run.sessionId] : []),
    ...(run.resume ? ['--resume', run.resume] : []),
    ...run.flags,
  ];
}

/** Arguments for the run's engine. */
export function engineArgs(run: CopilotRun): string[] {
  return run.engine === 'claude' ? claudeArgs(run) : copilotArgs(run);
}

export function runCopilot(run: CopilotRun): Promise<CopilotResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    if (run.signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: 'stopped', ms: 0, timedOut: false });
      return;
    }
    const child = spawn(run.bin ?? (run.engine === 'claude' ? 'claude' : 'copilot'), [...(run.binArgs ?? []), ...engineArgs(run)], {
      cwd: run.cwd,
      env: run.home ? { ...process.env, COPILOT_HOME: run.home } : process.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
    const stop = (): void => { child.kill(); };
    const timer = setTimeout(() => { timedOut = true; stop(); }, run.timeoutMs);
    run.signal?.addEventListener('abort', stop, { once: true });
    const finish = (code: number | null): void => {
      clearTimeout(timer);
      run.signal?.removeEventListener('abort', stop);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim(), ms: Date.now() - started, timedOut });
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

/** Flags for a Goldfish reviewer: read-only, no shell, no subagents; its answer is stdout. */
export function goldfishFlags(): string[] {
  return [
    '--allow-all-tools', '--no-ask-user', '--deny-tool=shell', '--deny-tool=write', '--deny-tool=memory',
    '--excluded-tools', 'task', 'run_dynamic_workflow', 'write_agent',
  ];
}

/** Engine flags for the lead (Elephant). `dirs`: extra readable directories (the EGM package), Claude only. */
export function leadFlagsFor(engine: Engine | undefined, dirs: string[] = []): string[] {
  return engine === 'claude' ? claudeLeadFlags(dirs) : leadFlags();
}

/**
 * Engine flags for a Goldfish reviewer. `dirs`: the EGM package, readable even outside the project
 * (a user install lives in `~/.copilot`, which is no longer the reviewer's Copilot CLI home).
 */
export function goldfishFlagsFor(engine: Engine | undefined, dirs: string[] = []): string[] {
  return engine === 'claude' ? claudeGoldfishFlags(dirs) : [...goldfishFlags(), ...dirs.flatMap((dir) => ['--add-dir', dir])];
}

const addDirs = (dirs: string[]): string[] => (dirs.length > 0 ? ['--add-dir', ...dirs] : []);

/**
 * Claude Code lead: no permission prompt (none can be answered in `-p`), reads the EGM package
 * outside the project, writes the project and its dispatch files; no shell (Bash, and PowerShell
 * on Windows), no subagent, no plugin skill, no interactive question tool, no MCP server.
 */
export function claudeLeadFlags(dirs: string[] = []): string[] {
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
