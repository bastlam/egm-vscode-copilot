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
    { type: 'system', subtype: 'init', session_id: value('--session-id') ?? value('--resume') ?? 'none' },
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
if (value('--permission-mode') !== 'bypassPermissions') fail('no permission prompt can be answered in -p');
if (!disallowed.includes('Bash') || !disallowed.includes('PowerShell') || !disallowed.includes('Agent')) fail('shell or subagents allowed');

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
