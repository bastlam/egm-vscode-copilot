// EGM in a project: where its runtime is found, and the command that installs it: from the
// installer and EGM bundled in the extension (offline), or else from the latest release (the same
// script as the GUIDE's « Installation sans clone »). No dependency on VS Code,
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

/**
 * The installer bundled in the extension (`installer/`, see installer_files in egm_copilot/office.py)
 * when it is complete: its folder, or undefined (a VSIX built without EGM installs from the release).
 */
function bundledInstaller(extensionPath) {
  const dir = path.join(extensionPath, 'installer');
  const complete = fs.existsSync(path.join(dir, 'egm_copilot', '__main__.py')) && fs.existsSync(path.join(dir, 'egm-upstream', '.egm-revision'));
  return complete ? dir : undefined;
}

/** Runs the bundled installer's module: its folder first on sys.path, then the arguments. */
const RUN_MODULE = "import runpy, sys; sys.path.insert(0, sys.argv.pop(1)); runpy.run_module('egm_copilot', run_name='__main__')";

const psQuote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const shQuote = (text) => `'${String(text).replace(/'/g, `'\\''`)}'`;

/**
 * The terminal that installs EGM. With `installer` (bundled in the extension) and a Python 3.10+
 * found, the installer runs from there with EGM bundled next to it: nothing is downloaded. Else
 * the release's script, downloaded to a temporary file, run with the scope (and project folder),
 * then removed (it also brings a portable Python on Windows when none is found). Its arguments go straight to the shell's process
 * (no shell parses them), so a folder with spaces or quotes is safe. The terminal stays open to
 * read the output and answer the prerequisite questions. `isTransient`: VS Code does not restore it
 * on the next start; it would run its process again with the same arguments, which reinstalled EGM
 * in the project at every restart, unasked.
 */
function installTerminal(scope, folder, platform = process.platform, installer = undefined) {
  const options = scope === 'user' ? ['--scope', 'user'] : ['--scope', 'project', '--project', folder];
  if (platform === 'win32') {
    const online = [
      '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072',
      "$file = Join-Path ([IO.Path]::GetTempPath()) 'install-egm.ps1'",
      `Invoke-RestMethod ${psQuote(`${RELEASES}/install-egm.ps1`)} -OutFile $file`,
      `try { & $file ${options.map(psQuote).join(' ')} } finally { Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue }`,
    ];
    // The first Python 3.10+ (not the Microsoft Store stub, as install.ps1); -I keeps the project
    // folder (the current one) and PYTHONPATH out of its imports.
    const offline = installer ? [
      '$python = $null',
      '$prefix = @()',
      "foreach ($candidate in @(@('py', '-3'), @('python'), @('python3'))) {",
      '  $command = Get-Command $candidate[0] -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1',
      "  if (-not $command -or $command.Source -match '\\\\Microsoft\\\\WindowsApps\\\\python3?\\.exe$') { continue }",
      '  $arguments = @($candidate | Select-Object -Skip 1)',
      "  try { & $command.Source @arguments -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>$null } catch { continue }",
      '  if ($LASTEXITCODE -eq 0) { $python = $command.Source; $prefix = $arguments; break }',
      '}',
      'if ($python) {',
      "  Write-Host '[EGM] Installing EGM bundled with EGM Office (no download)...'",
      `  & $python @prefix -I -c ${psQuote(RUN_MODULE)} ${psQuote(installer)} install ${options.map(psQuote).join(' ')}`,
      "  if ($LASTEXITCODE -eq 0) { Write-Host '[EGM] Installation completed.' } else { Write-Host \"[EGM] Installation failed (exit code $LASTEXITCODE).\" }",
      '} else {',
      "  Write-Host '[EGM] No Python 3.10+ found: installing from the latest release (Internet needed).'",
      ...online.map((line) => `  ${line}`),
      '}',
    ] : online;
    const script = ["$ErrorActionPreference = 'Stop'", ...offline].join('\n');
    // A process-level policy only: a policy set by the organization still wins.
    return {
      shellPath: 'powershell.exe',
      shellArgs: ['-NoProfile', '-NoExit', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      script,
      isTransient: true,
    };
  }
  const online = [
    'file="$(mktemp)"',
    `curl -fsSL ${shQuote(`${RELEASES}/install-egm.sh`)} -o "$file" && bash "$file" ${options.map(shQuote).join(' ')}`,
    'rm -f "$file"',
  ];
  const script = (installer ? [
    'python=""',
    'for candidate in python3 python; do',
    `  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then python="$candidate"; break; fi`,
    'done',
    'if [ -n "$python" ]; then',
    "  echo '[EGM] Installing EGM bundled with EGM Office (no download)...'",
    `  if "$python" -I -c ${shQuote(RUN_MODULE)} ${shQuote(installer)} install ${options.map(shQuote).join(' ')}; then echo '[EGM] Installation completed.'; else echo "[EGM] Installation failed (exit code $?)."; fi`,
    'else',
    "  echo '[EGM] No Python 3.10+ found: installing from the latest release (Internet needed).'",
    ...online.map((line) => `  ${line}`),
    'fi',
  ] : online).concat('exec bash').join('\n');
  return { shellPath: 'bash', shellArgs: ['-c', script], script, isTransient: true };
}

module.exports = { RELEASES, findRuntime, runtimeFor, installedVersion, scopeOf, outdatedEgm, installTerminal, bundledInstaller };
