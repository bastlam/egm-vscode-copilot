// EGM in a project: where its runtime is found, and the terminal that installs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { findRuntime, runtimeFor, installTerminal, RELEASES } = require('../project.cjs');

test('the runtime is the project one first, then the user one, and only once it has skills', () => {
  const root = mkdtempSync(join(tmpdir(), 'egm-project-'));
  try {
    const home = join(root, 'home');
    const folder = join(root, 'project');
    assert.equal(findRuntime(folder, home), undefined);
    mkdirSync(join(runtimeFor('user', folder, home)), { recursive: true });
    assert.equal(findRuntime(folder, home), undefined, 'an empty runtime is not an install');
    mkdirSync(join(runtimeFor('user', folder, home), 'skills'));
    assert.equal(findRuntime(folder, home), runtimeFor('user', folder, home));
    assert.equal(findRuntime(undefined, home), runtimeFor('user', folder, home));
    mkdirSync(join(runtimeFor('project', folder, home), 'skills'), { recursive: true });
    assert.equal(findRuntime(folder, home), join(folder, '.github', 'egm-copilot', 'runtime'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Windows: the release script runs in PowerShell with the scope and a quoted project folder', () => {
  const folder = "C:\Projets\l'appli de test";
  const terminal = installTerminal('project', folder, 'win32');
  assert.equal(terminal.shellPath, 'powershell.exe');
  const encoded = terminal.shellArgs[terminal.shellArgs.indexOf('-EncodedCommand') + 1];
  assert.equal(Buffer.from(encoded, 'base64').toString('utf16le'), terminal.script);
  assert.ok(terminal.shellArgs.includes('-NoExit'), 'the terminal stays open to read the result');
  assert.ok(terminal.script.includes(`'${RELEASES}/install-egm.ps1'`));
  assert.ok(terminal.script.includes("'--scope' 'project' '--project' 'C:\Projets\l''appli de test'"));
  assert.match(installTerminal('user', folder, 'win32').script, /& \$file '--scope' 'user' \}/);
});

test('Linux and macOS: the release script runs in bash, the folder quoted for the shell', () => {
  const terminal = installTerminal('project', "/home/me/l'appli", 'linux');
  assert.equal(terminal.shellPath, 'bash');
  assert.deepEqual(terminal.shellArgs, ['-c', terminal.script]);
  assert.ok(terminal.script.includes(`curl -fsSL '${RELEASES}/install-egm.sh'`));
  assert.ok(terminal.script.includes(`'--project' '/home/me/l'\\''appli'`));
});
