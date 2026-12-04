"""Checks the tools EGM Office needs (`code` on PATH, GitHub Copilot CLI) and offers fixes.

Claude Code (the optional `claude` engine of EGM Office) is reported, never required.

Every fix is shown first and runs only after the person agrees (or with --yes).
"""
from dataclasses import dataclass, field
import os
from pathlib import Path
import shutil
import subprocess
import sys

VSCODE_DOCS = "https://code.visualstudio.com/docs/setup/setup-overview"
COPILOT_DOCS = "https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli"
CLAUDE_DOCS = "https://docs.claude.com/en/docs/claude-code/setup"
CODEX_DOCS = "https://developers.openai.com/codex/cli"


@dataclass
class Fix:
    """A proposed correction: a command to run, or a change to the user PATH (Windows)."""
    description: str
    command: list = field(default_factory=list)
    path_entry: str = ""


@dataclass
class Check:
    name: str
    ok: bool
    detail: str
    fixes: list = field(default_factory=list)
    help: str = ""


def _windows():
    return os.name == "nt"


def code_candidates():
    """Usual VS Code CLI locations, used when `code` is installed but not on PATH."""
    if _windows():
        # User install (%LOCALAPPDATA%\Programs) first, then system installs.
        roots = [Path(os.environ["LOCALAPPDATA"]) / "Programs"] if os.environ.get("LOCALAPPDATA") else []
        roots += [Path(os.environ[name]) for name in ("ProgramFiles", "ProgramFiles(x86)") if os.environ.get(name)]
        return [root / "Microsoft VS Code" / "bin" / "code.cmd" for root in roots]
    if sys.platform == "darwin":
        return [Path("/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"),
                Path.home() / "Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"]
    return [Path("/usr/share/code/bin/code"), Path("/snap/bin/code"), Path("/usr/bin/code"),
            Path("/var/lib/flatpak/exports/bin/com.visualstudio.code")]


def copilot_candidates():
    if _windows():
        local = os.environ.get("LOCALAPPDATA", "")
        return [Path(local) / "GitHubCopilotCLI" / "copilot.exe", Path(local) / "Microsoft" / "WinGet" / "Links" / "copilot.exe"] if local else []
    return [Path.home() / ".local/bin/copilot", Path("/usr/local/bin/copilot"), Path("/opt/homebrew/bin/copilot")]


def claude_candidates():
    """The native installer's location, then the binary bundled with the Claude Code VS Code extension."""
    exe = "claude.exe" if _windows() else "claude"
    candidates = [Path.home() / ".local" / "bin" / exe]
    extensions = Path.home() / ".vscode" / "extensions"
    if extensions.is_dir():
        bundled = sorted(extensions.glob("anthropic.claude-code-*"), reverse=True)
        candidates += [folder / "resources" / "native-binary" / exe for folder in bundled]
    return candidates


def codex_candidates():
    """The native binary of a global npm install of @openai/codex (on Windows only codex.cmd is on PATH)."""
    if _windows():
        appdata = os.environ.get("APPDATA", "")
        roots = [Path(appdata) / "npm" / "node_modules"] if appdata else []
        target, exe = "x86_64-pc-windows-msvc", "codex.exe"
    else:
        roots = [Path("/usr/local/lib/node_modules"), Path("/opt/homebrew/lib/node_modules"),
                 Path.home() / ".npm-global" / "lib" / "node_modules"]
        target, exe = "*", "codex"
    candidates = []
    for root in roots:
        candidates += sorted((root / "@openai" / "codex" / "node_modules" / "@openai").glob(f"codex-*/vendor/{target}/bin/{exe}"))
    return candidates


def find_code(which=None):
    which = which or shutil.which
    """(path, on_path): the VS Code CLI, and whether it is reachable through PATH."""
    found = which("code")
    if found:
        return found, True
    for candidate in code_candidates():
        if candidate.is_file():
            return str(candidate), False
    return None, False


def find_copilot(which=None):
    which = which or shutil.which
    found = which("copilot")
    if found:
        return found, True
    for candidate in copilot_candidates():
        if candidate.is_file():
            return str(candidate), False
    return None, False


def find_claude(which=None):
    which = which or shutil.which
    found = which("claude")
    if found:
        return found, True
    for candidate in claude_candidates():
        if candidate.is_file():
            return str(candidate), False
    return None, False


def _installer(which):
    if _windows() and which("winget"):
        return "winget"
    if sys.platform == "darwin" and which("brew"):
        return "brew"
    if which("snap"):
        return "snap"
    return None


def check_code(which=None):
    which = which or shutil.which
    path, on_path = find_code(which)
    if path and on_path:
        return Check("code", True, f"VS Code command line: {path}")
    if path:
        bin_dir = str(Path(path).parent)
        fixes = [Fix(f"Add {bin_dir} to your user PATH", path_entry=bin_dir)] if _windows() else []
        hint = ("In VS Code, run 'Shell Command: Install 'code' command in PATH'."
                if sys.platform == "darwin" else f"Add {bin_dir} to PATH in your shell profile.")
        return Check("code", False, f"VS Code is installed ({path}) but `code` is not on PATH.", fixes,
                     "" if _windows() else hint)
    installer = _installer(which)
    fixes = {
        "winget": [Fix("Install VS Code with winget", ["winget", "install", "-e", "--id", "Microsoft.VisualStudioCode"])],
        "brew": [Fix("Install VS Code with Homebrew", ["brew", "install", "--cask", "visual-studio-code"])],
        "snap": [Fix("Install VS Code with snap", ["sudo", "snap", "install", "code", "--classic"])],
    }.get(installer, [])
    return Check("code", False, "VS Code command line (`code`) not found.", fixes, f"Install VS Code: {VSCODE_DOCS}")


def check_copilot(which=None, run=None):
    which, run = which or shutil.which, run or subprocess.run
    path, on_path = find_copilot(which)
    if path:
        try:
            version = run([path, "--version"], capture_output=True, text=True, timeout=30).stdout.strip().splitlines()[0]
        except (OSError, subprocess.SubprocessError, IndexError):
            version = "version unknown"
        note = "" if on_path else " (not on PATH: EGM Office uses its full path)"
        return Check("copilot", True, f"GitHub Copilot CLI: {path} — {version}{note}",
                     help="Run `copilot` once and sign in (/login) if you have not yet.")
    fixes = []
    if _windows() and which("winget"):
        fixes.append(Fix("Install GitHub Copilot CLI with winget", ["winget", "install", "-e", "--id", "GitHub.Copilot"]))
    if which("npm"):
        fixes.append(Fix("Install GitHub Copilot CLI with npm (Node.js 22+)", ["npm", "install", "-g", "@github/copilot"]))
    return Check("copilot", False, "GitHub Copilot CLI (`copilot`) not found.", fixes,
                 f"Install it: {COPILOT_DOCS}, then run `copilot` once to sign in.")


def check_claude(which=None, run=None):
    """Optional: Claude Code, used only when the EGM Office setting egmOffice.engine is `claude`."""
    which, run = which or shutil.which, run or subprocess.run
    path, on_path = find_claude(which)
    if not path:
        return Check("claude", False, "Claude Code (`claude`) not found (optional: EGM Office engine `claude`).",
                     help=f"Install Claude Code ({CLAUDE_DOCS}) or the Claude Code for VS Code extension.")
    try:
        version = run([path, "--version"], capture_output=True, text=True, timeout=30).stdout.strip().splitlines()[0]
    except (OSError, subprocess.SubprocessError, IndexError):
        version = "version unknown"
    note = "" if on_path else " (not on PATH: EGM Office finds it there)"
    return Check("claude", True, f"Claude Code (optional engine): {path} — {version}{note}",
                 help="Run `claude` once and sign in if you have not yet.")


def find_codex(which=None):
    which = which or shutil.which
    found = which("codex")
    if found:
        return found, True
    for candidate in codex_candidates():
        if candidate.is_file():
            return str(candidate), False
    return None, False


def check_codex(which=None, run=None):
    """Optional: Codex CLI, used only when the EGM Office setting egmOffice.engine is `codex`."""
    which, run = which or shutil.which, run or subprocess.run
    path, on_path = find_codex(which)
    if not path:
        return Check("codex", False, "Codex CLI (`codex`) not found (optional: EGM Office engine `codex`).",
                     help=f"Install it with `npm install -g @openai/codex` ({CODEX_DOCS}).")
    try:
        version = run([path, "--version"], capture_output=True, text=True, timeout=30).stdout.strip().splitlines()[0]
    except (OSError, subprocess.SubprocessError, IndexError):
        version = "version unknown"
    return Check("codex", True, f"Codex CLI (optional engine): {path} — {version}",
                 help="Run `codex login` (ChatGPT account or API key), or set up a local model in ~/.codex/config.toml.")


ENGINE_CHECKS = {"claude": check_claude, "codex": check_codex}


def check_all(which=None, run=None, engine="copilot"):
    """
    The VS Code command line, then the agent CLI of the EGM Office engine: only the chosen one
    (Copilot CLI by default), none when `engine` is None (EGM Office is not installed).
    """
    checks = [check_code(which)]
    if engine == "copilot":
        checks.append(check_copilot(which, run))
    elif engine in ENGINE_CHECKS:
        checks.append(ENGINE_CHECKS[engine](which, run))
    return checks


def ask(question, assume):
    """assume: True (--yes), False (--no-fix) or None (ask when a terminal is attached)."""
    if assume is not None:
        return assume
    if not sys.stdin or not sys.stdin.isatty():
        return False
    try:
        return input(f"{question} [y/N] ").strip().lower() in ("y", "yes", "o", "oui")
    except EOFError:
        return False


def add_to_user_path(entry):
    """Windows: append a directory to the user PATH (registry) and to this process."""
    import winreg  # Windows only
    import ctypes
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment", 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
        try:
            current, kind = winreg.QueryValueEx(key, "Path")
        except FileNotFoundError:
            current, kind = "", winreg.REG_EXPAND_SZ
        parts = [p for p in current.split(";") if p]
        if entry.lower() not in (p.lower() for p in parts):
            winreg.SetValueEx(key, "Path", 0, kind, ";".join([*parts, entry]))
    # Tell running programs (new terminals) that the environment changed.
    ctypes.windll.user32.SendMessageTimeoutW(0xFFFF, 0x001A, 0, "Environment", 0x0002, 5000, None)
    os.environ["PATH"] = os.environ.get("PATH", "") + os.pathsep + entry


def apply(fix, run=None):
    run = run or subprocess.run
    if fix.path_entry:
        add_to_user_path(fix.path_entry)
    else:
        run(fix.command, check=True)


def resolve(checks, assume=None, run=None, out=print):
    """Reports each check and offers its fixes; returns the checks after the fixes that ran."""
    for check in checks:
        out(f"[{'ok' if check.ok else 'missing'}] {check.detail}")
        if check.ok:
            if check.help:
                out(f"      {check.help}")
            continue
        for fix in check.fixes:
            shown = " ".join(fix.command) if fix.command else f"user PATH += {fix.path_entry}"
            if ask(f"      {fix.description} ({shown})?", assume):
                try:
                    apply(fix, run)
                except (OSError, subprocess.CalledProcessError) as error:
                    out(f"      Fix failed: {error}")
                    continue
                out("      Done. Open a new terminal (and restart VS Code) to pick up the change.")
                break
            out(f"      To fix it yourself: {shown}")
        if check.help:
            out(f"      {check.help}")
    if not any(not c.ok for c in checks):
        return checks
    # Checked again after the fixes, each with its own check.
    again = {"code": lambda: check_code(), "copilot": lambda: check_copilot(run=run), **{
        name: (lambda check=check: check(run=run)) for name, check in ENGINE_CHECKS.items()}}
    return [again[c.name]() if c.name in again else c for c in checks]
