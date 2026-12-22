// The Codex CLI Elephant with commands the person approves: `codex app-server` (experimental,
// JSON-RPC over stdio) instead of `codex exec`, which can never ask for an approval.
//
// One process per lead turn, like `codex exec`: initialize, then thread/start (first turn) or
// thread/resume (next turns; a thread `codex exec` started resumes too), then turn/start. The
// thread runs with the approval policy `untrusted` (only commands Codex knows to be read-only run
// without asking) and approvals reviewed by the user, never by Codex's automatic reviewer: every
// other command comes as item/commandExecution/requestApproval, goes to `approve` (the panel),
// and nothing runs before the answer. The workspace-write sandbox stays: an allowed command still
// cannot write outside the project or reach the network.
//
// A refusal is answered `decline` (Codex goes on without the command) and the person's words are
// added to the turn (turn/steer). When Codex only offers `cancel` (which ends its turn), the
// refusal is given as a new prompt of the same thread, as with Copilot CLI (see acp.ts).
import { spawn } from 'node:child_process';
import { isAbsolute, relative, resolve } from 'node:path';
import { type Activity, ACTIVITY_MAX, lineReader, toolSummary } from './activity.ts';
import { type ApprovalAnswer, type ApprovalRequest, refusalPrompt } from './acp.ts';
import { type CopilotResult, type CopilotRun, type Usage, codexEnv, codexSessionFile, effortOf, fileModel } from './copilot.ts';
import { groupOptions, killTree } from './kill.ts';

export interface CodexServerRun extends CopilotRun {
  /** Asks the person; settles with their choice (a refusal when the turn ends first). */
  approve: (request: ApprovalRequest) => Promise<ApprovalAnswer>;
  /** The project first, then other directories whose reads need no approval (the EGM package). */
  roots: string[];
}

/** Oldest Codex CLI whose app-server EGM Office was checked against (protocol v2 approvals). */
export const CODEX_SERVER_MIN = [0, 175, 0] as const;

/** Version in the app-server's user agent (`<client>/0.175.0 (Windows …)`), if any. */
export function codexServerVersion(userAgent: unknown): number[] | undefined {
  const match = /\/(\d+)\.(\d+)\.(\d+)/.exec(String(userAgent ?? ''));
  return match ? match.slice(1, 4).map(Number) : undefined;
}

/** True when this app-server version is one EGM Office can drive. */
export function codexServerSupported(version: number[] | undefined): boolean {
  if (!version) return false;
  for (let i = 0; i < 3; i += 1) {
    if (version[i] !== CODEX_SERVER_MIN[i]) return version[i] > CODEX_SERVER_MIN[i];
  }
  return true;
}

/**
 * Arguments of the lead's `codex app-server` process. Features are turned off as for `codex exec`
 * (see codexLeadFlags); the approval policy, the reviewer and the sandbox go with the thread.
 */
export function codexServerArgs(platform = process.platform): string[] {
  return [
    'app-server', ...(platform === 'win32' ? ['-c', 'windows.sandbox="unelevated"'] : []),
    '--disable', 'multi_agent', '--disable', 'multi_agent_v2', '--disable', 'plugins', '--disable', 'hooks',
    '--disable', 'apps', '--disable', 'browser_use', '--disable', 'computer_use',
  ];
}

/** Thread settings of the lead: commands asked to the person, project writable, model chosen. */
export function codexThreadSettings(run: { cwd: string; model: string }): Record<string, unknown> {
  return {
    cwd: run.cwd, approvalPolicy: 'untrusted', approvalsReviewer: 'user', sandbox: 'workspace-write',
    ...(run.model && run.model !== 'auto' ? { model: run.model } : {}),
  };
}

const inside = (path: string, roots: string[]): boolean => roots.some((root) => {
  const rel = relative(resolve(root), resolve(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
});

/**
 * True when a command needs no person: Codex understood every part of it as reading, listing or
 * searching files (its `commandActions`), and those files lie in the project or the EGM package.
 * A command Codex could not read (`unknown`) is always asked.
 */
export function freeCommand(actions: unknown, cwd: string, roots: string[]): boolean {
  if (!Array.isArray(actions) || actions.length === 0) return false;
  return actions.every((action) => {
    const a = (action ?? {}) as { type?: unknown; path?: unknown };
    if (!['read', 'listFiles', 'search'].includes(String(a.type))) return false;
    if (a.path === undefined || a.path === null || a.path === '') return a.type !== 'read' && inside(cwd, roots);
    return typeof a.path === 'string' && inside(resolve(cwd, a.path), roots);
  });
}

/**
 * The command as the person reads it: without the shells Codex wraps it in (`"…\pwsh.exe" -Command`,
 * `cmd.exe /c`, `bash -lc`, sometimes nested), which are the same for every command.
 */
export function shownCommand(command: string): string {
  let shown = command.trim();
  for (let depth = 0; depth < 4; depth += 1) {
    const match = /^(?:"[^"]*[\\/])?(?:[^\s"]*[\\/])?(?:pwsh|powershell|cmd|bash|zsh|sh)(?:\.exe)?"?\s+(?:-NoProfile\s+)?(?:-Command|-lc|-c|\/c)\s+([\s\S]+)$/i.exec(shown);
    let inner = match ? match[1].trim() : shown;
    // A quoted script ('…', or "…" with \" inside) is shown without its quotes.
    if (/^'[^']*'$/.test(inner)) inner = inner.slice(1, -1);
    else if (/^"(?:[^"\\]|\\.)*"$/.test(inner)) inner = inner.slice(1, -1).replace(/\\(["\\])/g, '$1');
    if (inner === shown) break;
    shown = inner.trim();
  }
  return shown;
}

/**
 * True for a simple read on Windows, where Codex reads no command run through cmd.exe or
 * PowerShell (every one is `unknown`): `type`, `Get-Content` (cat, gc), `dir`, `ls`
 * (Get-ChildItem, gci), `findstr` or `rg` alone (no operator, redirection, variable or
 * `rg --pre`, which runs a program), on paths in the project or the EGM package.
 */
export function freeWindowsRead(command: string, cwd: string, roots: string[]): boolean {
  const shown = shownCommand(command);
  if (/[&|<>^%!`$;\n\r]/.test(shown)) return false;
  const words = shown.match(/"[^"]*"|\S+/g) ?? [];
  if (!/^(type|cat|gc|Get-Content|dir|ls|gci|Get-ChildItem|findstr|rg)$/i.test(words[0] ?? '')) return false;
  if (words.some((word) => /^--pre(=|-glob|$)/i.test(word))) return false;
  return words.slice(1).every((word) => {
    const value = word.replace(/^"|"$/g, '');
    if (/^-{1,2}[\w-]+$/.test(value) || /^\/[a-z?]{1,2}$/i.test(value)) return true; // an option (-n, /b)
    if (!/[\\/.:]/.test(value)) return true; // a pattern, or a name in the working directory
    // Anything that looks like a path (a pattern with a dot too) must stay inside the roots.
    return inside(resolve(cwd, value), roots);
  });
}

const clip = (text: string, max = ACTIVITY_MAX): string => (text.length > max ? `${text.slice(0, max)}…` : text);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/** What one app-server notification shows of the agent's work (items started and completed). */
export function codexServerActivity(message: { method?: string; params?: any }): Activity[] {
  const done = message.method === 'item/completed';
  if (!done && message.method !== 'item/started') return [];
  const item = (message.params?.item ?? {}) as Record<string, unknown>;
  const parts = (value: unknown): string => (Array.isArray(value) ? value.map(str).filter(Boolean).join('\n') : '');
  switch (item.type) {
    case 'reasoning': {
      const text = (parts(item.summary) || parts(item.content)).trim();
      return done && text ? [{ kind: 'thought', text: clip(text) }] : [];
    }
    case 'agentMessage': {
      const text = str(item.text).trim();
      return done && text ? [{ kind: 'text', text: clip(text) }] : [];
    }
    case 'commandExecution':
      if (!done) return [{ kind: 'tool', tool: 'shell', text: clip(shownCommand(str(item.command)), 600) }];
      return [{
        kind: 'output', text: clip(str(item.aggregatedOutput).trim()),
        ...((typeof item.exitCode === 'number' && item.exitCode !== 0) || item.status === 'failed' || item.status === 'declined' ? { error: true } : {}),
      }];
    case 'fileChange': {
      if (!done || !Array.isArray(item.changes)) return [];
      const lines = (item.changes as Record<string, any>[]).map((change) => `${str(change?.kind?.type)} ${str(change?.path)}`.trim());
      return [{ kind: 'tool', tool: 'edit', text: lines.join('\n') }];
    }
    case 'mcpToolCall':
      return done ? [] : [{ kind: 'tool', tool: [str(item.server), str(item.tool)].filter(Boolean).join('.') || 'mcp', text: toolSummary(item.arguments) }];
    case 'webSearch': return done ? [] : [{ kind: 'tool', tool: 'web_search', text: str(item.query) }];
    default: return [];
  }
}

interface RpcMessage { id?: number | string; method?: string; params?: any; result?: any; error?: { code?: number; message?: string } }

/** A token count, or 0. */
const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Starts `codex app-server`, reads its version and stops it: undefined when it cannot start or
 * gives none (an older Codex CLI without app-server). Nothing is sent to a model.
 */
export function codexServerProbe(run: { bin?: string; binArgs?: string[]; cwd: string }, timeoutMs = 15_000): Promise<number[] | undefined> {
  return new Promise((settle) => {
    let done = false;
    const end = (version?: number[]): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { child.stdin.end(); } catch { /* ended */ }
      setTimeout(() => killTree(child), 2000).unref();
      settle(version);
    };
    const child = spawn(run.bin ?? 'codex', [...(run.binArgs ?? []), ...codexServerArgs()], {
      cwd: run.cwd, env: codexEnv(process.env), windowsHide: true, ...groupOptions(), stdio: ['pipe', 'pipe', 'ignore'],
    });
    const timer = setTimeout(() => end(), timeoutMs);
    child.on('error', () => end());
    child.on('close', () => end());
    child.stdin.on('error', () => { /* ended */ });
    const lines = lineReader();
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      for (const line of lines.push(chunk)) {
        let message: RpcMessage;
        try { message = JSON.parse(line); } catch { continue; }
        if (message?.id === 1) end(message.error ? undefined : codexServerVersion(message.result?.userAgent));
      }
    });
    child.stdin.write(`${JSON.stringify({ id: 1, method: 'initialize', params: { clientInfo: { name: 'egm-office', version: '1' } } })}\n`);
  });
}

export function runCodexServer(run: CodexServerRun): Promise<CopilotResult> {
  const started = Date.now();
  return new Promise((resolveRun) => {
    if (run.signal?.aborted) {
      resolveRun({ code: null, stdout: '', stderr: 'stopped', ms: 0, timedOut: false });
      return;
    }
    const env = { ...codexEnv(process.env), ...run.env };
    const child = spawn(run.bin ?? 'codex', [...(run.binArgs ?? []), ...codexServerArgs()], {
      cwd: run.cwd, env, windowsHide: true, ...groupOptions(), stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    let timedOut = false;
    let done = false;
    const safe = (activity: Activity): void => { try { run.onActivity?.(activity); } catch { /* the watcher's problem */ } };
    const pending = new Map<number, (message: RpcMessage) => void>();
    /** Approval requests not answered yet: declined when the turn ends. */
    const asked = new Map<number | string, string>();
    /** Files each file change touches, from its item (its approval request does not name them). */
    const changes = new Map<string, string[]>();
    let threadId: string | undefined;
    let threadModel: string | undefined;
    let turnId: string | undefined;
    /** The thread's token totals before this turn, and now (cumulative over every process). */
    let before: Usage | undefined;
    let now: Usage | undefined;
    let turnStarted = false;
    let answer = '';
    let turnEnd: ((turn: any) => void) | undefined;
    /** The person's words about a refused command, when Codex ended its turn on it (`cancel`). */
    let refused: string | undefined;
    let failure: string | undefined;
    let waiting = 0;
    let next = 1;

    const write = (message: object): void => {
      try { child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`); } catch { /* ended */ }
    };
    const call = (method: string, params: object): Promise<RpcMessage> => new Promise((reply) => {
      const id = next++;
      pending.set(id, reply);
      write({ id, method, params });
    });

    /** Asks the person, then answers Codex with `allowed` or `refused`. */
    const ask = (message: RpcMessage, request: ApprovalRequest, allowed: () => object, refusedResult: (choice: ApprovalAnswer) => object): void => {
      waiting += 1;
      run.approve(request).then((choice) => choice, () => ({ allow: false } as ApprovalAnswer)).then((choice) => {
        waiting -= 1;
        if (!asked.has(message.id!)) return;
        asked.delete(message.id!);
        write({ id: message.id, result: choice.allow ? allowed() : refusedResult(choice) });
      });
    };

    const onCommand = (message: RpcMessage): void => {
      const p = message.params ?? {};
      asked.set(message.id!, 'command');
      const decisions: unknown[] = Array.isArray(p.availableDecisions) ? p.availableDecisions : ['accept', 'decline'];
      const can = (decision: string): boolean => decisions.includes(decision);
      const cwd = typeof p.cwd === 'string' && p.cwd ? p.cwd : run.cwd;
      if (freeCommand(p.commandActions, cwd, run.roots) || freeWindowsRead(String(p.command ?? ''), cwd, run.roots)) {
        asked.delete(message.id!);
        write({ id: message.id, result: { decision: 'accept' } });
        return;
      }
      const command = shownCommand(String(p.command ?? ''));
      const input: Record<string, unknown> = {
        command,
        ...(typeof p.reason === 'string' && p.reason ? { description: p.reason } : {}),
        ...(relative(resolve(run.cwd), resolve(cwd)) !== '' ? { cwd } : {}),
      };
      const request: ApprovalRequest = { id: String(p.itemId ?? `command-${message.id}`).replace(/[^\w-]/g, '_'), tool: 'shell', input };
      ask(message, request, () => ({ decision: 'accept' }), (choice) => {
        if (can('decline')) {
          // Codex goes on without the command; the person's words join the turn.
          if (choice.message && threadId && turnId) {
            void call('turn/steer', { threadId, expectedTurnId: turnId, input: [{ type: 'text', text: refusalPrompt(command, choice.message) }] });
          }
          return { decision: 'decline' };
        }
        refused = refusalPrompt(command, choice.message);
        return { decision: 'cancel' };
      });
    };

    const onFileChange = (message: RpcMessage): void => {
      const p = message.params ?? {};
      asked.set(message.id!, 'edit');
      const paths = changes.get(String(p.itemId)) ?? [];
      const grant = typeof p.grantRoot === 'string' && p.grantRoot ? [p.grantRoot] : [];
      // Edits inside the project need no person (Claude Code's acceptEdits); elsewhere they are asked.
      if (paths.length > 0 && grant.length === 0 && paths.every((path) => inside(resolve(run.cwd, path), run.roots.slice(0, 1)))) {
        asked.delete(message.id!);
        write({ id: message.id, result: { decision: 'accept' } });
        return;
      }
      const input: Record<string, unknown> = {
        ...(paths.length > 0 ? { files: paths } : {}), ...(grant.length > 0 ? { grantRoot: grant[0] } : {}),
        ...(typeof p.reason === 'string' && p.reason ? { description: p.reason } : {}),
      };
      ask(message, { id: String(p.itemId ?? `edit-${message.id}`).replace(/[^\w-]/g, '_'), tool: 'edit', input }, () => ({ decision: 'accept' }), () => ({ decision: 'decline' }));
    };

    const onPermissions = (message: RpcMessage): void => {
      const p = message.params ?? {};
      asked.set(message.id!, 'permissions');
      const input: Record<string, unknown> = { permissions: p.permissions ?? {}, ...(typeof p.reason === 'string' && p.reason ? { description: p.reason } : {}) };
      ask(message, { id: String(p.itemId ?? `permissions-${message.id}`).replace(/[^\w-]/g, '_'), tool: 'permissions', input },
        () => ({ permissions: p.permissions ?? {}, scope: 'turn' }), () => ({ permissions: {} }));
    };

    const tokens = (u: any): Usage => ({ inputTokens: count(u?.inputTokens), outputTokens: count(u?.outputTokens), cachedTokens: count(u?.cachedInputTokens) });

    const onMessage = (message: RpcMessage): void => {
      if (message.method === undefined && message.id !== undefined) {
        pending.get(Number(message.id))?.(message);
        pending.delete(Number(message.id));
        return;
      }
      const p = message.params ?? {};
      if (message.id !== undefined && message.method) {
        if (message.method === 'item/commandExecution/requestApproval') onCommand(message);
        else if (message.method === 'item/fileChange/requestApproval') onFileChange(message);
        else if (message.method === 'item/permissions/requestApproval') onPermissions(message);
        else write({ id: message.id, error: { code: -32601, message: `Method not supported by EGM Office: ${message.method}` } });
        return;
      }
      if (threadId && p.threadId !== undefined && p.threadId !== threadId) return;
      for (const activity of codexServerActivity(message)) safe(activity);
      switch (message.method) {
        case 'turn/started': turnStarted = true; break;
        case 'thread/tokenUsage/updated': {
          const total = tokens(p.tokenUsage?.total);
          // Sent once when the turn is asked for: the thread's totals so far, not this turn's.
          if (!turnStarted) before = total;
          now = total;
          break;
        }
        case 'item/started':
          if (p.item?.type === 'fileChange' && Array.isArray(p.item.changes)) {
            changes.set(String(p.item.id), p.item.changes.map((change: { path?: unknown }) => String(change?.path ?? '')).filter(Boolean));
          }
          break;
        case 'item/completed':
          if (p.item?.type === 'agentMessage' && typeof p.item.text === 'string' && p.item.text.trim()) answer = p.item.text;
          break;
        case 'error':
          if (!p.willRetry && p.error?.message) failure = String(p.error.message);
          break;
        case 'turn/completed': turnEnd?.(p.turn ?? {}); break;
        default: break;
      }
    };

    const lines = lineReader();
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      for (const line of lines.push(chunk)) {
        let message: RpcMessage;
        try { message = JSON.parse(line); } catch { stderr += `${line}\n`; continue; }
        if (message && typeof message === 'object') onMessage(message);
      }
    });
    // Codex logs its errors on stderr (with colours): kept, they explain a failed turn.
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk.replace(/\x1b\[[0-9;]*m/g, ''); });
    child.stdin.on('error', () => { /* the CLI ended: its exit tells */ });

    const stop = (): void => { killTree(child); };
    let paused = 0;
    let last = Date.now();
    const timer = setInterval(() => {
      const at = Date.now();
      if (waiting > 0 || run.paused?.()) paused += at - last;
      last = at;
      if (at - started - paused >= run.timeoutMs) { timedOut = true; stop(); }
    }, Math.min(1000, run.timeoutMs));
    run.signal?.addEventListener('abort', stop, { once: true });

    let exited = false;
    const finish = (code: number | null, error?: string): void => {
      if (done) return;
      done = true;
      clearInterval(timer);
      run.signal?.removeEventListener('abort', stop);
      for (const reply of pending.values()) reply({ error: { message: 'Codex CLI ended' } });
      pending.clear();
      for (const [id, kind] of asked) write({ id, result: kind === 'permissions' ? { permissions: {} } : { decision: 'decline' } });
      asked.clear();
      const diff = now ? {
        inputTokens: Math.max(0, now.inputTokens - (before?.inputTokens ?? 0)),
        outputTokens: Math.max(0, now.outputTokens - (before?.outputTokens ?? 0)),
        cachedTokens: Math.max(0, now.cachedTokens - (before?.cachedTokens ?? 0)),
      } : undefined;
      // The thread's model: as thread/start (or resume) answered, else as its session file says.
      const model = threadModel ?? (threadId ? fileModel(codexSessionFile(threadId) ?? '') : undefined);
      if (model && !threadModel) { try { run.onModel?.(model); } catch { /* the watcher's problem */ } }
      const result = (): CopilotResult => ({
        code, stdout: answer.trim(), stderr: [error, stderr.trim()].filter(Boolean).join('\n'),
        ms: Date.now() - started, timedOut, ...(threadId ? { sessionId: threadId } : {}), ...(diff ? { usage: diff } : {}), ...(model ? { model } : {}),
      });
      if (exited) { resolveRun(result()); return; }
      // The thread is saved as it goes; closing stdin ends the app-server.
      try { child.stdin.end(); } catch { /* ended */ }
      const kill = setTimeout(() => killTree(child), 3000);
      child.once('close', () => { clearTimeout(kill); resolveRun(result()); });
    };
    child.on('error', (error) => { exited = true; finish(null, String(error)); });
    child.on('close', (code) => { exited = true; finish(code === 0 ? 1 : code, 'Codex CLI ended before the end of the turn.'); });

    const failed = (step: string, reply: RpcMessage): boolean => {
      if (!reply.error) return false;
      finish(1, `${step}: ${reply.error.message ?? 'error'}`);
      return true;
    };

    (async () => {
      const init = await call('initialize', { clientInfo: { name: 'egm-office', version: '1' } });
      if (done || failed('initialize', init)) return;
      write({ method: 'initialized' });
      const settings = codexThreadSettings(run);
      const thread = run.resume
        ? await call('thread/resume', { threadId: run.resume, excludeTurns: true, ...settings })
        : await call('thread/start', settings);
      if (done || failed(run.resume ? 'thread/resume' : 'thread/start', thread)) return;
      threadId = String(thread.result?.thread?.id ?? run.resume ?? '') || undefined;
      if (!threadId) { finish(1, 'thread/start: no thread id'); return; }
      const named = thread.result?.model;
      if (typeof named === 'string' && named.trim()) {
        threadModel = named.trim();
        try { run.onModel?.(threadModel); } catch { /* the watcher's problem */ }
      }
      let prompt = run.prompt;
      for (;;) {
        refused = undefined;
        failure = undefined;
        turnStarted = false;
        const ended = new Promise<any>((settle) => { turnEnd = settle; });
        const effort = effortOf({ engine: 'codex', effort: run.effort });
        const reply = await call('turn/start', { threadId, input: [{ type: 'text', text: prompt }], ...(effort ? { effort } : {}) });
        if (done || failed('turn/start', reply)) return;
        turnId = String(reply.result?.turn?.id ?? '') || undefined;
        const turn = await ended;
        if (done) return;
        if (turn.status === 'failed') { finish(1, String(turn.error?.message ?? failure ?? 'turn failed')); return; }
        // A refusal Codex could only answer by ending its turn: the Elephant learns why and goes on.
        if (refused && turn.status === 'interrupted' && !run.signal?.aborted) {
          prompt = refused;
          continue;
        }
        break;
      }
      finish(0);
    })().catch((error) => finish(1, String(error?.message ?? error)));
  });
}
