// Runs GitHub Copilot CLI in non-interactive mode (`copilot -p`) and captures its answer.
import { spawn } from 'node:child_process';

export interface CopilotRun {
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
  /** Executable; defaults to `copilot` (override for tests). */
  bin?: string;
  /** Arguments placed before Copilot's own (for example a script run by `node` in tests). */
  binArgs?: string[];
  signal?: AbortSignal;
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

export function runCopilot(run: CopilotRun): Promise<CopilotResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    if (run.signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: 'stopped', ms: 0, timedOut: false });
      return;
    }
    const child = spawn(run.bin ?? 'copilot', [...(run.binArgs ?? []), ...copilotArgs(run)], {
      cwd: run.cwd,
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
