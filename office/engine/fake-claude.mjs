// Fake `claude -p` for engine tests: plays a scripted lead and Goldfish reviewers with Claude Code's argv.
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const fail = (message, code = 2) => { process.stderr.write(message); process.exit(code); };
if (argv[0] !== '-p' || argv[1] === undefined) fail('the prompt must follow -p first');
const prompt = argv[1];
const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
// Claude Code's stream-json: an init event, the account limit, then the result with its usage.
const say = (text) => {
  if (value('--output-format') !== 'stream-json' || !argv.includes('--verbose')) fail('stream-json output expected');
  const events = [
    // The model resolved by Claude Code: `sonnet` → claude-sonnet-9-9 (none passed: its default).
    { type: 'system', subtype: 'init', session_id: value('--session-id') ?? value('--resume') ?? 'none', model: `claude-${model === 'default' ? 'opus' : model}-9-9` },
    { type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', rateLimitType: 'five_hour', utilization: 0.82, resetsAt: 1796400000 } },
    { type: 'result', subtype: 'success', is_error: false, result: text, total_cost_usd: 0.25,
      usage: { input_tokens: 100, cache_creation_input_tokens: 50, cache_read_input_tokens: 1000, output_tokens: 40 } },
  ];
  process.stdout.write(events.map((e) => `${JSON.stringify(e)}\n`).join(''));
  process.exit(0);
};
// Every word after --disallowedTools up to the next option (variadic, as in Claude Code).
const disallowed = (() => {
  const start = argv.indexOf('--disallowedTools');
  if (start < 0) return [];
  const rest = argv.slice(start + 1);
  const end = rest.findIndex((arg) => arg.startsWith('-'));
  return end < 0 ? rest : rest.slice(0, end);
})();
const model = value('--model') ?? 'default';
if (model === 'missing-model') fail(`There's an issue with the selected model (${model}). It may not exist or you may not have access to it.`, 1);
if (process.env.EGM_FAKE_CLAUDE_LOG) appendFileSync(process.env.EGM_FAKE_CLAUDE_LOG, JSON.stringify(argv.slice(2)) + '\n');
// The Elephant with commands (egmOffice.elephantCommands = ask): every permission prompt goes to
// the approval server named in --mcp-config, which waits for the person's answer.
const approvalTool = value('--permission-prompt-tool');
if (approvalTool) {
  if (approvalTool !== 'mcp__egm_office__approve') fail(`unexpected approval tool ${approvalTool}`);
  if (value('--permission-mode') !== 'acceptEdits') fail('with approvals, edits run freely and commands are asked');
  if (disallowed.includes('Bash') || !disallowed.includes('Agent')) fail('with approvals, the shell stays and subagents do not');
  const config = value('--mcp-config');
  if (!config) fail('the approval server needs its MCP config');
  if (prompt.includes('Run the EGM workflow') && !prompt.includes('## Commands\n')) fail('the guide misses the Commands section');
  if (prompt.includes('FAKE-COMMAND')) {
    // Plays Claude Code: starts the server, asks it about one Bash command, reports the decision.
    const { spawn } = await import('node:child_process');
    const { readFileSync } = await import('node:fs');
    const server = JSON.parse(readFileSync(config, 'utf8')).mcpServers.egm_office;
    const child = spawn(server.command, server.args, { env: { ...process.env, ...server.env }, stdio: ['pipe', 'pipe', 'inherit'] });
    const replies = new Map();
    let buffer = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        replies.get(message.id)?.(message);
      }
    });
    const call = (id, method, params) => new Promise((resolve) => {
      replies.set(id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
    await call(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fake-claude', version: '1' } });
    const tools = await call(2, 'tools/list', {});
    if (tools.result.tools[0]?.name !== 'approve') fail('the server has no approve tool');
    // FAKE-COMMANDS-2: a second command after the first answer (« always allow » then runs it unasked).
    const count = prompt.includes('FAKE-COMMANDS-2') ? 2 : 1;
    const said = [];
    for (let n = 1; n <= count; n++) {
      const reply = await call(2 + n, 'tools/call', { name: 'approve', arguments: { tool_name: 'Bash', tool_use_id: `toolu_fake${n}`, input: { command: n === 1 ? 'python dump.py' : 'python -m unittest', description: n === 1 ? 'Lire les classeurs' : 'Lancer les tests' } } });
      const decision = JSON.parse(reply.result.content[0].text);
      said.push(`${decision.behavior}${decision.message ? ` (${decision.message})` : ''}`);
    }
    child.stdin.end();
    say(`Commande : ${said.join(' / ')}\nEGM-OFFICE: DONE\n`);
  }
} else {
  if (value('--permission-mode') !== 'bypassPermissions') fail('no permission prompt can be answered in -p');
  if (!disallowed.includes('Bash') || !disallowed.includes('PowerShell') || !disallowed.includes('Agent')) fail('shell or subagents allowed');
}

const helperFirst = prompt.startsWith('You are Willy, the dunce of EGM Office');
if (helperFirst || prompt.startsWith('Next message from the person') || prompt.startsWith('A new question from the Elephant')) {
  if (!disallowed.includes('Write') || !disallowed.includes('Edit')) fail('the help is not read-only');
  if (argv.includes('--no-session-persistence')) fail('the help keeps its session');
  if (helperFirst ? !value('--session-id') : !value('--resume')) fail('session expected');
  say(`Aide (${model}) : ${prompt.split('\n').filter(Boolean).pop()}\n`);
}

if (prompt.startsWith('You are an EGM Goldfish reviewer')) {
  if (!disallowed.includes('Write') || !disallowed.includes('Edit')) fail('goldfish is not read-only');
  if (!argv.includes('--no-session-persistence')) fail('goldfish sessions must not be kept');
  if (prompt.includes('ALWAYS-FAIL')) fail('reviewer crashed', 1);
  if (prompt.includes('SLOW')) await new Promise((r) => setTimeout(r, 5000));
  say(`- Major: constat du relecteur (${model}).\n`);
}

if (disallowed.includes('Write')) fail('the lead must be able to write');
if (prompt.startsWith('The person starts a new EGM Office action in this same session')) {
  // A new action on an earlier action's session: resumed, never a new one; the new guide follows.
  if (!value('--resume') || argv.includes('--session-id')) fail('a continued session must be resumed');
  if (!prompt.includes('Run the EGM workflow')) fail('the guide of the new action is missing');
  say(`Suite de la session ${value('--resume')}.
EGM-OFFICE: DONE
`);
}
if (prompt.includes('Run the EGM workflow')) {
  if (!value('--session-id') || argv.includes('--resume')) fail('first lead turn must start a session');
  if (!prompt.startsWith('# Claude Code note')) fail('the Claude lead misses its note');
  const runDir = /into (.+?)[\\/]dispatch[\\/]/.exec(prompt)?.[1];
  if (!runDir) fail('no dispatch directory in the guide');
  const dispatch = join(runDir, 'dispatch');
  mkdirSync(dispatch, { recursive: true });
  writeFileSync(join(dispatch, '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: 'Relire.' }));
  writeFileSync(join(dispatch, '01-zoom_out.json'), JSON.stringify({ key: 'zoom_out', title: 'Zoom Out', task: 'ALWAYS-FAIL' }));
  say('Relecteurs lancés.\nEGM-OFFICE: WAIT\n');
}

if (!value('--resume') || argv.includes('--session-id')) fail('later lead turns must resume the session');
if (prompt.startsWith('Goldfish results')) {
  const ok = prompt.includes('01-style (style): completed') && prompt.includes('01-zoom_out (zoom_out): not run (failed twice)');
  if (!ok) fail(`unexpected results prompt: ${prompt}`);
  say('Synthèse écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Passer à l’étape 8", "Arrêter"]}\n```\n');
}
if (prompt.startsWith('The person resumes')) {
  const message = /Their message: (.*)/.exec(prompt)?.[1] ?? '';
  say(`Reprise.\n\n\`\`\`egm-gate\n{"question": "Reprise : ${message}", "options": ["Continuer"]}\n\`\`\`\n`);
}
if (prompt.startsWith('The person answered:')) {
  say(`Réponse reçue : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE\n`);
}
fail(`unexpected prompt: ${prompt}`);
