// Fake `codex exec` for engine tests: plays a scripted lead and Goldfish reviewers with Codex CLI's
// argv, prompt on stdin and JSON events on stdout.
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const argv = process.argv.slice(2);
const fail = (message, code = 2) => { process.stderr.write(message); process.exit(code); };
const event = (value) => process.stdout.write(JSON.stringify(value) + '\n');
/** The agent's answer, as Codex reports it: its last message, then the end of the turn. */
const answer = (text) => {
  event({ type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text } });
  event({ type: 'turn.completed', usage: { input_tokens: 500, cached_input_tokens: 300, output_tokens: 20 } });
  process.exit(0);
};

if (argv[0] === 'app-server') {
  // The Elephant whose commands the person approves (codex-server.ts).
  const { serve } = await import('./fake-codex-server.mjs');
  await serve(argv);
  process.exit(0);
}
if (argv[0] !== 'exec') fail('codex must run as `codex exec`');
const resuming = argv[1] === 'resume';
if (!argv.includes('--json') || argv.at(-1) !== '-') fail('JSON events and the prompt on stdin are required');
const config = argv.flatMap((arg, i) => (argv[i - 1] === '-c' ? [arg] : []));
const disabled = argv.flatMap((arg, i) => (argv[i - 1] === '--disable' ? [arg] : []));
if (!config.includes('approval_policy="never"')) fail('no approval can be answered in codex exec');
for (const feature of ['multi_agent', 'multi_agent_v2', 'plugins']) if (!disabled.includes(feature)) fail(`${feature} must be off`);
const model = argv.includes('-m') ? argv[argv.indexOf('-m') + 1] : 'default';
if (process.env.EGM_FAKE_CODEX_LOG) appendFileSync(process.env.EGM_FAKE_CODEX_LOG, JSON.stringify(argv) + '\n');

let prompt = '';
for await (const chunk of process.stdin) prompt += chunk;

// The session to resume comes just before `-`; codex names new sessions itself.
const resumed = resuming ? argv.at(-2) : undefined;
if (resumed && resumed === process.env.EGM_FAKE_LOST) {
  process.stderr.write(`Error: thread/resume: thread/resume failed: no rollout found for thread id ${resumed} (code -32600)\n`);
  process.exit(1);
}
if (resumed && !resumed.startsWith('codex-')) fail(`resumed a session codex never started: ${resumed}`);
event({ type: 'thread.started', thread_id: resumed ?? `codex-${randomUUID()}` });
event({ type: 'turn.started' });
if (model === 'missing-model') {
  event({ type: 'error', message: `The model \`${model}\` does not exist or you do not have access to it.` });
  event({ type: 'turn.failed', error: { message: `The model \`${model}\` does not exist or you do not have access to it.` } });
  process.exit(1);
}

const helperFirst = prompt.startsWith('You are Willy, the dunce of EGM Office');
if (helperFirst || prompt.startsWith('Next message from the person') || prompt.startsWith('A new question from the Elephant')) {
  if (!config.includes('sandbox_mode="read-only"')) fail('the help is not read-only');
  if (argv.includes('--ephemeral')) fail('the help keeps its session');
  if (helperFirst === resuming) fail(helperFirst ? 'a new conversation must start a session' : 'the conversation must resume its session');
  answer(`Aide (${model}) : ${prompt.split('\n').filter(Boolean).pop()}`);
}

if (prompt.startsWith('You are an EGM Goldfish reviewer')) {
  if (!config.includes('sandbox_mode="read-only"')) fail('goldfish is not read-only');
  if (!argv.includes('--ephemeral')) fail('goldfish sessions must not be kept');
  if (prompt.includes('ALWAYS-FAIL')) fail('reviewer crashed', 1);
  answer(`- Major: constat du relecteur (${model}).`);
}

if (!config.includes('sandbox_mode="workspace-write"')) fail('the lead must be able to write the project');
if (prompt.includes('Continue the EGM workflow')) {
  if (resuming) fail('a recovered lead must start a new session');
  const next = /## Message for the lost session\n\n(.*)/.exec(prompt)?.[1] ?? '';
  answer(`Repris sans session.\n\n\`\`\`egm-gate\n{"question": "Nouvelle session : ${next}", "options": ["Continuer"]}\n\`\`\``);
}
if (prompt.includes('Run the EGM workflow')) {
  if (resuming) fail('first lead turn must start a session');
  if (!prompt.startsWith('# Codex note')) fail('the Codex lead misses its note');
  const runDir = /into (.+?)[\\/]dispatch[\\/]/.exec(prompt)?.[1];
  if (!runDir) fail('no dispatch directory in the guide');
  const dispatch = join(runDir, 'dispatch');
  mkdirSync(dispatch, { recursive: true });
  writeFileSync(join(dispatch, '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: 'Relire.' }));
  writeFileSync(join(dispatch, '01-zoom_out.json'), JSON.stringify({ key: 'zoom_out', title: 'Zoom Out', task: 'ALWAYS-FAIL' }));
  // Codex also reports its commands and reasoning: only the last agent message is the answer.
  event({ type: 'item.completed', item: { id: 'item_0', type: 'agent_message', text: 'Je lis le skill.' } });
  answer('Relecteurs lancés.\nEGM-OFFICE: WAIT');
}

if (!resuming) fail('later lead turns must resume the session');
if (prompt.startsWith('Goldfish results')) {
  const ok = prompt.includes('01-style (style): completed') && prompt.includes('01-zoom_out (zoom_out): not run (failed twice)');
  if (!ok) fail(`unexpected results prompt: ${prompt}`);
  answer('Synthèse écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Passer à l’étape 8", "Arrêter"]}\n```');
}
if (prompt.startsWith('The person resumes')) {
  const message = /Their message: (.*)/.exec(prompt)?.[1] ?? '';
  answer(`Reprise.\n\n\`\`\`egm-gate\n{"question": "Reprise : ${message}", "options": ["Continuer"]}\n\`\`\``);
}
if (prompt.startsWith('The person answered:')) {
  answer(`Réponse reçue : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE`);
}
fail(`unexpected prompt: ${prompt}`);
