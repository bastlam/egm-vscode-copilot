// Fake `claude -p` for engine tests: plays a scripted lead and Goldfish reviewers with Claude Code's argv.
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const fail = (message, code = 2) => { process.stderr.write(message); process.exit(code); };
if (argv[0] !== '-p' || argv[1] === undefined) fail('the prompt must follow -p first');
const prompt = argv[1];
const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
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

const helperFirst = prompt.startsWith('You are the dunce of EGM Office');
if (helperFirst || prompt.startsWith('Next message from the person') || prompt.startsWith('A new question from the Elephant')) {
  if (!disallowed.includes('Write') || !disallowed.includes('Edit')) fail('the help is not read-only');
  if (argv.includes('--no-session-persistence')) fail('the help keeps its session');
  if (helperFirst ? !value('--session-id') : !value('--resume')) fail('session expected');
  process.stdout.write(`Aide (${model}) : ${prompt.split('\n').filter(Boolean).pop()}\n`);
  process.exit(0);
}

if (prompt.startsWith('You are an EGM Goldfish reviewer')) {
  if (!disallowed.includes('Write') || !disallowed.includes('Edit')) fail('goldfish is not read-only');
  if (!argv.includes('--no-session-persistence')) fail('goldfish sessions must not be kept');
  if (prompt.includes('ALWAYS-FAIL')) fail('reviewer crashed', 1);
  if (prompt.includes('SLOW')) await new Promise((r) => setTimeout(r, 5000));
  process.stdout.write(`- Major: constat du relecteur (${model}).\n`);
  process.exit(0);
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
  process.stdout.write('Relecteurs lancés.\nEGM-OFFICE: WAIT\n');
  process.exit(0);
}

if (!value('--resume') || argv.includes('--session-id')) fail('later lead turns must resume the session');
if (prompt.startsWith('Goldfish results')) {
  const ok = prompt.includes('01-style (style): completed') && prompt.includes('01-zoom_out (zoom_out): not run (failed twice)');
  if (!ok) fail(`unexpected results prompt: ${prompt}`);
  process.stdout.write('Synthèse écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Passer à l’étape 8", "Arrêter"]}\n```\n');
  process.exit(0);
}
if (prompt.startsWith('The person resumes')) {
  const message = /Their message: (.*)/.exec(prompt)?.[1] ?? '';
  process.stdout.write(`Reprise.\n\n\`\`\`egm-gate\n{"question": "Reprise : ${message}", "options": ["Continuer"]}\n\`\`\`\n`);
  process.exit(0);
}
if (prompt.startsWith('The person answered:')) {
  process.stdout.write(`Réponse reçue : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE\n`);
  process.exit(0);
}
fail(`unexpected prompt: ${prompt}`);
