import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runCopilot } from './copilot.ts';
import { groupOptions, KILL_GRACE_MS } from './kill.ts';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

test('engine CLIs lead a process group of their own, except on Windows', () => {
  assert.deepEqual(groupOptions('linux'), { detached: true });
  assert.deepEqual(groupOptions('darwin'), { detached: true });
  assert.deepEqual(groupOptions('win32'), {});
});

test('stopping a run also ends what the CLI started, even a process holding its output', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-kill-'));
  const pidFile = join(dir, 'grandchild.pid');
  // A CLI that starts a long-lived helper sharing its stdout (as an MCP server or a shell command
  // could), then waits: before, the helper outlived the stop and kept the pipe, so no 'close'.
  // On Windows, Node puts the processes it starts in a job that dies with it: `detached` keeps
  // the helper out of it, as with a native CLI (Claude Code, Codex). Elsewhere it stays in the
  // CLI's process group.
  const cli = join(dir, 'cli.mjs');
  writeFileSync(cli, `
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const helper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
  stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, detached: process.platform === 'win32',
});
writeFileSync(${JSON.stringify(pidFile)}, String(helper.pid));
setInterval(() => {}, 1000);
`);
  const abort = new AbortController();
  try {
    const result = runCopilot({
      engine: 'claude', prompt: 'p', cwd: dir, model: '', flags: [], timeoutMs: 60_000,
      bin: process.execPath, binArgs: [cli], signal: abort.signal,
    });
    for (let i = 0; i < 100 && !existsSync(pidFile); i++) await sleep(50);
    const helper = Number(readFileSync(pidFile, 'utf8'));
    assert.ok(alive(helper), 'the helper runs');
    abort.abort();
    const ended = await Promise.race([result.then(() => true), sleep(KILL_GRACE_MS + 5000).then(() => false)]);
    assert.ok(ended, 'the run ends although the helper held its output');
    for (let i = 0; i < 40 && alive(helper); i++) await sleep(100);
    assert.equal(alive(helper), false, 'the helper is gone');
  } finally {
    abort.abort();
    if (existsSync(pidFile)) try { process.kill(Number(readFileSync(pidFile, 'utf8'))); } catch { /* gone */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a CLI that ignores SIGTERM is ended by SIGKILL after the grace delay (Linux, macOS)', { skip: process.platform === 'win32' && 'no signals on Windows: taskkill /F' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-kill-'));
  const cli = join(dir, 'stubborn.mjs');
  writeFileSync(cli, "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);\n");
  const abort = new AbortController();
  try {
    const result = runCopilot({
      engine: 'claude', prompt: 'p', cwd: dir, model: '', flags: [], timeoutMs: 60_000,
      bin: process.execPath, binArgs: [cli], signal: abort.signal,
    });
    await sleep(500);
    const stoppedAt = Date.now();
    abort.abort();
    const ended = await Promise.race([result.then(() => true), sleep(KILL_GRACE_MS + 3000).then(() => false)]);
    assert.ok(ended, 'the run ends');
    assert.ok(Date.now() - stoppedAt >= KILL_GRACE_MS - 200, 'after the grace delay, not before');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
