// EGM Office engines: where each agent CLI is found, and how to install it and sign in. No
// dependency on VS Code, so it can be tested on its own (see engine/engines.test.ts).
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ENGINE_LABELS = { copilot: 'Copilot CLI', claude: 'Claude Code', codex: 'Codex CLI' };

/** How to get each engine: the command run in a VS Code terminal, its docs, how to sign in. */
const SETUP = {
  copilot: {
    // npm would only put copilot.cmd on Windows' PATH, which EGM Office cannot start without a shell.
    command: (platform) => (platform === 'win32' ? 'winget install GitHub.Copilot' : 'npm install -g @github/copilot'),
    docs: 'https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli',
    signIn: 'copilot (then /login)',
  },
  claude: {
    // The native installer puts claude in ~/.local/bin, where EGM Office looks for it.
    command: (platform) => (platform === 'win32'
      ? 'powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://claude.ai/install.ps1 | iex"'
      : 'curl -fsSL https://claude.ai/install.sh | bash'),
    docs: 'https://docs.claude.com/en/docs/claude-code/setup',
    signIn: 'claude',
  },
  codex: {
    command: () => 'npm install -g @openai/codex',
    docs: 'https://developers.openai.com/codex/cli',
    signIn: 'codex login (or a local model in ~/.codex/config.toml)',
  },
};

function setupOf(engine, platform = process.platform) {
  const setup = SETUP[engine] ?? SETUP.copilot;
  return { command: setup.command(platform), docs: setup.docs, signIn: setup.signIn };
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** An executable reachable through PATH, as `spawn` (no shell) can start it; `skip` leaves some out. */
function onPath(name, env = process.env, platform = process.platform, skip = () => false) {
  const extensions = platform === 'win32' ? ['.exe', '.com'] : [''];
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  for (const dir of String(env[key] || '').split(platform === 'win32' ? ';' : ':')) {
    if (!dir) continue;
    for (const extension of extensions) {
      const candidate = path.join(dir, name + extension);
      if (isFile(candidate) && !skip(candidate)) return candidate;
    }
  }
  return undefined;
}

/** Native binaries of a global npm install of @openai/codex (on Windows only codex.cmd is on PATH). */
function codexNpmBinaries(env = process.env, platform = process.platform, home = os.homedir()) {
  const roots = platform === 'win32'
    ? [env.APPDATA && path.join(env.APPDATA, 'npm', 'node_modules')]
    : ['/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules', path.join(home, '.npm-global', 'lib', 'node_modules')];
  const exe = platform === 'win32' ? 'codex.exe' : 'codex';
  const found = [];
  for (const root of roots.filter(Boolean)) {
    const scope = path.join(root, '@openai', 'codex', 'node_modules', '@openai');
    let packages = [];
    try {
      packages = fs.readdirSync(scope).filter((name) => name.startsWith('codex-'));
    } catch { /* not installed there */ }
    for (const name of packages) {
      let targets = [];
      try {
        targets = fs.readdirSync(path.join(scope, name, 'vendor'));
      } catch { /* no binary */ }
      for (const target of targets) found.push(path.join(scope, name, 'vendor', target, 'bin', exe));
    }
  }
  return found;
}

/**
 * VS Code's own `copilot` launcher (`<VS Code>/bin/copilot-shim/copilot.exe`, put on PATH): it
 * starts the npm install's `copilot.cmd`, and refuses any argument cmd.exe cannot carry, such as a
 * prompt on several lines (`UnsupportedWindowsCommandValue`), which is how a Goldfish gets its task.
 */
function isVsCodeCopilotShim(file) {
  return path.basename(path.dirname(file)).toLowerCase() === 'copilot-shim';
}

/**
 * Native binaries of a global npm install of @github/copilot (`copilot-<platform>-<arch>`, inside
 * the package or hoisted next to it): what its `copilot.cmd` (Windows) ends up starting.
 */
function copilotNpmBinaries(env = process.env, platform = process.platform, home = os.homedir()) {
  const roots = platform === 'win32'
    ? [env.APPDATA && path.join(env.APPDATA, 'npm', 'node_modules')]
    : ['/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules', path.join(home, '.npm-global', 'lib', 'node_modules')];
  const exe = platform === 'win32' ? 'copilot.exe' : 'copilot';
  const found = [];
  for (const root of roots.filter(Boolean)) {
    for (const scope of [path.join(root, '@github', 'copilot', 'node_modules', '@github'), path.join(root, '@github')]) {
      let packages = [];
      try {
        packages = fs.readdirSync(scope).filter((name) => name.startsWith(`copilot-${platform}-`));
      } catch { /* not installed there */ }
      for (const name of packages) found.push(path.join(scope, name, exe));
    }
  }
  return found;
}

/**
 * The executable of an engine, or undefined when it cannot be found. `configured` is the
 * egmOffice.<engine>Path setting: another value than the plain command name is taken as is when
 * it names a file or a command on PATH. `extra` lists more candidates (Claude Code's binary
 * bundled with its VS Code extension).
 */
function findEngineBinary(engine, configured, { env = process.env, platform = process.platform, home = os.homedir(), extra = [], system = ['/usr/local/bin', '/opt/homebrew/bin'] } = {}) {
  const name = engine === 'claude' ? 'claude' : engine === 'codex' ? 'codex' : 'copilot';
  const setting = String(configured || '').trim() || name;
  if (setting !== name) return isFile(setting) ? setting : onPath(setting, env, platform);
  const exe = platform === 'win32' ? `${name}.exe` : name;
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const candidates = {
    copilot: [
      ...(platform === 'win32'
        ? [path.join(local, 'GitHubCopilotCLI', exe), path.join(local, 'Microsoft', 'WinGet', 'Links', exe)]
        : [path.join(home, '.local', 'bin', exe), ...system.map((dir) => path.join(dir, exe))]),
      ...copilotNpmBinaries(env, platform, home),
    ],
    claude: [path.join(home, '.local', 'bin', exe)],
    codex: codexNpmBinaries(env, platform, home),
  }[name];
  // VS Code's copilot launcher only when there is no other (the Goldfish cannot start through it).
  const shim = name === 'copilot' ? isVsCodeCopilotShim : () => false;
  return onPath(name, env, platform, shim) ?? [...candidates, ...extra].find((candidate) => candidate && isFile(candidate))
    ?? (name === 'copilot' ? onPath(name, env, platform) : undefined);
}

module.exports = { ENGINE_LABELS, setupOf, findEngineBinary, onPath, codexNpmBinaries, copilotNpmBinaries, isVsCodeCopilotShim };
