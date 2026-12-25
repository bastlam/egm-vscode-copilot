import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

from egm_copilot import __version__
from egm_copilot.__main__ import REVIEWERS, REVISION, RUNTIME_DIRS, RUNTIME_FILES, SKILLS, bundled_source

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_release", ROOT / "release" / "build_release.py")
build_release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_release)


def fake_upstream(base):
    source = base / "upstream"
    for directory in RUNTIME_DIRS:
        (source / directory).mkdir(parents=True)
        (source / directory / "README.md").write_text(directory, encoding="utf-8")  # zip keeps files only
    for name in RUNTIME_FILES:
        (source / name).write_text(name, encoding="utf-8")
    for name in SKILLS:
        (source / "skills" / name).mkdir()
        (source / "skills" / name / "SKILL.md").write_text(f"---\nname: {name}\n---\nCanonical {name}", encoding="utf-8")
    for name in (*REVIEWERS.values(), "synthesizer.md"):
        (source / "agents" / name).write_text("Canonical persona", encoding="utf-8")
    (source / "resources/document_standards").mkdir()
    (source / "resources/document_standards/standard.md").write_text("Canonical standard", encoding="utf-8")
    return source


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="egm release ")
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        self.out = self.base / "dist"
        self.assets = build_release.build(self.out, fake_upstream(self.base), repo="owner/repo")
        self.archive = self.out / f"egm-vscode-copilot-{__version__}.zip"

    def test_assets_and_checksums(self):
        names = sorted(a.name for a in self.assets)
        self.assertIn(self.archive.name, names)
        self.assertIn("install-egm.ps1", names)
        self.assertIn("install-egm.sh", names)
        self.assertTrue(any(n.startswith("egm-office-") and n.endswith(".vsix") for n in names))
        sums = (self.out / "SHA256SUMS").read_text(encoding="utf-8")
        for asset in self.assets:
            self.assertIn(f"{hashlib.sha256(asset.read_bytes()).hexdigest()}  {asset.name}", sums)

    def test_bootstrap_scripts_pin_this_archive_and_its_digest(self):
        digest = hashlib.sha256(self.archive.read_bytes()).hexdigest()
        for name in ("install-egm.ps1", "install-egm.sh"):
            text = (self.out / name).read_text(encoding="utf-8")
            self.assertNotIn("__EGM_", text)
            self.assertIn(digest, text)
            self.assertIn(self.archive.name, text)
            self.assertIn("https://github.com/owner/repo/releases/download/v", text)
        self.assertFalse([c for c in (self.out / "install-egm.ps1").read_text(encoding="utf-8") if ord(c) > 127],
                         "Windows PowerShell 5.1 reads BOM-less scripts as ANSI")
        # macOS: Python from python.org has no certificates until "Install Certificates.command";
        # curl uses the system's, so it downloads first, and a failed Python download says what to do.
        sh = (self.out / "install-egm.sh").read_text(encoding="utf-8")
        self.assertLess(sh.index("curl -fsSL"), sh.index("urllib.request"))
        self.assertIn("Install Certificates.command", sh)

    def test_archive_ships_the_installer_and_egm_but_not_dev_files(self):
        prefix = f"egm-vscode-copilot-{__version__}/"
        with zipfile.ZipFile(self.archive) as archive:
            names = archive.namelist()
            release = json.loads(archive.read(prefix + "RELEASE.json"))
            marker = archive.read(prefix + "egm-upstream/.egm-revision").decode().strip()
        for required in ("install.ps1", "install.sh", "egm_copilot/__main__.py", "egm_copilot/prereqs.py",
                         "office/extension.cjs", "office/engine/engine.ts", "office/media/locales/_meta.json", "office/media/locales/ui/fr.json", "egm-upstream/skills/egm-review/SKILL.md"):
            self.assertIn(prefix + required, names)
        self.assertFalse([n for n in names if "/tests/" in n or n.endswith(".test.ts") or "/office/dev/" in n
                          or "__pycache__" in n or n.endswith("fake-copilot.mjs") or n.startswith(prefix + ".github/")])
        self.assertEqual(release, {"version": __version__, "egm_revision": REVISION})
        self.assertEqual(marker, REVISION)

    def test_extracted_archive_installs_without_git(self):
        extracted = self.base / "extracted"
        with zipfile.ZipFile(self.archive) as archive:
            archive.extractall(extracted)
        package = extracted / f"egm-vscode-copilot-{__version__}"
        self.assertEqual(bundled_source(REVISION, package / "egm-upstream"), package / "egm-upstream")
        self.assertIsNone(bundled_source("0" * 40, package / "egm-upstream"))
        project = self.base / "project"
        env = {**os.environ, "PYTHONPATH": str(package), "PATH": os.pathsep.join(
            p for p in os.environ.get("PATH", "").split(os.pathsep) if not (Path(p) / ("git.exe" if os.name == "nt" else "git")).exists())}
        result = subprocess.run([sys.executable, "-m", "egm_copilot", "install", "--project", str(project), "--no-fix"],
                                cwd=self.base, env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("bundled with this release", result.stdout)
        manifest = json.loads((project / ".github/egm-copilot/manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["revision"], REVISION)

    def test_vsix_installs_egm_offline_with_its_bundled_installer(self):
        vsix = next(a for a in self.assets if a.name.endswith(".vsix"))
        extracted = self.base / "vsix"
        with zipfile.ZipFile(vsix) as archive:
            names = archive.namelist()
            types = archive.read("[Content_Types].xml").decode("utf-8")
            archive.extractall(extracted)
        for required in ("installer/egm_copilot/__main__.py", "installer/egm_copilot/prereqs.py",
                         "installer/egm-upstream/.egm-revision", "installer/egm-upstream/skills/egm-review/SKILL.md"):
            self.assertIn(f"extension/{required}", names)
        self.assertFalse([n for n in names if "__pycache__" in n])
        self.assertIn('PartName="/extension/installer/egm-upstream/LICENSE"', types)
        installer = extracted / "extension" / "installer"
        # The command of the extension's install terminal (RUN_MODULE in office/project.cjs), no git.
        project = self.base / "offline project"
        run_module = "import runpy, sys; sys.path.insert(0, sys.argv.pop(1)); runpy.run_module('egm_copilot', run_name='__main__')"
        env = {**os.environ, "PATH": os.pathsep.join(
            p for p in os.environ.get("PATH", "").split(os.pathsep) if not (Path(p) / ("git.exe" if os.name == "nt" else "git")).exists())}
        env.pop("PYTHONPATH", None)
        result = subprocess.run([sys.executable, "-I", "-c", run_module, str(installer), "install", "--project", str(project), "--no-fix"],
                                cwd=self.base, env=env, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("bundled with this release", result.stdout)
        manifest = json.loads((project / ".github/egm-copilot/manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["revision"], REVISION)
        self.assertEqual(manifest["version"], __version__)

    @unittest.skipUnless(os.name == "nt" and shutil.which("powershell"), "Requires Windows PowerShell")
    def test_powershell_bootstrap_installs_and_refuses_a_tampered_archive(self):
        project = self.base / "ps project"
        env = {**os.environ, "EGM_ARCHIVE_URL": str(self.archive), "EGM_PYTHON": sys.executable}
        bootstrap = str(self.out / "install-egm.ps1")
        command = ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", bootstrap]
        ok = subprocess.run([*command, "--project", str(project), "--no-fix"], env=env, capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
        self.assertTrue((project / ".github/agents/egm.agent.md").is_file())
        status = subprocess.run([*command, "status", "--project", str(project)], env=env, capture_output=True, text=True)
        self.assertEqual(status.returncode, 0, status.stdout + status.stderr)
        self.assertIn(REVISION, status.stdout)
        tampered = self.base / "tampered.zip"
        tampered.write_bytes(self.archive.read_bytes() + b"x")
        other = self.base / "other project"
        bad = subprocess.run([*command, "--project", str(other)], env={**env, "EGM_ARCHIVE_URL": str(tampered)},
                             capture_output=True, text=True)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("verification failed", bad.stdout + bad.stderr)
        self.assertFalse(other.exists())


if __name__ == "__main__":
    unittest.main()


class BashBootstrapTests(ReleaseTests):
    """The Linux/macOS script, run with bash (Git Bash on Windows)."""

    test_assets_and_checksums = None
    test_bootstrap_scripts_pin_this_archive_and_its_digest = None
    test_archive_ships_the_installer_and_egm_but_not_dev_files = None
    test_extracted_archive_installs_without_git = None
    test_vsix_installs_egm_offline_with_its_bundled_installer = None
    test_powershell_bootstrap_installs_and_refuses_a_tampered_archive = None

    @unittest.skipUnless(shutil.which("bash"), "Requires bash")
    def test_bash_bootstrap_installs_and_refuses_a_tampered_archive(self):
        project = self.base / "sh project"
        env = {**os.environ, "EGM_ARCHIVE_URL": self.archive.as_posix(), "EGM_PYTHON": Path(sys.executable).as_posix()}
        command = [shutil.which("bash"), (self.out / "install-egm.sh").as_posix()]
        ok = subprocess.run([*command, "--project", project.as_posix(), "--no-fix"], env=env, cwd=self.base,
                            capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
        self.assertIn("bundled with this release", ok.stdout)
        self.assertTrue((project / ".github/agents/egm.agent.md").is_file())
        tampered = self.base / "tampered.zip"
        tampered.write_bytes(self.archive.read_bytes() + b"x")
        other = self.base / "other project"
        bad = subprocess.run([*command, "--project", other.as_posix()],
                             env={**env, "EGM_ARCHIVE_URL": tampered.as_posix()}, cwd=self.base, capture_output=True, text=True)
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("verification failed", bad.stderr)
        self.assertFalse(other.exists())
