// Permission prompts of the Claude Code Elephant, answered by the person in EGM Office.
//
// Claude Code is started with `--permission-prompt-tool mcp__egm_office__approve`: whenever the
// Elephant wants a tool that needs a permission (a shell command), Claude Code calls this MCP
// server's `approve` tool. The server writes the request in EGM_OFFICE_APPROVALS
// (`<id>.request.json`), the engine shows it in the panel, and the person's choice comes back as
// `<id>.answer.json` ({ "allow": true } or { "allow": false, "message": "…" }). Nothing is
// allowed without an answer: the server waits for it.
//
// Plain JavaScript, no dependency: it runs with the Node of VS Code (ELECTRON_RUN_AS_NODE).
// MCP over stdio: one JSON-RPC message per line.

import { mkdirSync, writeFileSync, renameSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const dir = process.env.EGM_OFFICE_APPROVALS;
const POLL_MS = 250;

const TOOL = {
  name: 'approve',
  description: 'Asks the person in EGM Office whether a tool may run. Used by Claude Code for permission prompts only: never call it yourself.',
  inputSchema: {
    type: 'object',
    properties: {
      tool_name: { type: 'string' },
      input: { type: 'object' },
      tool_use_id: { type: 'string' },
    },
    required: ['tool_name', 'input'],
  },
};

function send(message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Writes the request, waits for the person's answer, and gives Claude Code its decision. */
async function approve(args) {
  const input = args && typeof args.input === 'object' && args.input ? args.input : {};
  const deny = (message) => ({ behavior: 'deny', message });
  if (!dir) return deny('EGM Office cannot ask the person (no approvals folder): the command was not run.');
  const id = String(args?.tool_use_id || randomUUID()).replace(/[^\w-]/g, '_');
  mkdirSync(dir, { recursive: true });
  const request = join(dir, `${id}.request.json`);
  writeFileSync(`${request}.tmp`, JSON.stringify({ id, tool: String(args?.tool_name ?? ''), input, ts: Date.now() }));
  renameSync(`${request}.tmp`, request);
  const answerFile = join(dir, `${id}.answer.json`);
  for (;;) {
    if (existsSync(answerFile)) {
      let answer = {};
      try { answer = JSON.parse(readFileSync(answerFile, 'utf8')); } catch { await sleep(POLL_MS); continue; }
      if (answer.allow === true) return { behavior: 'allow', updatedInput: input };
      return deny(String(answer.message || 'The person refused this command in EGM Office: it was not run. Do not run it again; ask them or go on without it.'));
    }
    await sleep(POLL_MS);
  }
}

async function handle(message) {
  const { id, method, params } = message;
  if (method === 'initialize') {
    send({ id, result: { protocolVersion: params?.protocolVersion ?? '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'egm-office', version: '1.0.0' } } });
  } else if (method === 'tools/list') {
    send({ id, result: { tools: [TOOL] } });
  } else if (method === 'tools/call') {
    if (params?.name !== TOOL.name) {
      send({ id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
      return;
    }
    const decision = await approve(params.arguments ?? {});
    send({ id, result: { content: [{ type: 'text', text: JSON.stringify(decision) }] } });
  } else if (method === 'ping') {
    send({ id, result: {} });
  } else if (id !== undefined) {
    send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
  // Notifications (no id): nothing to answer.
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, end).trim();
    buffer = buffer.slice(end + 1);
    if (!line) continue;
    let message;
    try { message = JSON.parse(line); } catch { continue; }
    handle(message).catch((error) => {
      if (message.id !== undefined) send({ id: message.id, error: { code: -32603, message: String(error?.message ?? error) } });
    });
  }
});
process.stdin.on('end', () => process.exit(0));
