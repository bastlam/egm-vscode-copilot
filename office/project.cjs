// EGM in a project: where its runtime is found, and the command that installs it from the latest
// release (the same script as the GUIDE's « Installation sans clone »). No dependency on VS Code,
// so it can be tested on its own (see engine/project.test.ts).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compareVersions } = require('./update.cjs');

const RELEASES = 'https://github.com/bastlam/egm-vscode-copilot/releases/latest/download';

/** EGM's runtime for this folder: the project's install first, then the user's. */
function findRuntime(folder, home = os.homedir()) {
  const candidates = [
    ...(folder ? [path.join(folder, '.github', 'egm-copilot', 'runtime')] : []),
    path.join(home, '.copilot', 'egm-copilot', 'runtime'),
  ];
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'skills')));
}

/**
 * The egm-copilot version recorded in the manifest next to this runtime (the installer writes
 * `manifest.json` at the root of the install), or undefined when it cannot be read.
 */
function installedVersion(runtime) {
  if (!runtime) return undefined;
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(path.dirname(runtime), 'manifest.json'), 'utf8'));
    const version = manifest?.version;
    return typeof version === 'string' && /^\d+\.\d+\.\d+/.test(version) ? version : undefined;
  } catch {
    return undefined;
  }
}

/** The install's scope, from where its runtime is: the project's, or the user's. */
function scopeOf(runtime, folder, home = os.homedir()) {
  return folder && path.resolve(runtime) === path.resolve(runtimeFor('project', folder, home)) ? 'project' : 'user';
}

/**
 * The EGM install behind this runtime when it is older than `current` (EGM Office's version):
 * its version and scope, or undefined when it is up to date or its version is unknown.
 */
function outdatedEgm(runtime, current, folder, home = os.homedir()) {
  const version = installedVersion(runtime);
  if (!version || compareVersions(version, current) >= 0) return undefined;
  return { version, scope: scopeOf(runtime, folder, home) };
}

/** Where a fresh install for this scope puts the runtime (to notice when the install is done). */
function runtimeFor(scope, folder, home = os.homedir()) {
  return scope === 'user'
    ? path.join(home, '.copilot', 'egm-copilot', 'runtime')
    : path.join(folder, '.github', 'egm-copilot', 'runtime');
}

const psQuote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const shQuote = (text) => `'${String(text).replace(/'/g, `'\\''`)}'`;

/**
 * The terminal that installs EGM: the release's script, downloaded to a temporary file, run with
 * the scope (and project folder), then removed. Its arguments go straight to the shell's process
 * (no shell parses them), so a folder with spaces or quotes is safe. The terminal stays open to
 * read the output and answer the prerequisite questions. `isTransient`: VS Code does not restore it
 * on the next start; it would run its process again with the same arguments, which reinstalled EGM
 * in the project at every restart, unasked.
 */
function installTerminal(scope, folder, platform = process.platform) {
  const options = scope === 'user' ? ['--scope', 'user'] : ['--scope', 'project', '--project', folder];
  if (platform === 'win32') {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
      "$file = Join-Path ([IO.Path]::GetTempPath()) 'install-egm.ps1'",
      `Invoke-RestMethod ${psQuote(`${RELEASES}/install-egm.ps1`)} -OutFile $file`,
      `try { & $file ${options.map(psQuote).join(' ')} } finally { Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue }`,
    ].join('\n');
    // A process-level policy only: a policy set by the organization still wins.
    return {
      shellPath: 'powershell.exe',
      shellArgs: ['-NoProfile', '-NoExit', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      script,
      isTransient: true,
    };
  }
  const script = [
    'file="$(mktemp)"',
    `curl -fsSL ${shQuote(`${RELEASES}/install-egm.sh`)} -o "$file" && bash "$file" ${options.map(shQuote).join(' ')}`,
    'rm -f "$file"',
    'exec bash',
  ].join('\n');
  return { shellPath: 'bash', shellArgs: ['-c', script], script, isTransient: true };
}

module.exports = { RELEASES, findRuntime, runtimeFor, installedVersion, scopeOf, outdatedEgm, installTerminal };
