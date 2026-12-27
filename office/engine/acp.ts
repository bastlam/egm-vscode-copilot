// The Copilot CLI Elephant with commands the person approves: `copilot --acp` (Agent Client
// Protocol, JSON-RPC over stdio) instead of `copilot -p`, which cannot ask for a permission.
//
// One process per lead turn, like `copilot -p`: initialize, then session/new (first turn) or
// session/load (next turns, the session `copilot -p --resume` also reads), then session/prompt.
// Copilot CLI sends session/request_permission for whatever its flags do not allow (a shell
// command): the request goes to `approve` (the panel), and nothing runs before the answer.
// A refusal ends Copilot's turn (as « No » does in a terminal): the person's reason is then given
// to the Elephant as a new prompt of the same session, so the turn goes on without the command.
import { spawn } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { activityLines, copilotActivity, followFile, lineReader } from './activity.ts';
import { copilotSessionsDir, effortArgs, fileModel, watchingModel, type CopilotResult, type CopilotRun, type Usage } from './copilot.ts';
import { groupOptions, killTree } from './kill.ts';

/** A permission Copilot CLI asks for, as the panel shows it (`approval` event). */
export interface ApprovalRequest {
  id: string;
  /** `shell` for a command, else the tool call's title. */
  tool: string;
  /** For a command: `command` and, when the Elephant gave one, `description`. */
  input: Record<string, unknown>;
}

/** The person's choice; `message`: what the Elephant is told about a refusal. */
export interface ApprovalAnswer {
  allow: boolean;
  message?: string;
}

export interface AcpRun extends CopilotRun {
  /** Asks the person; settles with their choice (a refusal when the turn ends first). */
  approve: (request: ApprovalRequest) => Promise<ApprovalAnswer>;
  /** Directories whose reads and edits need no approval (the project, the EGM package). */
  roots: string[];
}

/** What the Elephant is told when the person refuses a command without a reason. */
export const REFUSED = 'The person refused this command in EGM Office: it was not run. Do not run it again; ask them or go on without it.';

/** The prompt that continues the turn after a refusal (Copilot CLI ended it). */
export function refusalPrompt(command: string, message = REFUSED): string {
  return `${message}\nThe refused request: ${command}\nContinue the current step of the workflow from there.`;
}

/** A message that is only one of Copilot CLI's notices, not the Elephant's words. */
export const NOTICE = /^Info: [^\n]*$/;

/** Arguments of the lead's `copilot --acp` process: the model and the flags (see copilotAcpLeadFlags). */
export function copilotAcpArgs(run: CopilotRun): string[] {
  return ['--acp', '--model', run.model, ...effortArgs(run), ...run.flags];
}

const inside = (path: string, roots: string[]): boolean => roots.some((root) => {
  const rel = relative(resolve(root), resolve(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
});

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

function physicallyInside(path: string, roots: string[]): boolean {
  try {
    const absolute = resolve(path);
    const physical = physicalPath(absolute);
    return roots.some((root) => inside(physical, [physicalPath(root)]));
  } catch {
    return false;
  }
}

/**
 * True when a permission needs no person: reading, searching or editing files that all lie in
 * the project or the EGM package (Claude Code's acceptEdits). Commands, URLs, MCP tools and files
 * elsewhere are always asked.
 */
export function freePermission(toolCall: { kind?: unknown; locations?: unknown }, roots: string[]): boolean {
  if (!['read', 'edit', 'search'].includes(String(toolCall.kind))) return false;
  const paths = Array.isArray(toolCall.locations) ? toolCall.locations.map((l) => (l && typeof l === 'object' ? (l as { path?: unknown }).path : undefined)) : [];
  return paths.length > 0 && paths.every((path) =>
    typeof path === 'string' && path !== '' && inside(path, roots) && physicallyInside(path, roots));
}

/**
 * Premium requests and AI credits a session has consumed so far: its last `session.usage_checkpoint`
 * (cumulative over every process that worked on the session). Zero when there is none.
 */
export function copilotSessionTotals(eventsFile: string): { premiumRequests: number; nanoAiu: number } {
  let text = '';
  try { text = readFileSync(eventsFile, 'utf8'); } catch { return { premiumRequests: 0, nanoAiu: 0 }; }
  const at = text.lastIndexOf('"type":"session.usage_checkpoint"');
  if (at < 0) return { premiumRequests: 0, nanoAiu: 0 };
  const line = text.slice(text.lastIndexOf('\n', at) + 1, text.indexOf('\n', at) < 0 ? undefined : text.indexOf('\n', at));
  try {
    const data = JSON.parse(line).data ?? {};
    return { premiumRequests: Number(data.totalPremiumRequests) || 0, nanoAiu: Number(data.totalNanoAiu) || 0 };
  } catch { return { premiumRequests: 0, nanoAiu: 0 }; }
}

interface RpcMessage { id?: number | string; method?: string; params?: any; result?: any; error?: { code?: number; message?: string } }

export function runCopilotAcp(run: AcpRun): Promise<CopilotResult> {
  const started = Date.now();
  return new Promise((resolveRun) => {
    if (run.signal?.aborted) {
      resolveRun({ code: null, stdout: '', stderr: 'stopped', ms: 0, timedOut: false });
      return;
    }
    const home = run.home ?? process.env.COPILOT_HOME ?? join(homedir(), '.copilot');
    const env = { ...process.env, ...(run.home ? { COPILOT_HOME: run.home } : {}), ...run.env };
    const child = spawn(run.bin ?? 'copilot', [...(run.binArgs ?? []), ...copilotAcpArgs(run)], {
      cwd: run.cwd, env, windowsHide: true, ...groupOptions(), stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    let timedOut = false;
    let done = false;
    let follower: { stop(): void } | undefined;
    const safe = (activity: Parameters<NonNullable<CopilotRun['onActivity']>>[0]): void => { try { run.onActivity?.(activity); } catch { /* the watcher's problem */ } };
    const messages: string[] = [];
    let current: { id?: string; text: string } | undefined;
    const pending = new Map<number, (message: RpcMessage) => void>();
    /** Permission requests not answered yet: answered `cancelled` when the turn ends. */
    const asked = new Set<number | string>();
    /** What each tool call said when it started (the command's description, its files). */
    const calls = new Map<string, Record<string, unknown>>();
    let refused: string | undefined;
    /** The session's consumption so far, as its last checkpoint gives it (cumulative). */
    let totals: { premiumRequests: number; nanoAiu: number } | undefined;
    let aborted = false;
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
    const flush = (): void => {
      const text = current?.text.trim();
      // Copilot CLI's own notices (« Info: <file created> », « Info: Operation cancelled by
      // user ») come as messages too: `copilot -p -s` leaves them out of the answer.
      if (text && !NOTICE.test(text)) messages.push(text);
      current = undefined;
    };

    const onPermission = (message: RpcMessage): void => {
      const toolCall = { ...(calls.get(String(message.params?.toolCall?.toolCallId)) ?? {}), ...(message.params?.toolCall ?? {}) };
      const options: { optionId: string; kind: string }[] = Array.isArray(message.params?.options) ? message.params.options : [];
      const pick = (kind: string): string | undefined => options.find((option) => option.kind === kind)?.optionId;
      const answer = (optionId: string | undefined): void => {
        asked.delete(message.id!);
        write({ id: message.id, result: { outcome: optionId ? { outcome: 'selected', optionId } : { outcome: 'cancelled' } } });
      };
      asked.add(message.id!);
      if (freePermission(toolCall, run.roots)) { answer(pick('allow_once')); return; }
      const raw = { ...((calls.get(String(toolCall.toolCallId))?.rawInput as object) ?? {}), ...((toolCall.rawInput as object) ?? {}) } as Record<string, unknown>;
      const shell = toolCall.kind === 'execute';
      const input: Record<string, unknown> = shell
        ? { command: String(raw.command ?? toolCall.title ?? ''), ...(typeof raw.description === 'string' && raw.description ? { description: raw.description } : {}) }
        : raw;
      const request: ApprovalRequest = {
        id: String(toolCall.toolCallId ?? `permission-${message.id}`).replace(/[^\w-]/g, '_'),
        tool: shell ? 'shell' : String(toolCall.title ?? toolCall.kind ?? 'tool'), input,
      };
      waiting += 1;
      run.approve(request).then((choice) => choice, () => ({ allow: false } as ApprovalAnswer)).then((choice) => {
        waiting -= 1;
        if (!asked.has(message.id!)) return;
        if (!choice.allow) refused = refusalPrompt(shell ? String(input.command) : `${request.tool} ${JSON.stringify(input)}`, choice.message);
        answer(pick(choice.allow ? 'allow_once' : 'reject_once'));
      });
    };

    const onMessage = (message: RpcMessage): void => {
      if (message.method === undefined && message.id !== undefined) {
        pending.get(Number(message.id))?.(message);
        pending.delete(Number(message.id));
      } else if (message.method === 'session/request_permission' && message.id !== undefined) {
        onPermission(message);
      } else if (message.method === 'session/update') {
        const update = message.params?.update ?? {};
        if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') {
          if (current && current.id !== update.messageId) flush();
          current ??= { id: update.messageId, text: '' };
          current.text += String(update.content.text ?? '');
        } else if (update.sessionUpdate === 'tool_call' && update.toolCallId) {
          calls.set(String(update.toolCallId), update);
        }
      } else if (message.method === 'github.com/copilot/sessionEvent' && message.params?.type === 'session.idle') {
        if (message.params.data?.aborted) aborted = true;
      } else if (message.method === 'github.com/copilot/sessionEvent' && message.params?.type === 'session.usage_checkpoint') {
        const data = message.params.data ?? {};
        totals = { premiumRequests: Number(data.totalPremiumRequests) || 0, nanoAiu: Number(data.totalNanoAiu) || 0 };
      } else if (message.id !== undefined && message.method) {
        write({ id: message.id, error: { code: -32601, message: `Method not supported by EGM Office: ${message.method}` } });
      }
    };

    const lines = lineReader();
    const read = (chunk: string): void => {
      for (const line of lines.push(chunk)) {
        let message: RpcMessage;
        try { message = JSON.parse(line); } catch { stderr += `${line}\n`; continue; }
        if (message && typeof message === 'object') onMessage(message);
      }
    };
    child.stdout.setEncoding('utf8').on('data', read);
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
    child.stdin.on('error', () => { /* the CLI ended: its exit tells */ });

    const stop = (): void => { killTree(child); };
    let paused = 0;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      if (waiting > 0 || run.paused?.()) paused += now - last;
      last = now;
      if (now - started - paused >= run.timeoutMs) { timedOut = true; stop(); }
    }, Math.min(1000, run.timeoutMs));
    run.signal?.addEventListener('abort', stop, { once: true });

    let usage: Usage | undefined;
    let sessionId: string | undefined;
    let eventsFile: string | undefined;
    const finish = (code: number | null, error?: string): void => {
      if (done) return;
      done = true;
      clearInterval(timer);
      run.signal?.removeEventListener('abort', stop);
      follower?.stop();
      for (const reply of pending.values()) reply({ error: { message: 'Copilot CLI ended' } });
      pending.clear();
      for (const id of asked) write({ id, result: { outcome: { outcome: 'cancelled' } } });
      asked.clear();
      flush();
      // The model of the turn, as the session's events name it (the live watcher told it already).
      const model = eventsFile ? fileModel(eventsFile) : undefined;
      if (model) { try { run.onModel?.(model); } catch { /* the watcher's problem */ } }
      const result = (): CopilotResult => ({
        code, stdout: messages.join('\n\n').trim(), stderr: [error, stderr.trim()].filter(Boolean).join('\n'),
        ms: Date.now() - started, timedOut, ...(sessionId ? { sessionId } : {}), ...(usage ? { usage } : {}), ...(model ? { model } : {}),
      });
      if (exited) { resolveRun(result()); return; }
      // The turn ends once the process is gone: the session is saved before the next turn loads
      // it. A moment to save it, then the process is stopped.
      try { child.stdin.end(); } catch { /* ended */ }
      const kill = setTimeout(() => killTree(child), 3000);
      child.once('close', () => { clearTimeout(kill); resolveRun(result()); });
    };
    let exited = false;
    child.on('error', (error) => { exited = true; finish(null, String(error)); });
    child.on('close', (code) => { exited = true; finish(code === 0 ? 1 : code, 'Copilot CLI ended before the end of the turn.'); });

    const failed = (step: string, reply: RpcMessage): boolean => {
      if (!reply.error) return false;
      finish(1, `${step}: ${reply.error.message ?? 'error'}`);
      return true;
    };

    (async () => {
      const init = await call('initialize', {
        protocolVersion: 1,
        // No file system or terminal of the client: Copilot CLI uses its own tools. Automated client.
        clientCapabilities: { _meta: { 'github.com/copilot': { interactive: false, events: ['session.idle', 'session.usage_checkpoint'] } } },
        clientInfo: { name: 'egm-office', version: '1' },
      });
      if (done || failed('initialize', init)) return;
      const id = run.resume ?? run.sessionId;
      let session: RpcMessage;
      if (run.resume) {
        // The history is replayed first (session/update): not part of this turn's answer.
        session = await call('session/load', { sessionId: run.resume, cwd: run.cwd, mcpServers: [] });
        messages.length = 0;
        current = undefined;
        calls.clear();
      } else {
        session = await call('session/new', { cwd: run.cwd, mcpServers: [] });
      }
      if (done || failed(run.resume ? 'session/load' : 'session/new', session)) return;
      sessionId = run.resume ? id : String(session.result?.sessionId ?? '') || undefined;
      if (!sessionId) { finish(1, 'session/new: no session id'); return; }
      eventsFile = join(copilotSessionsDir(home), sessionId, 'events.jsonl');
      const before = copilotSessionTotals(eventsFile);
      if (run.onActivity || run.onModel) follower = followFile(eventsFile, activityLines(watchingModel(copilotActivity, run.onModel, !!run.onActivity), safe));
      let prompt = run.prompt;
      const tokens: Usage = { inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
      for (;;) {
        refused = undefined;
        aborted = false;
        const reply = await call('session/prompt', { sessionId, prompt: [{ type: 'text', text: prompt }] });
        if (done || failed('session/prompt', reply)) return;
        const u = reply.result?.usage ?? {};
        tokens.inputTokens += Number(u.inputTokens) || 0;
        tokens.outputTokens += Number(u.outputTokens) || 0;
        tokens.cachedTokens += Number(u.cachedReadTokens) || 0;
        flush();
        // A refusal ended Copilot's turn: the Elephant learns why and goes on.
        if (refused && (aborted || reply.result?.stopReason === 'cancelled') && !run.signal?.aborted) {
          prompt = refused;
          continue;
        }
        break;
      }
      const after = totals ?? copilotSessionTotals(eventsFile);
      usage = {
        ...tokens,
        // Rounded: the totals are decimals (0.33 a request), their difference would show 0.33000000000000007.
        premiumRequests: Math.max(0, Math.round((after.premiumRequests - before.premiumRequests) * 1e6) / 1e6),
        ...(after.nanoAiu > before.nanoAiu ? { aiCredits: (after.nanoAiu - before.nanoAiu) / 1e9 } : {}),
      };
      try { await Promise.race([call('session/close', { sessionId }), new Promise((r) => setTimeout(r, 2000))]); } catch { /* closed anyway */ }
      finish(0);
    })().catch((error) => finish(1, String(error?.message ?? error)));
  });
}
