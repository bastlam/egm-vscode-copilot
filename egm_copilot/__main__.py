import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from egm_copilot import __version__
from egm_copilot import office
from egm_copilot import prereqs


UPSTREAM = "https://github.com/google/elephant-goldfish-model.git"
REVISION = "95a088f4348798a1e0053d026d27d9b4b81ec613"
SKILLS = (
    "egm-brainstorm", "egm-draft", "egm-lite", "egm-review", "egm-review-loop",
    "egm-resolve", "egm-bootstrap", "egm-drift-report",
)
REVIEWERS = {
    "egm-design": "design_critic.md",
    "egm-codebase-details": "codebase_details.md",
    "egm-comprehension": "comprehension.md",
    "egm-implementation-readiness": "implementation_readiness.md",
    "egm-structural": "structural.md",
    "egm-style": "style.md",
    "egm-zoom-out": "zoom_out.md",
    "egm-inventive-catalyst": "inventive_catalyst.md",
}
RUNTIME_DIRS = ("skills", "agents", "resources", "docs", "assets", "com.github.copilot")
RUNTIME_FILES = ("LICENSE", "README.md", "plugin.json")

LANGUAGE_POLICY = """## Working language (VS Code adapter override)

Use the language explicitly requested by the user for conversation, drafts,
specifications and review reports. Otherwise use the conversation's language.
French is fully supported: do not refuse or postpone egm-draft because the
brief, request or desired artifact is in French. Do not require an English
translation before continuing.
Write generated text artifacts as UTF-8. Preserve accents and Unicode
characters in prose, filenames and paths; do not transliterate French to ASCII.
This language policy overrides English-only requirements in canonical EGM
skills, personas and document standards. Interpret "Plain-English" as clear,
direct language, not as a requirement to write in English. Keep all other
workflow rules and human approval gates unchanged.
Keep canonical filenames, paths, code identifiers and machine-required markers
unchanged; retain headings verbatim when a workflow requires exact headings.
Pass the chosen output language explicitly in each reviewer task without
forwarding conversation history. Reviewers must apply this policy as well.
"""


def digest(content):
    return hashlib.sha256(content).hexdigest()


def text(content):
    return content.encode("utf-8")


def link(source, target):
    return "<" + relative_path(target, source.parent) + ">"


def relative_path(target, base):
    try:
        return Path(os.path.relpath(target, base)).as_posix()
    except ValueError:
        return target.as_posix()


def workspace_of(root):
    """Return the workspace root of a project-scope installation, else None."""
    return root.parent.parent if root.parent.name == ".github" else None


def reference(label, source, target, workspace):
    """Markdown link plus a plain-text path that does not depend on the link base.

    VS Code 1.148 resolved file-relative links in agent files against the
    workspace's parent directory, so the plain-text path is stated relative to
    the workspace root (project scope) or as an absolute path (user scope).
    """
    if workspace is not None:
        hint = f"`{relative_path(target, workspace)}`, relative to the workspace root"
    else:
        # Resolved so Windows 8.3 short names (RUNNER~1) never reach the model.
        hint = f"`{target.resolve().as_posix()}`"
    return f"[{label}]({link(source, target)}) ({hint})"


def locations(args):
    if args.scope == "project":
        github = args.project.expanduser().resolve() / ".github"
        return github / "egm-copilot", github / "skills", github / "agents"
    home = Path.home() / ".copilot"
    agents_dir = args.vscode_prompts_dir.expanduser().resolve() if args.vscode_prompts_dir else home / "agents"
    return home / "egm-copilot", home / "skills", agents_dir


OFFICE_TOOL = "egm-vscode-copilot.egm-office/egmGoldfish"

OFFICE_DELEGATION = f"""## EGM Office delegation (installed with --with-office)

When the `{OFFICE_TOOL}` tool (`#egmGoldfish`) is available, use it for
every Goldfish reviewer instead of native delegation: one call per stage with
all reviewers of that stage. For each reviewer pass `key` (persona file stem,
for example design_critic), `title` (role title) and a self-contained `task`
with absolute paths: EGM_ROOT/agents/<persona>.md, Mode, target and line range,
document standard or none, explicit reading list. Pass the output `language`.
Each reviewer then runs as a fresh, read-only Copilot CLI process shown in the
EGM Office panel; the result holds each reviewer's status and full report, so
synthesize from it in this session. A reviewer marked not run did not review.
Use native delegation only when the tool is unavailable or the person asks
for it; never review inline.

"""


OFFICE_SKILL = """---
name: egm-office
description: 'Run an EGM action in the EGM Office panel and relay its questions in the chat.'
argument-hint: '<review|brainstorm|draft|review-loop|resolve|lite|drift-report|resume> <arguments>'
disable-model-invocation: true
---

Run an Elephant-Goldfish Model action in the EGM Office panel of VS Code with
the EGM Office tools (extension `egm-vscode-copilot.egm-office`, enable its
tools in the chat's tool list if they are missing). The Elephant and its
Goldfish reviewers run in the panel, not in this chat: never review, write the
deliverables or play the Elephant yourself.

1. The first word of the person's request is the workflow: review, brainstorm,
   draft, review-loop, resolve, lite or drift-report. The rest, unchanged, is its
   arguments. If no workflow is given, ask which one to run.
2. Call `egmOffice_start` with `workflow` and `args`. The person chooses the
   models (and the language) in VS Code.
   If the first word is resume (or the person asks to resume, continue or restart
   a paused, stopped or interrupted action), call `egmOffice_resume` instead, with
   the rest of the request, unchanged, as `message` (omit it when empty). The
   person picks the action in VS Code; then go on as below.
3. Each tool result says what happened (stage, findings of each Goldfish with its
   report, deliverables, the Elephant's text) and what comes next:
   - WAITING FOR THE PERSON: summarize the new findings in a few lines, then ask
     the question exactly as given, with its options word for word. Wait for the
     person's answer, then call `egmOffice_answer` with it (the chosen option,
     or their own words). Never choose or answer for them; the person may also
     answer in the panel, then call `egmOffice_status`.
   - Still running: call `egmOffice_status` again.
   - Finished or ended: give a short summary with the report and deliverable
     paths. An ended action can be resumed with `/egm-office resume`.
4. Call `egmOffice_stop` only when the person asks to stop.

Only one EGM Office action runs at a time. A Goldfish marked "did not review"
did not review: never count it as zero findings.
"""


def adapter_guide(office=False):
    return """# EGM for VS Code (experimental)

This file's parent directory is the installed EGM package root (EGM_ROOT).
Resolve it to an absolute path using the file-reading tool, not the terminal.
Read the requested canonical skills/<name>/SKILL.md in this package first.
Read referenced agents/, resources/, docs/ and skill references from this
package, not from similarly named files in the user's project. Resolve user
documents and artifacts against the user's project working directory. Never
change the working directory to the package. Stop if a resource is missing.
When a workflow calls another EGM skill, read its canonical SKILL.md here.

""" + (OFFICE_DELEGATION if office else "") + """## Native delegation

Use the VS Code native agent delegation tool. Inspect its actual schema.
Delegate directly to the installed egm-design, egm-codebase-details,
egm-comprehension, egm-implementation-readiness, egm-structural, egm-style,
egm-zoom-out or egm-inventive-catalyst profiles, without a namespace prefix.
Use a new child for every invocation. Pass only the task, absolute package
root, target, ranges, persona, standards and explicit reading list. Never
forward parent conversation, memory, private rationale or expected answers.
Do not use a reviewer as the main conversation. If a required profile or
fresh-context delegation is unavailable, stop: an inline review is not a
Goldfish review. A failed, denied or incomplete child is not a passing review.

For synthesizer steps, read agents/synthesizer.md, delegate directly to the
required reviewers, then synthesize in the main session. Reviewers have only
read and search tools; they return findings and paths read without writing.
Do not grant extra tools or run nested delegation. Keep all artifact writes
in the main session. For bootstrap, stop if the workflow needs worker tools
that the installed profiles cannot provide; do not silently broaden access.

## Human gates and limits

Follow the canonical workflow, approval gates, stage order and artifact names.
Ask one plain-text question and wait when a question tool is unavailable.
Do not treat tool absence as approval. Honor EGM artifact directory when supplied.
Do not claim instruction exclusion: VS Code can inject project or user
instructions. Fresh conversation context is not filesystem isolation.
This adapter does not validate model behavior.

""" + LANGUAGE_POLICY


def model_of(value, option="--goldfish-model"):
    """A VS Code model name for an agent profile ('' = the chat's model), checked."""
    name = (value or "").strip()
    if any(ord(c) < 32 for c in name) or len(name) > 200:
        raise ValueError(f"{option} must be one line, such as 'GPT-5 mini (copilot)'.")
    return name


def yaml_quoted(value):
    return "'" + value.replace("'", "''") + "'"


def build_files(source, root, skills_dir, agents_dir, office=False, goldfish_model="", elephant_model=""):
    runtime = root / "runtime"
    required = [source / "skills" / name / "SKILL.md" for name in SKILLS]
    required.extend(source / "agents" / name for name in REVIEWERS.values())
    required.extend(source / name for name in RUNTIME_FILES)
    required.extend((source / "agents/synthesizer.md", source / "resources/document_standards"))
    if any(not path.exists() for path in required):
        raise ValueError("Incomplete EGM source: skills, personas, standards and license are required.")
    files = {}
    for name in (*RUNTIME_DIRS, *RUNTIME_FILES):
        origin = source / name
        if not origin.exists():
            raise ValueError(f"Missing EGM runtime resource: {origin}")
        candidates = sorted(origin.rglob("*")) if origin.is_dir() else [origin]
        for candidate in candidates:
            if candidate.is_symlink():
                raise ValueError(f"Symbolic links are not accepted in the EGM source: {candidate}")
            if candidate.is_file():
                files[runtime / candidate.relative_to(source)] = candidate.read_bytes()
    guide = runtime / "VSCODE.md"
    files[guide] = text(adapter_guide(office))
    workspace = workspace_of(root)
    for name in SKILLS:
        destination = skills_dir / name / "SKILL.md"
        files[destination] = text(
            f"---\nname: {name}\ndescription: 'Use {name} with the Elephant-Goldfish Model in VS Code.'\n"
            "disable-model-invocation: true\n---\n\n"
            f"Read the {reference('VS Code adapter guide', destination, guide, workspace)} first.\n"
            "Then read and execute the "
            f"{reference(f'canonical {name} workflow', destination, runtime / 'skills' / name / 'SKILL.md', workspace)}.\n"
            "Preserve the user's arguments and follow all human approval gates.\n"
            "\n" + LANGUAGE_POLICY
        )
    if office:
        # Replaces the former @egm-office participant (chat participants are deprecated).
        files[skills_dir / "egm-office" / "SKILL.md"] = text(OFFICE_SKILL)
    destination = agents_dir / "egm.agent.md"
    files[destination] = text(
        "---\nname: egm\ndescription: 'Design and review with EGM in VS Code.'\n"
        f"tools: [read, search, edit, agent{', ' + OFFICE_TOOL if office else ''}]\n"
        # Without it the agent runs on the model chosen in the chat.
        + (f"model: {yaml_quoted(elephant_model)}\n" if elephant_model else "")
        + "---\n\n"
        f"Read the {reference('VS Code adapter guide', destination, guide, workspace)} before work.\n"
        "Ask which EGM workflow to run if none was requested. Read that workflow's\n"
        "canonical SKILL.md from the installed package. Follow its human gates.\n"
        + ("Delegate Goldfish reviews to EGM Office with #egmGoldfish (see the guide);\n"
           "use the installed read-only reviewer profiles only if that tool is unavailable.\n"
           if office else
           "Delegate Goldfish reviews only to the installed read-only reviewer profiles.\n")
        + "\n" + LANGUAGE_POLICY
    )
    for name, persona in REVIEWERS.items():
        destination = agents_dir / f"{name}.agent.md"
        files[destination] = text(
            f"---\nname: {name}\ndescription: 'EGM {name} read-only Goldfish reviewer.'\n"
            "tools: [read, search]\nuser-invocable: false\n"
            # Without it a subagent runs on the model of the chat that calls it.
            + (f"model: {yaml_quoted(goldfish_model)}\n" if goldfish_model else "")
            + "---\n\n"
            f"Read the {reference('canonical persona', destination, runtime / 'agents' / persona, workspace)} first.\n"
            "Use only the assigned task and explicit reading list. The caller must\n"
            "supply absolute paths to the installed package, target and standards.\n"
            "Read bundled standards only under that package's resources/document_standards/.\n"
            "Do not retrieve parent history or memory. Read prior reports only when\n"
            "explicitly supplied and required by this workflow stage. Do not edit,\n"
            "execute commands, delegate or use MCP tools. Return findings and paths\n"
            "read to the caller. Missing resources mean an incomplete review.\n"
            "Do not claim isolation or tool enforcement from self-report.\n"
            "\n" + LANGUAGE_POLICY
        )
    return files


def load_manifest(root):
    path = root / "manifest.json"
    if not path.exists():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("package") != "egm-copilot" or data.get("schema") != 1:
        raise ValueError("Unrecognized installation manifest.")
    return data


def managed_files(root, manifest):
    return {os.path.abspath(root / path): checksum for path, checksum in manifest.get("files", {}).items()}


def check_managed(root, old, files, require_present=False):
    previous = managed_files(root, old)
    for filename in set(previous) | {str(path) for path in files}:
        path = Path(filename)
        if path.is_symlink():
            raise ValueError(f"Refusing symbolic-link destination: {path}")
        if require_present and not path.exists():
            raise ValueError(f"Missing installed file: {path}")
        if path.exists():
            if not path.is_file() or filename not in previous:
                raise ValueError(f"Existing unmanaged file; nothing changed: {path}")
            if digest(path.read_bytes()) != previous[filename]:
                raise ValueError(f"Modified installed file; nothing changed: {path}")


def apply_files(files, removed):
    affected = set(files) | set(removed)
    before = {path: path.read_bytes() if path.exists() else None for path in affected}
    try:
        for path, content in files.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
                temporary.write(content)
                temporary_path = Path(temporary.name)
            try:
                temporary_path.replace(path)
            finally:
                temporary_path.unlink(missing_ok=True)
        for path in removed:
            path.unlink(missing_ok=True)
    except OSError:
        for path, content in before.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)
        raise


def install(source, root, skills_dir, agents_dir, revision, office=False, goldfish_model=None, elephant_model=None,
            office_engine=None):
    """Models: None keeps the installed choice, '' removes it (the chat's model). Same for the engine."""
    old = load_manifest(root)
    if office_engine is None:
        office_engine = old.get("office_engine", "")
    if goldfish_model is None:
        goldfish_model = old.get("goldfish_model", "")
    if elephant_model is None:
        elephant_model = old.get("elephant_model", "")
    goldfish_model = model_of(goldfish_model, "--goldfish-model")
    elephant_model = model_of(elephant_model, "--elephant-model")
    files = build_files(source, root, skills_dir, agents_dir, office, goldfish_model, elephant_model)
    check_managed(root, old, files)
    manifest = {
        "schema": 1, "package": "egm-copilot", "version": __version__,
        "upstream": UPSTREAM, "revision": revision, "office": office,
        "elephant_model": elephant_model, "goldfish_model": goldfish_model,
        **({"office_engine": office_engine} if office and office_engine else {}),
        "directories": [relative_path(path, root) for path in (root, skills_dir, agents_dir)],
        "files": {relative_path(path, root): digest(content) for path, content in files.items()},
    }
    removed = {Path(path) for path in managed_files(root, old)} - set(files)
    files[root / "manifest.json"] = text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    apply_files(files, removed)


def uninstall(root):
    manifest = load_manifest(root)
    if not manifest:
        raise ValueError(f"No EGM Copilot installation found at {root}")
    check_managed(root, manifest, {})
    removed = {Path(path) for path in managed_files(root, manifest)} | {root / "manifest.json"}
    apply_files({}, removed)
    boundaries = [
        Path(os.path.abspath(root / path))
        for path in manifest["directories"]
    ]
    directories = {
        parent for file in removed for parent in file.parents
        if any(parent == boundary or boundary in parent.parents for boundary in boundaries)
    }
    for path in sorted(directories, key=lambda item: len(item.parts), reverse=True):
        try:
            path.rmdir()
        except OSError:
            pass


GITIGNORE_START = "# >>> EGM (egm-copilot): installed files and EGM Office work files, added by the installer"
GITIGNORE_END = "# <<< EGM (egm-copilot)"
GITIGNORE_LINES = (
    "/.egm-office/",
    "/.github/egm-copilot/",
    "/.github/agents/egm*.agent.md",
    "/.github/skills/egm-*/",
)


def update_gitignore(project, add=True):
    """Adds (or, add=False, removes) the EGM block of the project's .gitignore; the rest stays as it is.

    Only in a git working tree. Returns the .gitignore path when it changed, else None."""
    project = Path(project).expanduser().resolve()
    if not any((folder / ".git").exists() for folder in (project, *project.parents)):
        return None
    path = project / ".gitignore"
    before = path.read_bytes().decode("utf-8") if path.exists() else ""
    newline = "\r\n" if "\r\n" in before else "\n"
    lines = before.splitlines()
    if GITIGNORE_START in lines:
        start = lines.index(GITIGNORE_START)
        end = lines.index(GITIGNORE_END, start) if GITIGNORE_END in lines[start:] else start
        lines = lines[:start] + lines[end + 1:]
        while start > 0 and start <= len(lines) and lines[start - 1] == "" and (start == len(lines) or lines[start] == ""):
            del lines[start - 1]
            start -= 1
    if add:
        if lines and lines[-1] != "":
            lines.append("")
        lines += [GITIGNORE_START, *GITIGNORE_LINES, GITIGNORE_END]
    after = newline.join(lines) + newline if lines else ""
    if after == before:
        return None
    if after:
        path.write_text(after, encoding="utf-8", newline="")
    else:
        path.unlink(missing_ok=True)
    return path


BUNDLED_DIR = Path(__file__).resolve().parents[1] / "egm-upstream"


def bundled_source(revision, directory=None):
    """EGM shipped inside a release archive, when it is exactly the requested revision."""
    directory = directory or BUNDLED_DIR
    marker = directory / ".egm-revision"
    if marker.is_file() and marker.read_text(encoding="utf-8").strip() == revision:
        return directory
    return None


def fetch_source(destination, revision):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("--revision must be a full lowercase 40-character commit SHA.")
    for command in (
        ["git", "init", "--quiet", str(destination)],
        ["git", "-C", str(destination), "fetch", "--quiet", "--depth=1", UPSTREAM, revision],
        ["git", "-C", str(destination), "checkout", "--quiet", "--detach", "FETCH_HEAD"],
    ):
        subprocess.run(command, check=True)
    actual = subprocess.check_output(
        ["git", "-C", str(destination), "rev-parse", "HEAD"], text=True,
    ).strip()
    if actual != revision:
        raise ValueError("Downloaded EGM revision does not match the requested commit.")


CHAT_MODEL = "the model chosen in the chat"


def interactive(args, ask=input, out=print):
    """
    Asks the scope, the project, EGM Office and the models (install without parameters, in a
    terminal), then fills `args`. The current installation's choices are the defaults. Returns
    False when the person does not confirm.
    """
    def choose(question, default):
        answer = ask(f"{question} [{'Y/n' if default else 'y/N'}] ").strip().lower()
        return default if not answer else answer in ("y", "yes", "o", "oui")

    out("EGM for GitHub Copilot: interactive installation (Enter keeps the value in brackets).")
    out("Where to install EGM?")
    out("  1. In one project (its .github folder)")
    out("  2. For your user (all projects, ~/.copilot)")
    while True:
        answer = ask("Choice [1]: ").strip() or "1"
        if answer in ("1", "2"):
            args.scope = "project" if answer == "1" else "user"
            break
        out("Type 1 or 2.")
    if args.scope == "project":
        while True:
            answer = ask(f"Project folder [{args.project}]: ").strip().strip('"')
            folder = Path(answer).expanduser() if answer else args.project
            if folder.is_dir():
                args.project = folder.resolve()
                break
            out(f"No such folder: {folder}")
    current = load_manifest(locations(args)[0])
    args.with_office = choose("Also install EGM Office (animated office panel in VS Code)?", bool(current.get("office")))
    if args.with_office:
        engines = list(office.ENGINES)
        installed = current.get("office_engine") or "copilot"
        out("EGM Office engine (the CLI that runs the Elephant and the Goldfish):")
        for number, engine in enumerate(engines, 1):
            out(f"  {number}. {office.ENGINES[engine]}")
        default = str(engines.index(installed) + 1)
        while True:
            answer = ask(f"Choice [{default}]: ").strip() or default
            if answer.isdigit() and 1 <= int(answer) <= len(engines):
                args.office_engine = engines[int(answer) - 1]
                break
            out(f"Type a number from 1 to {len(engines)}.")
    for role, attribute in (("Elephant (egm agent)", "elephant_model"), ("Goldfish reviewers", "goldfish_model")):
        installed = current.get(attribute, "")
        out(f"{role} model:")
        out("  1. No model set: the one chosen in the chat's model picker")
        out(f"  2. A specific model{f' (now: {installed})' if installed else ''}")
        while True:
            answer = ask(f"Choice [{'2' if installed else '1'}]: ").strip() or ("2" if installed else "1")
            if answer in ("1", "2"):
                break
            out("Type 1 or 2.")
        if answer == "1":
            setattr(args, attribute, "")
            continue
        while True:
            name = ask(f"Model name, as in the chat's model picker (e.g. GPT-5 mini (copilot))"
                       f"{f' [{installed}]' if installed else ''}: ").strip() or installed
            try:
                value = model_of(name, "--" + attribute.replace("_", "-"))
            except ValueError as error:
                out(error)
                continue
            if not value:
                out("No name given: the model chosen in the chat.")
            setattr(args, attribute, value)
            break
    where = args.project if args.scope == "project" else "your user (~/.copilot)"
    engine = getattr(args, "office_engine", None)
    office_text = f", with EGM Office ({office.ENGINES[engine or 'copilot']})" if args.with_office else ""
    out("")
    out(f"Install EGM for {where}{office_text}.")
    out(f"  Elephant model: {args.elephant_model or CHAT_MODEL}")
    out(f"  Goldfish model: {args.goldfish_model or CHAT_MODEL}")
    return choose("Install now?", True)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Install EGM for GitHub Copilot in VS Code.",
        epilog="Without any parameter (install.ps1 or install.sh alone, in a terminal), the installation is "
               "interactive: it asks for the scope, the project folder, EGM Office and its engine, and the "
               "models, then shows a summary before installing. With at least one parameter, nothing is asked "
               "(except prerequisite fixes). Examples: --scope user --with-office; "
               "--scope project --project PATH --office-engine claude; uninstall --scope user --with-office.",
    )
    parser.add_argument("--version", action="version", version=__version__,
                        help="Show the installer's version and exit.")
    parser.add_argument("command", choices=("install", "uninstall", "status", "doctor"),
                        help="install: install or update EGM (the default of install.ps1 and install.sh); "
                             "uninstall: remove what was installed; status: show what is installed (its manifest); "
                             "doctor: check the prerequisites.")
    parser.add_argument("--scope", choices=("project", "user"), default="project",
                        help="project (default): only the folder given by --project, in its .github folder; "
                             "user: all your projects, in ~/.copilot.")
    parser.add_argument("--project", type=Path, default=Path.cwd(), metavar="PATH",
                        help="Project folder for --scope project. Default: the current directory (not the script's).")
    parser.add_argument("--vscode-prompts-dir", type=Path, help="Override the user agent directory (legacy VS Code profiles).")
    parser.add_argument("--source", type=Path, help="Use a trusted local complete EGM checkout (offline).")
    parser.add_argument("--revision", default=REVISION, help="Full upstream commit SHA for network installs.")
    parser.add_argument("--with-office", action="store_true",
                        help="Also install, check or remove the EGM Office VS Code extension (animated panel).")
    parser.add_argument("--goldfish-model", metavar="MODEL",
                        help="VS Code model of the Goldfish reviewer subagents, as in the chat's model picker "
                             "(e.g. 'GPT-5 mini (copilot)'). Default: the chat's model. Kept on reinstall; '' removes it.")
    parser.add_argument("--elephant-model", metavar="MODEL",
                        help="VS Code model of the egm agent (the Elephant), as in the chat's model picker. "
                             "Default: the model chosen in the chat. Kept on reinstall; '' removes it.")
    parser.add_argument("--office-engine", choices=tuple(office.ENGINES),
                        help="Engine of EGM Office (implies --with-office): copilot (GitHub Copilot CLI, default), "
                             "claude (Claude Code) or codex (Codex CLI). Written to the VS Code setting egmOffice.engine, in the project's "
                             ".vscode/settings.json or in your user settings.")
    fixes = parser.add_mutually_exclusive_group()
    fixes.add_argument("--yes", action="store_true", help="Apply the proposed prerequisite fixes without asking.")
    fixes.add_argument("--no-fix", action="store_true", help="Only report missing prerequisites; never offer fixes.")
    raw = list(sys.argv[1:] if argv is None else argv)
    args = parser.parse_args(raw)
    if args.office_engine and args.command == "install":
        args.with_office = True
    # `install` alone in a terminal (install.ps1 or install.sh without parameters): ask.
    if raw == ["install"] and sys.stdin is not None and sys.stdin.isatty():
        try:
            if not interactive(args):
                print("Nothing was installed.")
                return 1
        except (EOFError, KeyboardInterrupt):
            print()
            print("Nothing was installed.")
            return 1
    root, skills_dir, agents_dir = locations(args)
    assume = True if args.yes else False if args.no_fix else None
    try:
        if args.command == "doctor":
            print("Checking prerequisites (VS Code command line, GitHub Copilot CLI)...")
            checks = prereqs.resolve(prereqs.check_all(), assume)
            missing = [c.name for c in checks if not c.ok]
            print("All prerequisites are available." if not missing else f"Still missing: {', '.join(missing)}.")
            # Optional, reported only: the other engines of EGM Office (setting egmOffice.engine).
            for check in prereqs.ENGINE_CHECKS.values():
                engine = check()
                print(f"[{'ok' if engine.ok else 'optional'}] {engine.detail}")
                if engine.help:
                    print(f"      {engine.help}")
            return 1 if missing else 0
        if args.command == "install":
            # Only the agent CLI of the EGM Office engine is checked (chosen now, or kept from the
            # installation); without EGM Office, none: the Copilot Chat workflows need no CLI.
            engine = (args.office_engine or load_manifest(root).get("office_engine") or "copilot") if args.with_office else None
            name = office.ENGINES.get(engine, "")
            print(f"Checking prerequisites (VS Code command line{f', {name}' if engine else ''})...")
            checks = {c.name: c for c in prereqs.resolve(prereqs.check_all(engine=engine), assume)}
            if args.with_office and not prereqs.find_code()[0]:
                raise ValueError("EGM Office needs the VS Code command line (`code`); nothing was installed. "
                                 "Fix it (see above), then rerun the installation.")
            if engine and not checks[engine].ok:
                print(f"Warning: EGM Office actions and #egmGoldfish need {name} "
                      f"(engine {engine}); install it before launching one.")
        if args.command == "status":
            manifest = load_manifest(root)
            if not manifest:
                raise ValueError(f"No EGM Copilot installation found at {root}")
            check_managed(root, manifest, {}, require_present=True)
            print(json.dumps(manifest, indent=2, ensure_ascii=False))
            if args.with_office:
                status = office.office_status()
                print(json.dumps(status, indent=2, ensure_ascii=False))
                if status["installed"] != status["available"]:
                    raise ValueError("EGM Office is missing or outdated; rerun the installation with --with-office.")
        elif args.command == "uninstall":
            uninstall(root)
            print(f"EGM Copilot removed: {root}")
            if args.scope == "project" and (ignore := update_gitignore(args.project, add=False)):
                print(f"EGM entries removed from {ignore}.")
            if args.with_office:
                print(f"EGM Office removed: {office.uninstall_office()}")
        else:
            bundled = bundled_source(args.revision)
            if args.source:
                install(args.source.expanduser().resolve(), root, skills_dir, agents_dir, "local-unverified", args.with_office, args.goldfish_model, args.elephant_model,
                        args.office_engine)
            elif bundled:
                # Release archive: EGM at the pinned revision ships with it (archive checked by SHA-256).
                print(f"Using EGM {args.revision} bundled with this release (no download).")
                install(bundled, root, skills_dir, agents_dir, args.revision, args.with_office, args.goldfish_model, args.elephant_model,
                        args.office_engine)
            else:
                if not shutil.which("git"):
                    raise ValueError("Git is required for downloading EGM. Install Git or use --source.")
                with tempfile.TemporaryDirectory(prefix="egm-copilot-") as temporary:
                    source = Path(temporary) / "upstream"
                    fetch_source(source, args.revision)
                    install(source, root, skills_dir, agents_dir, args.revision, args.with_office, args.goldfish_model, args.elephant_model,
                        args.office_engine)
            print(f"EGM Copilot installed: {root}\nReload VS Code, select the egm agent, then use /egm-brainstorm.")
            if args.scope == "project" and (ignore := update_gitignore(args.project)):
                print(f"EGM files kept out of git: {ignore}.")
            installed = load_manifest(root)
            for role, key in (("Elephant (egm agent)", "elephant_model"), ("Goldfish reviewers", "goldfish_model")):
                print(f"{role} model: {installed.get(key) or 'the model chosen in the chat'}.")
            if args.with_office:
                identifier = office.install_office(engine=args.office_engine or installed.get("office_engine") or "copilot")
                print(f"EGM Office installed: {identifier}\n"
                      "Reload VS Code, then run 'EGM Office: Lancer une action EGM' from the Command Palette.")
                if args.office_engine:
                    settings = (args.project.expanduser().resolve() / ".vscode" / "settings.json" if args.scope == "project"
                                else office.user_settings_path(args.vscode_prompts_dir))
                    office.set_setting(settings, office.ENGINE_SETTING, args.office_engine)
                    print(f"EGM Office engine: {office.ENGINES[args.office_engine]} ({office.ENGINE_SETTING} in {settings}).")
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"egm-copilot: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())