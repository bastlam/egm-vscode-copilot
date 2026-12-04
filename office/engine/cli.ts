// Phase 1 command line for the EGM Office engine (no UI).
// node office/engine/cli.ts --project <dir> --workflow egm-review --args "<text>" [--model auto] [--goldfish-model auto]
//   [--language French] [--answers "0|texte|1"] [--max-parallel 8] [--engine copilot|claude|codex] [--bin <path>]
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
  language: previous?.language ?? option('language', 'French'),
  resume: previous ? { runDir: previous.runDir, sessionId: previous.sessionId, message: option('message', '') } : undefined,
  maxParallel: Number(option('max-parallel', '8')),
  leadTimeoutMs: minutes(option('lead-timeout-min', '20')),
  goldfishTimeoutMs: minutes(option('goldfish-timeout-min', '25')),
  maxTurns: Number(option('max-turns', '30')),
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
});

const status = await run.start();
console.log(`[${clock()}] status=${status} runDir=${run.runDir}`);
process.exit(status === 'done' ? 0 : 1);
