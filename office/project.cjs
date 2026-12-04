// EGM in a project: where its runtime is found, and the command that installs it from the latest
// release (the same script as the README's « Installation sans clone »). No dependency on VS Code,
// so it can be tested on its own (see engine/project.test.ts).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const RELEASES = 'https://github.com/bastlam/egm-vscode-copilot/releases/latest/download';

/** EGM's runtime for this folder: the project's install first, then the user's. */
function findRuntime(folder, home = os.homedir()) {
  const candidates = [
    ...(folder ? [path.join(folder, '.github', 'egm-copilot', 'runtime')] : []),
    path.join(home, '.copilot', 'egm-copilot', 'runtime'),
  ];
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'skills')));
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
 * read the output and answer the prerequisite questions.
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
    };
  }
  const script = [
    'file="$(mktemp)"',
    `curl -fsSL ${shQuote(`${RELEASES}/install-egm.sh`)} -o "$file" && bash "$file" ${options.map(shQuote).join(' ')}`,
    'rm -f "$file"',
    'exec bash',
  ].join('\n');
  return { shellPath: 'bash', shellArgs: ['-c', script], script };
}

module.exports = { RELEASES, findRuntime, runtimeFor, installTerminal };
