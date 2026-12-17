// Stop, then resume, with every engine path: the stop ends the CLI at work and what it started
// (killTree), the run is listed as stopped on its lead session, and the resume ends the action on
// that same session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { OfficeRun, listRuns } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';
import { KILL_GRACE_MS } from './kill.ts';

const slowWrapper = resolve(import.meta.dirname, 'fake-slow.mjs');
const fakeOf = (name: string): string => resolve(import.meta.dirname, name);
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};
const within = <T>(promise: Promise<T>, ms: number, what: string): Promise<T> =>
  Promise.race([promise, sleep(ms).then(() => { throw new Error(`${what}: not ended after ${ms} ms`); })]);

const ENGINES: { name: string; fake: string; extra: Partial<RunOptions> }[] = [
  { name: 'Copilot CLI', fake: 'fake-copilot.mjs', extra: {} },
  { name: 'Copilot CLI over ACP (commands asked)', fake: 'fake-copilot.mjs', extra: { commands: 'ask' } },
  { name: 'Claude Code', fake: 'fake-claude.mjs', extra: { engine: 'claude', model: 'sonnet' } },
  { name: 'Codex CLI (exec)', fake: 'fake-codex.mjs', extra: { engine: 'codex', model: 'gpt-oss' } },
  { name: 'Codex CLI app-server (commands asked)', fake: 'fake-codex.mjs', extra: { engine: 'codex', model: 'gpt-oss', commands: 'ask' } },
];

for (const engine of ENGINES) {
  test(`${engine.name}: stopped while a CLI works, nothing it started is left, and the resume ends on the same session`, async () => {
    const project = mkdtempSync(join(tmpdir(), 'egm-office-stop-'));
    const slow = join(project, 'slow');
    const previous = process.env.EGM_FAKE_SLOW;
    process.env.EGM_FAKE_SLOW = slow;
    const options = (extra: Partial<RunOptions>): RunOptions => ({
      project, runtime: join(project, 'runtime'), workflow: 'egm-review', args: '', model: 'test-model',
      language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
      answer: async ({ gate }) => gate?.options[0] ?? 'ok',
      bin: process.execPath, binArgs: [slowWrapper, fakeOf(engine.fake)], ...engine.extra, ...extra,
    });
    const pids = (): number[] => (existsSync(`${slow}.pids`) ? readFileSync(`${slow}.pids`, 'utf8').split('\n').filter(Boolean).map(Number) : []);
    try {
      // After the first lead turn, the next CLI started (lead or Goldfish) stays busy: stopped then.
      const first = new OfficeRun(options({}));
      let stopping = false;
      first.on('event', (event: OfficeEvent) => {
        if (event.type === 'lead.turn.end' && !existsSync(slow)) writeFileSync(slow, '');
        if ((event.type === 'lead.turn.start' || event.type === 'goldfish.start') && existsSync(slow) && !stopping) {
          stopping = true;
          void (async () => {
            for (let i = 0; i < 100 && pids().length === 0; i++) await sleep(50);
            first.stop();
          })();
        }
      });
      assert.equal(await within(first.start(), 15_000, 'the stopped run'), 'stopped');
      const helpers = pids();
      assert.ok(helpers.length > 0, 'a CLI was at work when stopped');
      for (let i = 0; i < (KILL_GRACE_MS + 2000) / 100 && helpers.some(alive); i++) await sleep(100);
      assert.deepEqual(helpers.filter(alive), [], 'what the CLI started is gone');
      const [record] = listRuns(project);
      assert.equal(record.status, 'stopped');
      assert.ok(record.sessionId, 'the lead session is kept');

      rmSync(slow);
      const resumed = new OfficeRun(options({ resume: { runDir: record.runDir, sessionId: record.sessionId, message: '' } }));
      assert.equal(await within(resumed.start(), 15_000, 'the resumed run'), 'done');
      const [after] = listRuns(project);
      assert.equal(after.runDir, record.runDir, 'the same action');
      assert.equal(after.sessionId, record.sessionId, 'on the same lead session');
      assert.equal(after.status, 'done');
    } finally {
      if (previous === undefined) delete process.env.EGM_FAKE_SLOW; else process.env.EGM_FAKE_SLOW = previous;
      for (const pid of pids()) try { process.kill(pid); } catch { /* gone */ }
      // On Windows the folder stays locked a moment by the processes just stopped (EPERM, EBUSY):
      // retried, and never failing a test whose checks passed (it is only a temporary folder).
      try { rmSync(project, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in the temp folder */ }
    }
  });
}
