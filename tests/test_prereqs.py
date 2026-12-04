import io
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from egm_copilot import prereqs
from egm_copilot.__main__ import main


def which_from(available):
    return lambda name: available.get(name)


def version_run(command, **kwargs):
    return subprocess.CompletedProcess(command, 0, stdout="GitHub Copilot CLI 1.0.119.\n")


class PrerequisiteTests(unittest.TestCase):
    def test_tools_on_path_are_ok(self):
        checks = prereqs.check_all(which_from({"code": "/bin/code", "copilot": "/bin/copilot"}), version_run)
        self.assertTrue(all(c.ok for c in checks))
        self.assertIn("1.0.119", checks[1].detail)

    def test_code_installed_but_not_on_path_is_found_and_fix_offered(self):
        with tempfile.TemporaryDirectory() as temporary:
            code = Path(temporary) / "Microsoft VS Code" / "bin" / "code.cmd"
            code.parent.mkdir(parents=True)
            code.write_text("", encoding="utf-8")
            with patch("egm_copilot.prereqs.code_candidates", return_value=[code]), \
                    patch("egm_copilot.prereqs._windows", return_value=True):
                path, on_path = prereqs.find_code(which_from({}))
                check = prereqs.check_code(which_from({}))
        self.assertEqual((path, on_path), (str(code), False))
        self.assertFalse(check.ok)
        self.assertEqual(check.fixes[0].path_entry, str(code.parent))

    def test_missing_tools_offer_installers(self):
        with patch("egm_copilot.prereqs.code_candidates", return_value=[]), \
                patch("egm_copilot.prereqs.copilot_candidates", return_value=[]), \
                patch("egm_copilot.prereqs._windows", return_value=True):
            code, copilot = prereqs.check_all(which_from({"winget": "w", "npm": "n"}), version_run)
        self.assertEqual(code.fixes[0].command, ["winget", "install", "-e", "--id", "Microsoft.VisualStudioCode"])
        self.assertEqual([f.command[0] for f in copilot.fixes], ["winget", "npm"])
        self.assertIn("GitHub.Copilot", copilot.fixes[0].command)

    def test_claude_is_found_on_path_or_in_the_vscode_extension(self):
        version = lambda command, **kwargs: subprocess.CompletedProcess(command, 0, stdout="2.1.334 (Claude Code)\n")  # noqa: E731
        check = prereqs.check_claude(which_from({"claude": "/bin/claude"}), version)
        self.assertTrue(check.ok)
        self.assertIn("2.1.334", check.detail)
        with tempfile.TemporaryDirectory() as temporary:
            bundled = Path(temporary) / "anthropic.claude-code-2.1.334" / "resources" / "native-binary" / "claude"
            bundled.parent.mkdir(parents=True)
            bundled.write_text("", encoding="utf-8")
            with patch("egm_copilot.prereqs.claude_candidates", return_value=[bundled]):
                self.assertEqual(prereqs.find_claude(which_from({})), (str(bundled), False))
            with patch("egm_copilot.prereqs.claude_candidates", return_value=[]):
                missing = prereqs.check_claude(which_from({}), version)
        self.assertFalse(missing.ok)
        self.assertIn("optional", missing.detail)

    def test_doctor_does_not_require_claude_or_codex(self):
        engines = {"claude": lambda: prereqs.Check("claude", False, "no claude"),
                   "codex": lambda: prereqs.Check("codex", False, "no codex")}
        with patch("egm_copilot.prereqs.check_all", return_value=[prereqs.Check("code", True, "ok")]), \
                patch("egm_copilot.prereqs.resolve", side_effect=lambda checks, assume: checks), \
                patch.dict("egm_copilot.prereqs.ENGINE_CHECKS", engines), \
                patch("sys.stdout", io.StringIO()) as out:
            self.assertEqual(main(["doctor"]), 0)
        self.assertIn("[optional] no claude", out.getvalue())
        self.assertIn("[optional] no codex", out.getvalue())

    def test_codex_is_found_in_a_global_npm_install(self):
        with tempfile.TemporaryDirectory() as temporary:
            binary = (Path(temporary) / "npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64"
                      / "vendor/x86_64-pc-windows-msvc/bin/codex.exe")
            binary.parent.mkdir(parents=True)
            binary.write_text("", encoding="utf-8")
            with patch("egm_copilot.prereqs._windows", return_value=True), patch.dict(os.environ, {"APPDATA": temporary}):
                self.assertEqual(prereqs.find_codex(lambda name: None), (str(binary), False))
                self.assertEqual(prereqs.find_codex(lambda name: "/bin/codex"), ("/bin/codex", True))
        with patch("egm_copilot.prereqs.codex_candidates", return_value=[]):
            missing = prereqs.check_codex(lambda name: None)
        self.assertFalse(missing.ok)
        self.assertIn("npm install -g @openai/codex", missing.help)

    def test_only_the_chosen_engine_cli_is_checked(self):
        which = which_from({"code": "/bin/code", "copilot": "/bin/copilot", "claude": "/bin/claude", "codex": "/bin/codex"})
        version = lambda *args, **kwargs: subprocess.CompletedProcess(args, 0, "1.0\n", "")  # noqa: E731
        names = lambda engine: [c.name for c in prereqs.check_all(which, version, engine=engine)]  # noqa: E731
        self.assertEqual(names("copilot"), ["code", "copilot"])
        self.assertEqual(names("claude"), ["code", "claude"])
        self.assertEqual(names("codex"), ["code", "codex"])
        self.assertEqual(names(None), ["code"], "without EGM Office no agent CLI is needed")

    def test_install_without_office_does_not_check_copilot_cli(self):
        with tempfile.TemporaryDirectory() as temporary, \
                patch("egm_copilot.prereqs.check_all", return_value=[prereqs.Check("code", True, "ok")]) as check_all, \
                patch("egm_copilot.__main__.install"), patch("sys.stdout", io.StringIO()):
            main(["install", "--project", temporary, "--source", temporary, "--no-fix"])
        check_all.assert_called_once_with(engine=None)

    def test_fixes_run_only_with_consent(self):
        check = prereqs.Check("copilot", False, "missing", [prereqs.Fix("Install", ["npm", "install", "-g", "@github/copilot"])])
        ran = []
        run = lambda command, check=False, **kwargs: ran.append(command)  # noqa: E731
        lines = []
        with patch("egm_copilot.prereqs.check_code"), patch("egm_copilot.prereqs.check_copilot"):
            prereqs.resolve([check], assume=False, run=run, out=lines.append)
            self.assertEqual(ran, [])
            self.assertTrue(any("To fix it yourself: npm install -g @github/copilot" in line for line in lines))
            prereqs.resolve([check], assume=True, run=run, out=lines.append)
        self.assertEqual(ran, [["npm", "install", "-g", "@github/copilot"]])

    def test_no_terminal_means_no_fix(self):
        with patch("sys.stdin", io.StringIO("y\n")):
            self.assertFalse(prereqs.ask("Fix?", None))

    def test_doctor_exit_code_reflects_missing_tools(self):
        missing = [prereqs.Check("code", False, "no code"), prereqs.Check("copilot", True, "ok")]
        with patch("egm_copilot.prereqs.check_all", return_value=missing), \
                patch("egm_copilot.prereqs.resolve", side_effect=lambda checks, assume: checks), \
                patch("sys.stdout", io.StringIO()):
            self.assertEqual(main(["doctor", "--no-fix"]), 1)
        with patch("egm_copilot.prereqs.check_all", return_value=[prereqs.Check("code", True, "ok")]), \
                patch("egm_copilot.prereqs.resolve", side_effect=lambda checks, assume: checks), \
                patch("sys.stdout", io.StringIO()):
            self.assertEqual(main(["doctor"]), 0)

    def test_office_install_stops_before_any_change_without_code(self):
        with tempfile.TemporaryDirectory() as temporary, \
                patch("egm_copilot.prereqs.resolve", return_value=[prereqs.Check("code", False, "x"), prereqs.Check("copilot", True, "y")]), \
                patch("egm_copilot.prereqs.find_code", return_value=(None, False)), \
                patch("sys.stdout", io.StringIO()), patch("sys.stderr", io.StringIO()) as err:
            self.assertEqual(main(["install", "--project", temporary, "--with-office", "--source", temporary]), 1)
            self.assertIn("nothing was installed", err.getvalue())
            self.assertFalse((Path(temporary) / ".github").exists())


if __name__ == "__main__":
    unittest.main()
