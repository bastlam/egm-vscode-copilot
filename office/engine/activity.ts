// What an agent CLI is doing while it works, read from its own output: its thoughts (when the
// model shows them), the tools it calls (files read or written, searches, commands), what those
// tools returned and its messages. Shown live in the panel and kept in memory only: nothing here
// is written anywhere.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

/** One thing the agent did. `tool`: the tool's name, for kind `tool`. */
export interface Activity {
  kind: 'thought' | 'text' | 'tool' | 'output';
  text: string;
  tool?: string;
  /** A tool that failed (kind `output`). */
  error?: boolean;
}

/** Longest text kept for one activity: tool results and file contents can be very long. */
export const ACTIVITY_MAX = 4000;

const clip = (text: string, max = ACTIVITY_MAX): string => (text.length > max ? `${text.slice(0, max)}…` : text);
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A tool's input in a few words: the file, the pattern, the command… else its JSON. */
export function toolSummary(input: unknown): string {
  if (typeof input === 'string') return clip(input, 600);
  if (!input || typeof input !== 'object') return '';
  const o = input as Record<string, unknown>;
  const first = ['command', 'pattern', 'query', 'file_path', 'path', 'filePath', 'url', 'glob', 'description', 'prompt']
    .map((key) => o[key]).find((value) => typeof value === 'string' && value.trim());
  if (typeof first === 'string') {
    // A search names where it looks too.
    const where = typeof o.pattern === 'string' && first === o.pattern ? str(o.path) || str(o.glob) : '';
    return clip(where ? `${first}  (${where})` : first, 600);
  }
  try { return clip(JSON.stringify(input), 600); } catch { return ''; }
}

/** Text of a tool result: a string, or a list of text blocks (Claude Code, MCP). */
function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === 'string' ? part : str(part?.text))).filter(Boolean).join('\n');
  if (content && typeof content === 'object') return str((content as { content?: unknown }).content) || str((content as { text?: unknown }).text);
  return '';
}

const thought = (text: string): Activity[] => (text.trim() ? [{ kind: 'thought', text: clip(text.trim()) }] : []);
const message = (text: string): Activity[] => (text.trim() ? [{ kind: 'text', text: clip(text.trim()) }] : []);

/** Claude Code `stream-json` event (`--verbose`): assistant blocks and tool results. */
export function claudeActivity(event: unknown): Activity[] {
  const e = event as { type?: string; message?: { content?: unknown } };
  const blocks = Array.isArray(e?.message?.content) ? e.message!.content as Record<string, unknown>[] : [];
  if (e?.type === 'assistant') {
    return blocks.flatMap((block): Activity[] => {
      if (block?.type === 'thinking') return thought(str(block.thinking));
      if (block?.type === 'text') return message(str(block.text));
      if (block?.type === 'tool_use') return [{ kind: 'tool', tool: str(block.name) || 'tool', text: toolSummary(block.input) }];
      return [];
    });
  }
  if (e?.type === 'user') {
    return blocks.filter((block) => block?.type === 'tool_result').map((block) => ({
      kind: 'output' as const, text: clip(resultText(block.content).trim()), ...(block.is_error === true ? { error: true } : {}),
    }));
  }
  return [];
}

/** Codex `exec --json` event: items started and completed. */
export function codexActivity(event: unknown): Activity[] {
  const e = event as { type?: string; item?: Record<string, unknown> };
  const item = e?.item;
  if (!item || (e.type !== 'item.started' && e.type !== 'item.completed')) return [];
  const done = e.type === 'item.completed';
  switch (item.type) {
    case 'reasoning': return done ? thought(str(item.text)) : [];
    case 'agent_message': return done ? message(str(item.text)) : [];
    case 'command_execution':
      if (!done) return [{ kind: 'tool', tool: 'shell', text: clip(str(item.command), 600) }];
      return [{ kind: 'output', text: clip(str(item.aggregated_output).trim()), ...(typeof item.exit_code === 'number' && item.exit_code !== 0 ? { error: true } : {}) }];
    case 'file_change': {
      if (!done || !Array.isArray(item.changes)) return [];
      const lines = (item.changes as Record<string, unknown>[]).map((change) => `${str(change?.kind)} ${str(change?.path)}`.trim());
      return [{ kind: 'tool', tool: 'edit', text: lines.join('\n') }];
    }
    case 'mcp_tool_call':
      return done ? [] : [{ kind: 'tool', tool: [str(item.server), str(item.tool)].filter(Boolean).join('.') || 'mcp', text: toolSummary(item.arguments) }];
    case 'web_search': return done ? [] : [{ kind: 'tool', tool: 'web_search', text: str(item.query) }];
    case 'todo_list':
      if (!Array.isArray(item.items)) return [];
      return message((item.items as Record<string, unknown>[]).map((todo) => `${todo?.completed ? '☑' : '☐'} ${str(todo?.text)}`).join('\n'));
    case 'error': return [{ kind: 'output', text: clip(str(item.message)), error: true }];
    default: return [];
  }
}

/** Copilot CLI session event (`session-state/<id>/events.jsonl`). */
export function copilotActivity(event: unknown): Activity[] {
  const e = event as { type?: string; data?: Record<string, unknown> };
  const data = e?.data ?? {};
  if (e?.type === 'assistant.message') return [...thought(str(data.reasoningText)), ...message(str(data.content))];
  if (e?.type === 'tool.execution_start') return [{ kind: 'tool', tool: str(data.toolName) || 'tool', text: toolSummary(data.arguments) }];
  if (e?.type === 'tool.execution_complete') {
    const result = data.result as { content?: unknown } | undefined;
    return [{ kind: 'output', text: clip(resultText(result?.content ?? result).trim()), ...(data.success === false ? { error: true } : {}) }];
  }
  return [];
}

/** Cuts a stream into lines: `push` returns the complete ones, `end` the last one. */
export function lineReader(): { push(chunk: string): string[]; end(): string[] } {
  let rest = '';
  return {
    push(chunk) {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop() ?? '';
      return lines.filter((line) => line.trim());
    },
    end() {
      const last = rest.trim() ? [rest] : [];
      rest = '';
      return last;
    },
  };
}

/** Each JSON line's activities, given to `on` (lines that are not JSON are skipped). */
export function activityLines(convert: (event: unknown) => Activity[], on: (activity: Activity) => void): (lines: string[]) => void {
  return (lines) => {
    for (const line of lines) {
      let event: unknown;
      try { event = JSON.parse(line); } catch { continue; }
      for (const activity of convert(event)) on(activity);
    }
  };
}

/**
 * Follows a file another process appends to (Copilot CLI's session events), from its size at
 * the start: a resumed session's earlier events are not shown again. Read only, never written.
 */
export function followFile(file: string, onLines: (lines: string[]) => void, everyMs = 400): { stop(): void } {
  let offset = 0;
  try { offset = statSync(file).size; } catch { /* not created yet: read from the start */ }
  const reader = lineReader();
  // A character cut between two reads is completed by the next one.
  const decoder = new StringDecoder('utf8');
  const read = (): void => {
    let size: number;
    try { size = statSync(file).size; } catch { return; }
    if (size < offset) offset = 0; // replaced
    if (size === offset) return;
    const buffer = Buffer.alloc(size - offset);
    let fd: number | undefined;
    try {
      fd = openSync(file, 'r');
      readSync(fd, buffer, 0, buffer.length, offset);
      offset = size;
    } catch { return; } finally { if (fd !== undefined) closeSync(fd); }
    onLines(reader.push(decoder.write(buffer)));
  };
  const timer = setInterval(read, everyMs);
  return {
    stop() {
      clearInterval(timer);
      read();
      onLines(reader.end());
    },
  };
}
