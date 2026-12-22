// Engine CLIs for the extension: where each one is found, and how to install it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { findEngineBinary, setupOf, ENGINE_LABELS } = require('../engines.cjs');

function withHome(body: (home: string) => void): void {
  const home = mkdtempSync(join(tmpdir(), 'egm-engines-'));
  try {
    body(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

const touch = (file: string): string => {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, '');
  return file;
};

test('each engine CLI is found on PATH, at its usual place, or not at all', () =>
  withHome((home) => {
    const platform = process.platform;
    const exe = (name: string): string => (platform === 'win32' ? `${name}.exe` : name);
    // `system`: no real /usr/local/bin or /opt/homebrew/bin, where this machine may have a copilot.
    const options = { env: { PATH: '', LOCALAPPDATA: join(home, 'Local'), APPDATA: join(home, 'Roaming') }, platform, home, system: [join(home, 'system')] };
    for (const engine of ['copilot', 'claude', 'codex']) assert.equal(findEngineBinary(engine, engine, options), undefined, engine);
    const bin = join(home, 'bin');
    const copilot = touch(join(bin, exe('copilot')));
    assert.equal(findEngineBinary('copilot', 'copilot', { ...options, env: { ...options.env, PATH: bin } }), copilot);
    const claude = touch(join(home, '.local', 'bin', exe('claude')));
    assert.equal(findEngineBinary('claude', '', options), claude, 'native installer location');
    assert.equal(findEngineBinary('claude', 'claude', { ...options, extra: ['/nowhere/claude'] }), claude);
    if (platform !== 'win32') {
      const system = touch(join(home, 'system', 'copilot'));
      assert.equal(findEngineBinary('copilot', 'copilot', options), system, 'Homebrew or /usr/local/bin');
    }
  }));

test('Codex is found in a global npm install, and a configured path is used when it exists', () =>
  withHome((home) => {
    const options = { env: { PATH: '', APPDATA: join(home, 'Roaming') }, platform: 'win32', home };
    const codex = touch(join(home, 'Roaming', 'npm', 'node_modules', '@openai', 'codex', 'node_modules', '@openai',
      'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe'));
    assert.equal(findEngineBinary('codex', 'codex', options), codex);
    const custom = touch(join(home, 'tools', 'my-codex'));
    assert.equal(findEngineBinary('codex', custom, options), custom);
    assert.equal(findEngineBinary('codex', join(home, 'absent'), options), undefined);
  }));

test('Copilot: VS Code\'s copilot launcher is passed over for the npm install\'s native binary, kept as a last resort', () =>
  withHome((home) => {
    // VS Code puts bin/copilot-shim on PATH: its copilot.exe refuses a prompt on several lines.
    const shimDir = join(home, 'VS Code', 'bin', 'copilot-shim');
    const shim = touch(join(shimDir, 'copilot.exe'));
    const options = { env: { PATH: shimDir, APPDATA: join(home, 'Roaming'), LOCALAPPDATA: join(home, 'Local') }, platform: 'win32', home };
    assert.equal(findEngineBinary('copilot', 'copilot', options), shim, 'nothing else: the launcher still serves the Elephant');
    const native = touch(join(home, 'Roaming', 'npm', 'node_modules', '@github', 'copilot', 'node_modules', '@github', 'copilot-win32-x64', 'copilot.exe'));
    assert.equal(findEngineBinary('copilot', 'copilot', options), native);
    const installer = touch(join(home, 'Local', 'GitHubCopilotCLI', 'copilot.exe'));
    assert.equal(findEngineBinary('copilot', 'copilot', options), installer, 'the standalone installer comes first');
    const onPathBin = join(home, 'bin');
    const own = touch(join(onPathBin, 'copilot.exe'));
    assert.equal(findEngineBinary('copilot', 'copilot', { ...options, env: { ...options.env, PATH: `${shimDir};${onPathBin}` } }), own, 'another copilot on PATH wins');
  }));

test('install commands start a CLI that EGM Office can find, and say how to sign in', () => {
  assert.equal(setupOf('copilot', 'win32').command, 'winget install GitHub.Copilot', 'npm would only give copilot.cmd');
  assert.equal(setupOf('copilot', 'linux').command, 'npm install -g @github/copilot');
  assert.match(setupOf('claude', 'win32').command, /install\.ps1/);
  assert.match(setupOf('claude', 'darwin').command, /install\.sh \| bash/);
  assert.equal(setupOf('codex', 'win32').command, 'npm install -g @openai/codex');
  for (const engine of Object.keys(ENGINE_LABELS)) {
    const setup = setupOf(engine, 'linux');
    assert.match(setup.docs, /^https:\/\//);
    assert.ok(setup.signIn);
  }
});
