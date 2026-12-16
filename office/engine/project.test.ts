// EGM in a project: where its runtime is found, and the terminal that installs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { findRuntime, runtimeFor, installedVersion, scopeOf, outdatedEgm, installTerminal, bundledInstaller, RELEASES } = require('../project.cjs');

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

test('the installed version is read from the manifest next to the runtime', () => {
  const root = mkdtempSync(join(tmpdir(), 'egm-project-'));
  try {
    const runtime = join(root, 'egm-copilot', 'runtime');
    mkdirSync(join(runtime, 'skills'), { recursive: true });
    assert.equal(installedVersion(runtime), undefined, 'no manifest');
    assert.equal(installedVersion(undefined), undefined);
    const manifest = join(root, 'egm-copilot', 'manifest.json');
    writeFileSync(manifest, '{ not json');
    assert.equal(installedVersion(runtime), undefined, 'an unreadable manifest');
    writeFileSync(manifest, JSON.stringify({ schema: 1, package: 'egm-copilot' }));
    assert.equal(installedVersion(runtime), undefined, 'a manifest without a version');
    writeFileSync(manifest, JSON.stringify({ schema: 1, package: 'egm-copilot', version: '0.10.2', revision: 'abc' }));
    assert.equal(installedVersion(runtime), '0.10.2');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('an install older than EGM Office is outdated, with the scope of its runtime', () => {
  const root = mkdtempSync(join(tmpdir(), 'egm-project-'));
  try {
    const home = join(root, 'home');
    const folder = join(root, 'project');
    const write = (scope: string, version: string) => {
      const runtime = runtimeFor(scope, folder, home);
      mkdirSync(join(runtime, 'skills'), { recursive: true });
      writeFileSync(join(runtime, '..', 'manifest.json'), JSON.stringify({ version }));
      return runtime;
    };
    const user = write('user', '0.10.2');
    assert.equal(scopeOf(user, folder, home), 'user');
    assert.deepEqual(outdatedEgm(user, '0.11.1', folder, home), { version: '0.10.2', scope: 'user' });
    assert.deepEqual(outdatedEgm(user, '0.11.1', undefined, home), { version: '0.10.2', scope: 'user' });
    assert.equal(outdatedEgm(user, '0.10.2', folder, home), undefined, 'same version');
    assert.equal(outdatedEgm(user, '0.9.9', folder, home), undefined, 'a newer install');
    const project = write('project', '0.9.10');
    assert.equal(scopeOf(project, folder, home), 'project');
    assert.deepEqual(outdatedEgm(project, '0.11.1', folder, home), { version: '0.9.10', scope: 'project' });
    assert.equal(outdatedEgm(join(root, 'nowhere', 'runtime'), '0.11.1', folder, home), undefined, 'unknown version');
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

test('the install terminal is never restored by VS Code, which would run the installer again at the next start', () => {
  for (const platform of ['win32', 'linux']) {
    assert.equal(installTerminal('project', '/p', platform).isTransient, true, platform);
  }
});

test('Linux and macOS: the release script runs in bash, the folder quoted for the shell', () => {
  const terminal = installTerminal('project', "/home/me/l'appli", 'linux');
  assert.equal(terminal.shellPath, 'bash');
  assert.deepEqual(terminal.shellArgs, ['-c', terminal.script]);
  assert.ok(terminal.script.includes(`curl -fsSL '${RELEASES}/install-egm.sh'`));
  assert.ok(terminal.script.includes(`'--project' '/home/me/l'\\''appli'`));
});

test('the installer bundled in the extension is used only when it is complete', () => {
  const root = mkdtempSync(join(tmpdir(), 'egm-installer-'));
  try {
    assert.equal(bundledInstaller(root), undefined, 'a VSIX built without EGM');
    mkdirSync(join(root, 'installer', 'egm_copilot'), { recursive: true });
    writeFileSync(join(root, 'installer', 'egm_copilot', '__main__.py'), '');
    assert.equal(bundledInstaller(root), undefined, 'no EGM next to the installer');
    mkdirSync(join(root, 'installer', 'egm-upstream'));
    writeFileSync(join(root, 'installer', 'egm-upstream', '.egm-revision'), 'abc\n');
    assert.equal(bundledInstaller(root), join(root, 'installer'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('with the bundled installer, the terminal runs it offline with Python 3.10+, else the release script', () => {
  const win = installTerminal('project', "C:\\Projets\\l'appli", 'win32', "C:\\ext\\l'installer").script;
  assert.match(win, /& \$python @prefix -I -c '[^\n]*runpy\.run_module\(''egm_copilot''[^\n]*' 'C:\\ext\\l''installer' install '--scope' 'project' '--project' 'C:\\Projets\\l''appli'/);
  assert.ok(win.includes("sys.version_info >= (3, 10)"));
  assert.ok(win.includes('WindowsApps'), 'not the Microsoft Store stub');
  assert.ok(win.indexOf('$python @prefix') < win.indexOf(`${RELEASES}/install-egm.ps1`), 'the release script only without Python');
  const sh = installTerminal('user', '/p', 'linux', "/ext/l'installer").script;
  assert.match(sh, /"\$python" -I -c '[^\n]*' '\/ext\/l'\\''installer' install '--scope' 'user'/);
  assert.ok(sh.indexOf('"$python" -I') < sh.indexOf(`${RELEASES}/install-egm.sh`));
  assert.ok(sh.trimEnd().endsWith('exec bash'));
  // Without it: the release script as before.
  assert.ok(!installTerminal('user', '/p', 'linux').script.includes('$python'));
});

