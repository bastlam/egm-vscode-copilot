// EGM Office engine: drives the lead turn by turn and runs Goldfish reviewers in parallel.
import { EventEmitter } from 'node:events';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { runCopilot, leadFlags, goldfishFlags } from './copilot.ts';
import type { CopilotResult } from './copilot.ts';
import {
  officeGuide, firstLeadPrompt, goldfishPrompt, resultsPrompt, answerPrompt,
  parseTurnEnd, readDispatches,
} from './protocol.ts';
import type { Dispatch, Gate } from './protocol.ts';

export interface RunOptions {
  project: string;
  /** Installed EGM package root (runtime). */
  runtime: string;
  workflow: string;
  args: string;
  model: string;
  language: string;
  maxParallel: number;
  leadTimeoutMs: number;
  goldfishTimeoutMs: number;
  maxTurns: number;
  /** Supplies the person's answer to a gate (index or text) or open question. */
  answer: (prompt: { gate?: Gate; question?: string }) => Promise<string>;
  bin?: string;
}

export type OfficeEvent =
  | { type: 'run.start'; runId: string; runDir: string; workflow: string; model: string }
  | { type: 'lead.turn.start'; turn: number }
  | { type: 'lead.turn.end'; turn: number; ms: number; output: string; end: string }
  | { type: 'lead.error'; turn: number; detail: string }
  | { type: 'goldfish.start'; id: string; key: string; title: string; attempt: number }
  | { type: 'goldfish.end'; id: string; key: string; status: 'completed' | 'not run'; ms: number; report: string; attempt: number }
  | { type: 'gate'; gate: Gate }
  | { type: 'question'; question: string }
  | { type: 'answer'; answer: string }
  | { type: 'run.end'; status: 'done' | 'failed' | 'max-turns'; turns: number };

/** The brief's author, as EGM resolves it; the lead has no shell to read it itself. */
export function gitAuthor(project: string): string {
  try {
    return execFileSync('git', ['config', 'user.name'], { cwd: project, encoding: 'utf8', windowsHide: true }).trim();
  } catch {
    return process.env.GIT_AUTHOR_NAME ?? '';
  }
}

export class OfficeRun extends EventEmitter {
  readonly runId: string;
  readonly runDir: string;
  readonly options: RunOptions;
  private readonly sessionId = randomUUID();
  private readonly handled = new Set<string>();

  constructor(options: RunOptions) {
    super();
    this.options = options;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    this.runId = `${options.workflow}-${stamp}`;
    this.runDir = resolve(options.project, '.egm-office', 'runs', this.runId);
  }

  private emitEvent(event: OfficeEvent): void {
    appendFileSync(join(this.runDir, 'events.jsonl'), JSON.stringify({ ts: Date.now(), ...event }) + '\n');
    this.emit('event', event);
  }

  async start(): Promise<'done' | 'failed' | 'max-turns'> {
    const o = this.options;
    mkdirSync(join(this.runDir, 'dispatch'), { recursive: true });
    mkdirSync(join(this.runDir, 'results'), { recursive: true });
    this.emitEvent({ type: 'run.start', runId: this.runId, runDir: this.runDir, workflow: o.workflow, model: o.model });
    const guide = officeGuide(o.runtime, this.runDir, o.language);
    let prompt = firstLeadPrompt(guide, o.workflow, o.args, gitAuthor(o.project));
    for (let turn = 1; turn <= o.maxTurns; turn += 1) {
      this.emitEvent({ type: 'lead.turn.start', turn });
      const result = await this.lead(prompt, turn === 1);
      if (result.code !== 0 || result.timedOut) {
        this.emitEvent({ type: 'lead.error', turn, detail: result.timedOut ? 'timeout' : result.stderr.slice(-2000) });
        this.emitEvent({ type: 'run.end', status: 'failed', turns: turn });
        return 'failed';
      }
      const end = parseTurnEnd(result.stdout);
      writeFileSync(join(this.runDir, `lead-turn-${String(turn).padStart(2, '0')}.md`), result.stdout);
      this.emitEvent({ type: 'lead.turn.end', turn, ms: result.ms, output: result.stdout, end: end.kind });
      if (end.kind === 'done') {
        this.emitEvent({ type: 'run.end', status: 'done', turns: turn });
        return 'done';
      }
      const dispatches = readDispatches(join(this.runDir, 'dispatch'), this.handled);
      if (dispatches.length > 0) {
        // A dispatch always runs before any question: the lead must not ask while reviewers are pending.
        prompt = resultsPrompt(await this.runWave(dispatches));
        continue;
      }
      if (end.kind === 'gate') {
        this.emitEvent({ type: 'gate', gate: end.gate });
        const answer = await o.answer({ gate: end.gate });
        this.emitEvent({ type: 'answer', answer });
        prompt = answerPrompt(answer);
      } else if (end.kind === 'question') {
        this.emitEvent({ type: 'question', question: end.question });
        const answer = await o.answer({ question: end.question });
        this.emitEvent({ type: 'answer', answer });
        prompt = answerPrompt(answer);
      } else {
        prompt = 'You announced a dispatch but no new file is in the dispatch directory. Check the path and the file names, then continue.';
      }
    }
    this.emitEvent({ type: 'run.end', status: 'max-turns', turns: o.maxTurns });
    return 'max-turns';
  }

  private lead(prompt: string, first: boolean): Promise<CopilotResult> {
    const o = this.options;
    return runCopilot({
      prompt, cwd: o.project, model: o.model, bin: o.bin, flags: leadFlags(), timeoutMs: o.leadTimeoutMs,
      ...(first ? { sessionId: this.sessionId } : { resume: this.sessionId }),
    });
  }

  private async runWave(dispatches: Dispatch[]): Promise<string[]> {
    const lines: string[] = [];
    const queue = [...dispatches];
    const workers = Array.from({ length: Math.min(this.options.maxParallel, queue.length) }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) lines.push(await this.goldfish(item));
    });
    await Promise.all(workers);
    return lines.sort();
  }

  private async goldfish(dispatch: Dispatch): Promise<string> {
    const o = this.options;
    this.handled.add(dispatch.id);
    const report = join(this.runDir, 'results', `${dispatch.id}.md`);
    if (!dispatch.task) {
      this.emitEvent({ type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'not run', ms: 0, report, attempt: 0 });
      return `${dispatch.id} (${dispatch.key}): not run (unreadable dispatch file)`;
    }
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      this.emitEvent({ type: 'goldfish.start', id: dispatch.id, key: dispatch.key, title: dispatch.title, attempt });
      const result = await runCopilot({
        prompt: goldfishPrompt(dispatch.task, o.language), cwd: o.project, model: o.model, bin: o.bin,
        flags: goldfishFlags(), timeoutMs: o.goldfishTimeoutMs,
      });
      const ok = result.code === 0 && !result.timedOut && result.stdout.length > 0;
      if (ok) {
        writeFileSync(report, result.stdout + '\n');
        this.emitEvent({ type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'completed', ms: result.ms, report, attempt });
        return `${dispatch.id} (${dispatch.key}): completed, findings in ${report}`;
      }
      writeFileSync(report.replace(/\.md$/, `.attempt${attempt}.err.txt`), `${result.timedOut ? 'timeout\n' : ''}${result.stderr}`);
      this.emitEvent({ type: 'goldfish.end', id: dispatch.id, key: dispatch.key, status: 'not run', ms: result.ms, report, attempt });
    }
    return `${dispatch.id} (${dispatch.key}): not run (failed twice)`;
  }
}
