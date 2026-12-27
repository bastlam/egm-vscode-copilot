"""Compare the pinned EGM revision with Google's upstream and report what affects this adapter.

python -m egm_copilot.upstream [--target latest|head|<sha>] [--output report.md] [--json]
Exit codes: 0 up to date, 10 update available (report printed), 1 error.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from egm_copilot.__main__ import REVISION, REVIEWERS, RUNTIME_DIRS, RUNTIME_FILES, SKILLS, UPSTREAM

UPDATE_AVAILABLE = 10
# Upstream files the adapter text or EGM Office behaviour depends on: review them by hand on change.
WATCHED = {
    "docs/copilot.md": "adaptateur Copilot amont (lien du GUIDE, guide VSCODE.md)",
    "docs/harnesses.md": "capacités attendues des harnais (délégation, sous-agents)",
    "resources/execution_instructions.md": "règles de délégation Goldfish et d'isolation",
    "agents/synthesizer.md": "liste des lentilles du brainstorm, format des rapports (EGM Office)",
    "skills/egm-review/SKILL.md": "étapes 5 à 9, validations (EGM Office)",
    "skills/egm-brainstorm/SKILL.md": "questions et validations du brainstorm (EGM Office)",
}
OFFICE_ACTIONS = Path(__file__).resolve().parents[1] / "office" / "extension.cjs"


def git(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


def version_key(tag):
    return tuple(int(part) for part in re.findall(r"\d+", tag))


def resolve_target(target):
    """Returns (label, sha) for `latest` (highest vX.Y.Z tag), `head` or a full SHA."""
    if re.fullmatch(r"[0-9a-f]{40}", target):
        return target[:12], target
    if target == "head":
        return "main (HEAD)", git("ls-remote", UPSTREAM, "HEAD").split()[0]
    if target != "latest":
        raise ValueError("--target must be latest, head or a full 40-character commit SHA.")
    tags = {}
    for line in git("ls-remote", "--tags", UPSTREAM).splitlines():
        sha, ref = line.split()
        name = ref.removeprefix("refs/tags/")
        if re.fullmatch(r"v\d+\.\d+\.\d+(\^\{\})?", name):
            # A peeled entry (^{}) is the commit of an annotated tag and wins over the tag object.
            base = name.removesuffix("^{}")
            if name.endswith("^{}") or base not in tags:
                tags[base] = sha
    if not tags:
        raise ValueError("No vX.Y.Z tag found upstream.")
    latest = max(tags, key=version_key)
    return latest, tags[latest]


def fetch(repo, shas):
    git("init", "--quiet", str(repo))
    for sha in shas:
        git("fetch", "--quiet", "--depth=1", UPSTREAM, sha, cwd=repo)


def runtime_path(path):
    return path in RUNTIME_FILES or path.split("/", 1)[0] in RUNTIME_DIRS


def names(files, pattern):
    return {match.group(1) for match in map(re.compile(pattern).fullmatch, files) if match}


def office_workflows(path=OFFICE_ACTIONS):
    if not path.is_file():
        return None
    return set(re.findall(r"workflow: '(egm-[\w-]+)'", path.read_text(encoding="utf-8")))


def analyze(old_files, new_files, changes, old_version=None, new_version=None, office=None):
    """Pure comparison of two upstream trees (file lists and `git diff --name-status` pairs)."""
    skill_pattern = r"skills/([^/]+)/SKILL\.md"
    persona_pattern = r"agents/([^/]+\.md)"
    upstream_skills = names(new_files, skill_pattern)
    upstream_personas = names(new_files, persona_pattern)
    expected_personas = set(REVIEWERS.values()) | {"synthesizer.md"}
    runtime = [(status, path) for status, path in changes if runtime_path(path)]
    areas = {}
    for _, path in runtime:
        area = path.split("/", 1)[0] if "/" in path else path
        areas[area] = areas.get(area, 0) + 1
    report = {
        "version": {"old": old_version, "new": new_version},
        "skills": {
            "new_upstream": sorted(upstream_skills - set(SKILLS)),
            "missing_upstream": sorted(set(SKILLS) - upstream_skills),
            "added": sorted(names(new_files, skill_pattern) - names(old_files, skill_pattern)),
        },
        "personas": {
            "new_upstream": sorted(upstream_personas - expected_personas - {"bootstrap_orchestrator.md"}),
            "missing_upstream": sorted(expected_personas - upstream_personas),
        },
        "standards": sorted(path for _, path in runtime if path.startswith("resources/document_standards/")),
        "watched": sorted(path for _, path in changes if path in WATCHED),
        "runtime_areas": dict(sorted(areas.items())),
        "runtime_changes": len(runtime),
        "other_changes": len(changes) - len(runtime),
    }
    if office is not None:
        report["office"] = {
            "missing_actions": sorted(upstream_skills - office - {"egm-bootstrap"}),
            "unknown_actions": sorted(office - upstream_skills),
        }
    report["blocking"] = bool(report["skills"]["missing_upstream"] or report["personas"]["missing_upstream"])
    return report


def plugin_version(repo, sha):
    try:
        return json.loads(git("show", f"{sha}:plugin.json", cwd=repo)).get("version")
    except (subprocess.CalledProcessError, ValueError):
        return None


def compare(old_sha, new_sha):
    with tempfile.TemporaryDirectory(prefix="egm-upstream-") as temporary:
        repo = Path(temporary)
        fetch(repo, sorted({old_sha, new_sha}))
        old_files = set(git("ls-tree", "-r", "--name-only", old_sha, cwd=repo).split("\n")) - {""}
        new_files = set(git("ls-tree", "-r", "--name-only", new_sha, cwd=repo).split("\n")) - {""}
        changes = []
        for line in git("diff", "--name-status", "--no-renames", old_sha, new_sha, cwd=repo).splitlines():
            status, path = line.split("\t", 1)
            changes.append((status, path))
        return analyze(old_files, new_files, changes, plugin_version(repo, old_sha), plugin_version(repo, new_sha),
                       office_workflows())


def render(report, label, old_sha, new_sha):
    lines = [f"# EGM amont : {label}", "",
             f"- Révision épinglée : `{old_sha}` (plugin {report['version']['old'] or '?'})",
             f"- Cible : `{new_sha}` (plugin {report['version']['new'] or '?'})",
             f"- Fichiers du runtime modifiés : {report['runtime_changes']} "
             f"({', '.join(f'{k} {v}' for k, v in report['runtime_areas'].items()) or 'aucun'}) ; "
             f"hors runtime : {report['other_changes']}", ""]

    def section(title, items, empty="aucun"):
        lines.append(f"## {title}")
        lines.extend([f"- `{item}`" for item in items] or [f"- {empty}"])
        lines.append("")

    if report["blocking"]:
        lines += ["**Bloquant** : un skill ou un persona attendu par l'installateur a disparu ; "
                  "l'installation échouera tant que `SKILLS`/`REVIEWERS` ne sont pas adaptés.", ""]
    section("Skills nouveaux en amont (à ajouter à SKILLS ?)", report["skills"]["new_upstream"])
    section("Skills attendus absents en amont (bloquant)", report["skills"]["missing_upstream"])
    section("Personas nouveaux en amont (à ajouter à REVIEWERS ?)", report["personas"]["new_upstream"])
    section("Personas attendus absents en amont (bloquant)", report["personas"]["missing_upstream"])
    section("Normes de documents modifiées", report["standards"])
    lines.append("## Fichiers surveillés modifiés (relecture manuelle)")
    lines.extend([f"- `{path}` : {WATCHED[path]}" for path in report["watched"]] or ["- aucun"])
    lines.append("")
    if "office" in report:
        section("EGM Office : workflows amont absents des actions", report["office"]["missing_actions"])
        section("EGM Office : actions sans workflow amont", report["office"]["unknown_actions"])
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Compare the pinned EGM revision with upstream.")
    parser.add_argument("--target", default="latest", help="latest (default), head or a full commit SHA.")
    parser.add_argument("--output", type=Path, help="Also write the Markdown report to this file.")
    parser.add_argument("--json", action="store_true", help="Print the result as JSON, even when already up to date.")
    args = parser.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        label, sha = resolve_target(args.target)
        target = {"target": label, "sha": sha}
        if sha == REVISION:
            if args.json:
                print(json.dumps({**target, "update_available": False}, indent=2, ensure_ascii=False))
            else:
                print(f"EGM est à jour : {label} = révision épinglée {REVISION}.")
            return 0
        report = compare(REVISION, sha)
        text = json.dumps({**target, **report}, indent=2, ensure_ascii=False) if args.json \
            else render(report, label, REVISION, sha)
        if args.output:
            args.output.write_text(render(report, label, REVISION, sha) + "\n", encoding="utf-8")
        print(text)
        return UPDATE_AVAILABLE
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        print(f"egm-upstream: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
