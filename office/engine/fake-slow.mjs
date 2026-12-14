// Test wrapper around a fake CLI: `node fake-slow.mjs <fake-*.mjs> <its arguments>`.
// While the file named by EGM_FAKE_SLOW exists, plays an engine CLI busy in its turn that has
// started a helper (as an MCP server or a command of the Elephant would): the helper's pid is
// added to `<EGM_FAKE_SLOW>.pids`, then nothing more happens until the CLI is stopped. Otherwise
// it is the fake CLI itself.
import { appendFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [target] = process.argv.splice(2, 1);
const slow = process.env.EGM_FAKE_SLOW;
if (slow && existsSync(slow)) {
  // On Windows, Node would end the helper with its own job; a native CLI would not: detached.
  const helper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, detached: process.platform === 'win32',
  });
  appendFileSync(`${slow}.pids`, `${helper.pid}\n`);
  setInterval(() => {}, 1000);
} else {
  await import(pathToFileURL(target).href);
}
