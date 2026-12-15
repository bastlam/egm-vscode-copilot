// Phase 1 command line for the EGM Office engine (no UI).
// node office/engine/cli.ts --project <dir> --workflow egm-review --args "<text>" [--model auto] [--goldfish-model auto]
//   [--language French] [--answers "0|texte|1"] [--max-parallel 8] [--engine copilot|claude|codex] [--bin <path>]
//   [--commands ask|never] [--approvals "y|n:raison"]
// node office/engine/cli.ts --project <dir> --resume <runId> [--message "<text>"] [--answers ...]
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { OfficeRun, listRuns } from './engine.ts';
import type { OfficeEvent } from './engine.ts';
import type { Engine } from './copilot.ts';

function option(name: string, fallback?: string): string {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1] !== undefined) return process.argv[index + 1];
  if (fallback === undefined) throw new Error(`--${name} is required`);
  return fallback;
}

const project = resolve(option('project'));
const runtime = resolve(option('runtime', join(project, '.github', 'egm-copilot', 'runtime')));
if (!existsSync(join(runtime, 'skills'))) throw new Error(`EGM runtime not found: ${runtime}`);
const scripted = option('answers', '').split('|').filter((value) => value !== '');
const minutes = (value: string): number => Number(value) * 60_000;
// --resume <runDir or runId> continues an earlier run on its own lead session (--message optional).
const resumeArg = option('resume', '').replace(/[\\/]+$/, '');
const previous = resumeArg
  ? listRuns(project).find((r) => r.runId === resumeArg || resolve(r.runDir) === resolve(resumeArg))
  : undefined;
if (resumeArg && !previous) throw new Error(`No resumable run found for ${resumeArg}`);
// A resumed run keeps its engine (runs without one ran on Copilot CLI).
const engine = (previous?.engine ?? option('engine', 'copilot')) as Engine;
if (!['copilot', 'claude', 'codex'].includes(engine)) throw new Error(`--engine must be copilot, claude or codex, not ${engine}`);
const bin = option('bin', '') || undefined;
// --commands ask: the Elephant's commands wait for an approval, scripted with --approvals (y, or
// n with an optional reason), else asked on stdin.
const commands = option('commands', 'never') === 'ask' ? 'ask' : 'never';
const approvals = option('approvals', '').split('|').filter((value) => value !== '');

const run = new OfficeRun({
  project,
  runtime,
  engine,
  bin,
  workflow: previous?.workflow ?? option('workflow'),
  args: previous?.args ?? option('args', ''),
  model: previous?.model ?? option('model', 'auto'),
  // --goldfish-model: the Goldfish reviewers' model (the lead's by default); a resumed run keeps its own.
  goldfishModel: previous ? previous.goldfishModel ?? previous.model : option('goldfish-model', '') || option('model', 'auto'),
  // --effort, --goldfish-effort: reasoning efforts (low, medium, high…); a resumed run keeps its own.
  effort: previous ? previous.effort : option('effort', '') || undefined,
  goldfishEffort: previous ? previous.goldfishEffort : option('goldfish-effort', '') || undefined,
  language: previous?.language ?? option('language', 'French'),
  resume: previous ? { runDir: previous.runDir, sessionId: previous.sessionId, message: option('message', '') } : undefined,
  maxParallel: Number(option('max-parallel', '8')),
  leadTimeoutMs: minutes(option('lead-timeout-min', '20')),
  goldfishTimeoutMs: minutes(option('goldfish-timeout-min', '25')),
  maxTurns: Number(option('max-turns', '30')),
  commands,
  answer: async ({ gate, question }) => {
    const next = scripted.shift();
    if (next !== undefined) {
      if (gate && /^\d+$/.test(next)) return `option ${next}: ${gate.options[Number(next)] ?? next}`;
      return next;
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const text = await rl.question(gate ? `${gate.question}\n${gate.options.map((o, i) => `  ${i}. ${o}`).join('\n')}\n> ` : `${question}\n> `);
    rl.close();
    return gate && /^\d+$/.test(text.trim()) ? `option ${text.trim()}: ${gate.options[Number(text.trim())]}` : text;
  },
});

const clock = (): string => new Date().toLocaleTimeString('fr-FR');
run.on('event', (event: OfficeEvent) => {
  const e = event as Record<string, unknown>;
  const brief = { ...e };
  if (typeof brief.output === 'string') brief.output = `${(brief.output as string).slice(-300)}`;
  console.log(`[${clock()}] ${JSON.stringify(brief)}`);
  if (event.type === 'approval') {
    void (async () => {
      let choice = approvals.shift();
      if (choice === undefined) {
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        choice = await rl.question('Allow? y / n:reason\n> ');
        rl.close();
      }
      const allow = /^y/i.test(choice.trim());
      run.answerApproval(event.id, allow, allow ? undefined : choice.replace(/^n:?/i, '').trim() || undefined);
    })();
  }
});

// Ctrl+C: the engine CLIs lead process groups of their own (out of the terminal's reach), so the
// run stops them; a second Ctrl+C quits at once.
process.once('SIGINT', () => {
  run.stop();
  process.once('SIGINT', () => process.exit(130));
});
const status = await run.start();
console.log(`[${clock()}] status=${status} runDir=${run.runDir}`);
process.exit(status === 'done' ? 0 : 1);
