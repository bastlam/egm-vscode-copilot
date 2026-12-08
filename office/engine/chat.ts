// Goldfish reviewers requested by the Copilot Chat `egm` agent through the `egmGoldfish` tool:
// the chat stays the Elephant, EGM Office runs each reviewer as a fresh process, visibly.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runGoldfishWave, ignoreWorkFolder } from './engine.ts';
import type { GoldfishOutcome, OfficeEvent } from './engine.ts';
import type { Dispatch } from './protocol.ts';
import { ENGINE_NAMES } from './copilot.ts';
import type { Engine } from './copilot.ts';

export interface ChatReviewer {
  /** Persona file stem, for example `design_critic`. */
  key: string;
  title?: string;
  /** Self-contained reviewer task (absolute persona, target, range, standard, reading list, language). */
  task: string;
}

export interface ChatWaveOptions {
  project: string;
  reviewers: ChatReviewer[];
  model: string;
  language: string;
  maxParallel: number;
  timeoutMs: number;
  signal: AbortSignal;
  emit: (event: OfficeEvent) => void;
  bin?: string;
  binArgs?: string[];
  /** Agent CLI of the reviewers; defaults to `copilot`. */
  engine?: Engine;
  /** Directories outside the project the reviewers may read (the EGM package); Claude only. */
  readDirs?: string[];
}

export interface ChatWaveResult {
  dir: string;
  outcomes: GoldfishOutcome[];
  /** What the tool returns to the chat: each reviewer's status and full report. */
  text: string;
}

const MAX_REVIEWERS = 12;

/** Validates the tool input; returns an error message or undefined. */
export function checkReviewers(reviewers: unknown): string | undefined {
  if (!Array.isArray(reviewers) || reviewers.length === 0) return 'reviewers must be a non-empty array.';
  if (reviewers.length > MAX_REVIEWERS) return `at most ${MAX_REVIEWERS} reviewers per call.`;
  for (const [i, r] of reviewers.entries()) {
    if (!r || typeof r !== 'object') return `reviewers[${i}] must be an object.`;
    const { key, task } = r as Partial<ChatReviewer>;
    if (typeof key !== 'string' || !/^[\w-]+$/.test(key)) return `reviewers[${i}].key must be a persona file stem (letters, digits, _ or -).`;
    if (typeof task !== 'string' || task.trim().length < 20) return `reviewers[${i}].task must be the complete reviewer task.`;
  }
  return undefined;
}

export async function runChatWave(o: ChatWaveOptions): Promise<ChatWaveResult> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dir = resolve(o.project, '.egm-office', 'chat', stamp);
  ignoreWorkFolder(o.project);
  mkdirSync(dir, { recursive: true });
  const emit = (event: OfficeEvent): void => {
    appendFileSync(join(dir, 'events.jsonl'), JSON.stringify({ ts: Date.now(), ...event }) + '\n');
    o.emit(event);
  };
  const dispatches: Dispatch[] = o.reviewers.map((r, i) => ({
    id: `${String(i + 1).padStart(2, '0')}-${r.key}`, key: r.key, title: r.title || r.key, task: r.task,
  }));
  const outcomes = await runGoldfishWave(dispatches, {
    project: o.project, resultsDir: join(dir, 'results'), model: o.model, language: o.language,
    maxParallel: o.maxParallel, timeoutMs: o.timeoutMs, signal: o.signal, emit, bin: o.bin, binArgs: o.binArgs,
    engine: o.engine, readDirs: o.readDirs,
  });
  outcomes.sort((a, b) => a.id.localeCompare(b.id));
  return { dir, outcomes, text: chatText(outcomes, o.engine) };
}

export function chatText(outcomes: GoldfishOutcome[], engine: Engine = 'copilot'): string {
  const parts = [
    `EGM Office ran each Goldfish reviewer as a fresh, read-only ${ENGINE_NAMES[engine]} process (no conversation history).`,
    'A reviewer marked "not run" did not review: never count it as zero findings.',
    '',
  ];
  for (const o of outcomes) {
    parts.push(`## ${o.title} (${o.key}) — ${o.status}${o.reason ? ` (${o.reason})` : ''}`);
    if (o.status === 'completed') {
      parts.push(`Report file: ${o.report}`, '', readFileSync(o.report, 'utf8').trim());
    }
    parts.push('');
  }
  return parts.join('\n');
}
