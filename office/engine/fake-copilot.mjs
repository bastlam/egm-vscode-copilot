// Fake `copilot -p` for engine tests: plays a scripted lead and Goldfish reviewers.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
// The lead with commands asked (egmOffice.elephantCommands = ask) runs through `copilot --acp`.
if (argv.includes('--acp')) {
  await import('./fake-copilot-acp.mjs');
  await new Promise(() => { /* served until stdin ends */ });
}
const prompt = argv[argv.indexOf('-p') + 1] ?? '';
const has = (flag) => argv.some((arg) => arg.startsWith(flag));
const fail = (message, code = 2) => { process.stderr.write(message); process.exit(code); };

// What the call consumed, written when the CLI exits (--usage-output-file), as Copilot CLI does.
const usageFile = argv.includes('--usage-output-file') ? argv[argv.indexOf('--usage-output-file') + 1] : undefined;
if (usageFile) {
  process.on('exit', (code) => {
    if (code !== 0) return;
    writeFileSync(usageFile, JSON.stringify({
      totalPremiumRequestCost: 1, totalNanoAiu: 2_500_000_000,
      modelMetrics: { [argv[argv.indexOf('--model') + 1]]: { requests: { count: 1, cost: 1 }, usage: { inputTokens: 1200, outputTokens: 80, cacheReadTokens: 900, cacheWriteTokens: 0, reasoningTokens: 0 } } },
      agentMetrics: {},
    }));
  });
}

if (!argv.includes('--model')) fail('missing --model');
const model = argv[argv.indexOf('--model') + 1];
if (model === 'missing-model') fail(`Execution failed: Model "${model}" is not available.`, 1);

// A session deleted since (EGM_FAKE_LOST): resuming it fails like the real CLI.
const resumed = argv.find((arg) => arg.startsWith('--resume='))?.slice('--resume='.length);
if (resumed && resumed === process.env.EGM_FAKE_LOST) fail(`Error: No session, task, or name matched '${resumed}'.\n`, 1);

if (prompt.includes('Continue the EGM workflow')) {
  if (!has('--session-id=')) fail('a recovered lead must start a new session');
  if (!prompt.includes('Étape 7 terminée. Suite ?') || !prompt.includes('The person answered:')) fail(`no run history: ${prompt}`);
  const next = /## Message for the lost session\n\n(.*)/.exec(prompt)?.[1] ?? '';
  process.stdout.write(`Repris sans session.\n\n\`\`\`egm-gate\n{"question": "Nouvelle session : ${next}", "options": ["Continuer"]}\n\`\`\`\n`);
  process.exit(0);
}

// The dunce's help: read-only, a new session for a conversation, then the same session resumed.
const helperFirst = prompt.startsWith('You are Willy, the dunce of EGM Office');
if (helperFirst || prompt.startsWith('Next message from the person') || prompt.startsWith('A new question from the Elephant')) {
  if (!has('--deny-tool=write') || !has('--deny-tool=shell')) fail('the help is not read-only');
  if (helperFirst !== has('--session-id=')) fail(helperFirst ? 'a new conversation must start a session' : 'the conversation must resume its session');
  if (!helperFirst && !has('--resume=')) fail('the conversation must resume its session');
  const asked = prompt.split('\n').filter(Boolean).pop();
  if (asked === 'FAIL') fail('helper crashed', 1);
  if (asked === 'SLOW') await new Promise((r) => setTimeout(r, 5000));
  const question = /## The Elephant's question\n\n(.*)/.exec(prompt)?.[1];
  const earlier = prompt.includes('# Your earlier conversation') ? ' (avec l’historique)' : '';
  process.stdout.write(`Aide (${model})${question ? ` sur « ${question} »` : ''}${earlier} : ${asked}\n`);
  process.exit(0);
}

// A colleague's opinion: read-only, one call, the parts of the document.
if (prompt.startsWith('You prepare a short document')) {
  if (!has('--deny-tool=write') || !has('--deny-tool=shell')) fail('the opinion is not read-only');
  const note = /what the person wants to add\n\n(.*)/.exec(prompt)?.[1];
  if (note === 'FAIL') fail('opinion crashed', 1);
  process.stdout.write(note === 'NOTHING' ? 'Je ne sais pas.\n' : `[[PROJECT]]\nNote : ${note}\n[[FACTS]]\n- Un fait.\n[[UNKNOWN]]\n- Rien.\n`);
  process.exit(0);
}

if (prompt.startsWith('You are an EGM Goldfish reviewer')) {
  if (!has('--deny-tool=write') || !has('--deny-tool=shell')) fail('goldfish is not read-only');
  // Like the real CLI: the session is saved in $COPILOT_HOME/session-state (when the test sets a home).
  const session = argv.find((arg) => arg.startsWith('--session-id='))?.slice('--session-id='.length);
  const home = process.env.COPILOT_HOME;
  if (home && session) {
    mkdirSync(join(home, 'session-state', session), { recursive: true });
    writeFileSync(join(home, 'session-state', session, 'workspace.yaml'), `id: ${session}\n`);
    if (process.env.EGM_FAKE_SEEN) writeFileSync(join(home, `seen-${session}`), '');
  }
  if (prompt.includes('ALWAYS-FAIL')) fail('reviewer crashed', 1);
  if (prompt.includes('SLOW')) await new Promise((r) => setTimeout(r, 5000));
  process.stdout.write(`- Major: constat du relecteur (${model}).\n`);
  process.exit(0);
}

if (prompt.includes('Run the EGM workflow')) {
  if (!has('--session-id=')) fail('first lead turn must start a session');
  // Explains the stages before any reviewer runs; what follows ASK is its question.
  const explains = /: EXPLAINS ASK (.*)/.exec(prompt)?.[1];
  if (explains) {
    process.stdout.write(`L’étape 9 n’a rien à relire.\n\n\`\`\`egm-gate\n${JSON.stringify({ question: explains, options: ['Passer à l’étape 8'] })}\n\`\`\`\n`);
    process.exit(0);
  }
  const runDir = /into (.+?)[\\/]dispatch[\\/]/.exec(prompt)?.[1];
  if (!runDir) fail('no dispatch directory in the guide');
  const dispatch = join(runDir, 'dispatch');
  mkdirSync(dispatch, { recursive: true });
  const slow = prompt.includes('args: slow') ? ' SLOW' : '';
  writeFileSync(join(dispatch, '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: `Relire.${slow}` }));
  writeFileSync(join(dispatch, '01-zoom_out.json'), JSON.stringify({ key: 'zoom_out', title: 'Zoom Out', task: 'ALWAYS-FAIL' }));
  // Asks a question in the same turn as a dispatch: the engine must hold it back.
  process.stdout.write('Relecteurs lancés.\n\n```egm-gate\n{"question": "Trop tôt ?", "options": ["a"]}\n```\n');
  process.exit(0);
}

if (!has('--resume=')) fail('later lead turns must resume the session');
if (prompt.startsWith('Goldfish results')) {
  const ok = prompt.includes('01-style (style): completed') && prompt.includes('01-zoom_out (zoom_out): not run (failed twice)');
  if (!ok || !prompt.includes('NOT shown')) fail(`unexpected results prompt: ${prompt}`);
  writeFileSync('synthesis_report.md', '# Synthèse\n');
  process.stdout.write('Synthèse écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Passer à l’étape 8", "Arrêter"]}\n```\n');
  process.exit(0);
}
if (prompt.startsWith('The person resumes')) {
  const message = /Their message: (.*)/.exec(prompt)?.[1] ?? '';
  const again = /it did not reach you: (.*)/.exec(prompt)?.[1];
  const question = `Reprise : ${message}${again ? ` (réponse redonnée : ${again})` : ''}`;
  process.stdout.write(`Reprise.\n\n\`\`\`egm-gate\n{"question": "${question}", "options": ["Continuer"]}\n\`\`\`\n`);
  process.exit(0);
}
if (prompt.startsWith('The person answered:')) {
  process.stdout.write(`Réponse reçue : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE\n`);
  process.exit(0);
}
fail(`unexpected prompt: ${prompt}`);
