// Fake `copilot --acp` for engine tests (loaded by fake-copilot.mjs): the Agent Client Protocol
// over stdio. Each prompt is played by the scripted `copilot -p` of fake-copilot.mjs, on the same
// session; FAKE-COMMAND plays a shell command that needs the person's permission.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const update = (sessionId, body) => send({ method: 'session/update', params: { sessionId, update: body } });
const event = (sessionId, type, data) => send({ method: 'github.com/copilot/sessionEvent', params: { sessionId, type, data } });
const say = (sessionId, text) => update(sessionId, { sessionUpdate: 'agent_message_chunk', messageId: randomUUID(), content: { type: 'text', text } });

// The lead's flags: edits free, the shell asked (never denied, never allowed by --allow-all-tools).
const problem = argv.includes('--allow-all-tools') ? 'commands must be asked, not all allowed'
  : argv.some((arg) => arg.startsWith('--deny-tool=shell')) ? 'the shell is denied'
    : !argv.includes('--allow-tool=write') || !argv.includes('--no-ask-user') ? 'edits must run freely, without the question tool'
      : !value('--model') ? 'missing --model' : undefined;

const sessions = new Map();
const replies = new Map();
let next = 1000;
let premium = 0;
const ask = (params) => new Promise((resolve) => { const id = next++; replies.set(id, resolve); send({ id, method: 'session/request_permission', params }); });

/** Plays one prompt with the scripted `copilot -p` on this session. */
function scripted(sessionId, prompt) {
  const fresh = !sessions.get(sessionId).started;
  sessions.get(sessionId).started = true;
  const args = [fileURLToPath(new URL('./fake-copilot.mjs', import.meta.url)), '-p', prompt, '--model', value('--model'),
    fresh ? `--session-id=${sessionId}` : `--resume=${sessionId}`];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { out += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { err += chunk; });
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

async function prompt(id, { sessionId, prompt: blocks }) {
  const text = blocks.map((block) => block.text ?? '').join('');
  const done = (stopReason = 'end_turn') => {
    premium += 1;
    event(sessionId, 'session.usage_checkpoint', { totalPremiumRequests: premium, totalNanoAiu: premium * 2_500_000_000 });
    send({ id, result: { stopReason, usage: { inputTokens: 1200, outputTokens: 80, cachedReadTokens: 900 } } });
  };
  if (sessions.get(sessionId).first && !text.includes('## Commands\n\nYou have a shell')) {
    send({ id, error: { code: -32603, message: 'the guide misses the Commands section' } });
    return;
  }
  sessions.get(sessionId).first = false;
  if (text.includes('FAKE-TWO-COMMANDS')) {
    // Two commands in a row: « Always allow » on the first answers the second without asking.
    const outcomes = [];
    for (const n of [1, 2]) {
      const toolCall = { toolCallId: `toolu_two${n}`, title: `python step${n}.py`, kind: 'execute', status: 'pending', rawInput: { command: `python step${n}.py` } };
      update(sessionId, { sessionUpdate: 'tool_call', ...toolCall });
      const answer = await ask({ sessionId, toolCall, options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow once' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Deny' }] });
      outcomes.push(answer.outcome?.optionId);
    }
    say(sessionId, `Commandes : ${outcomes.join(' ')}
EGM-OFFICE: DONE
`);
    done();
    return;
  }
  if (text.includes('FAKE-COMMAND')) {
    sessions.get(sessionId).started = true;
    const toolCall = { toolCallId: 'toolu_fake1', title: 'python dump.py', kind: 'execute', status: 'pending' };
    update(sessionId, { sessionUpdate: 'tool_call', ...toolCall, rawInput: { command: 'python dump.py', description: 'Lire les classeurs' } });
    const answer = await ask({ sessionId, toolCall: { ...toolCall, rawInput: { command: 'python dump.py', commands: ['python'] } },
      options: [{ optionId: 'allow_once', kind: 'allow_once', name: 'Allow once' }, { optionId: 'reject_once', kind: 'reject_once', name: 'Deny' }] });
    if (answer.outcome?.optionId === 'allow_once') {
      say(sessionId, 'Commande : allow\nEGM-OFFICE: DONE\n');
      done();
    } else {
      // Like Copilot CLI: a refusal ends the turn, with nothing more said.
      update(sessionId, { sessionUpdate: 'tool_call_update', toolCallId: 'toolu_fake1', status: 'failed' });
      say(sessionId, 'Info: Operation cancelled by user');
      event(sessionId, 'session.idle', { aborted: true });
      done();
    }
    return;
  }
  if (text.startsWith('The person refused')) {
    say(sessionId, `Commande : deny (${text.split('\n')[0]})\nEGM-OFFICE: DONE\n`);
    done();
    return;
  }
  const result = await scripted(sessionId, text);
  if (result.code !== 0) {
    send({ id, error: { code: -32603, message: result.err || `exit ${result.code}` } });
    return;
  }
  say(sessionId, result.out);
  done();
}

function handle(message) {
  const { id, method, params } = message;
  if (method === undefined && replies.has(id)) {
    replies.get(id)(message.result ?? {});
    replies.delete(id);
  } else if (method === 'initialize') {
    if (problem) { process.stderr.write(problem); process.exit(2); }
    send({ id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true }, agentInfo: { name: 'fake' } } });
  } else if (method === 'session/new') {
    const sessionId = randomUUID();
    sessions.set(sessionId, { started: false, first: true });
    send({ id, result: { sessionId } });
  } else if (method === 'session/load') {
    if (params.sessionId === process.env.EGM_FAKE_LOST) {
      send({ id, error: { code: -32002, message: `Resource not found: Session ${params.sessionId} not found` } });
      return;
    }
    sessions.set(params.sessionId, { started: true, first: false });
    say(params.sessionId, 'Réplique de l’historique : ne fait pas partie du tour.');
    send({ id, result: {} });
  } else if (method === 'session/prompt') {
    prompt(id, params).catch((error) => send({ id, error: { code: -32603, message: String(error) } }));
  } else if (method === 'session/close') {
    send({ id, result: {} });
  } else if (id !== undefined) {
    send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, end).trim();
    buffer = buffer.slice(end + 1);
    if (line) handle(JSON.parse(line));
  }
});
process.stdin.on('end', () => process.exit(0));
