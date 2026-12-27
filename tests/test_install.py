from contextlib import redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from argparse import Namespace

from egm_copilot import prereqs
from egm_copilot.__main__ import (
    LANGUAGE_POLICY, REVIEWERS, RUNTIME_DIRS, RUNTIME_FILES, SKILLS, apply_files, install, interactive, main, uninstall, update_gitignore,
)


class InstallationTests(unittest.TestCase):

    def test_help_explains_every_parameter_and_the_interactive_mode(self):
        output = io.StringIO()
        with redirect_stdout(output), self.assertRaises(SystemExit) as stop:
            main(["install", "--help"])
        self.assertEqual(stop.exception.code, 0)
        text = output.getvalue()
        for option in ("--scope", "--project", "--with-office", "--office-engine", "--goldfish-model",
                       "--elephant-model", "--source", "--revision", "--vscode-prompts-dir", "--yes", "--no-fix"):
            self.assertIn(option, text)
        for word in ("uninstall:", "doctor:", "user: all your projects", "interactive"):
            self.assertIn(word, text)

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="egm test spaces ")
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        self.source = self.base / "source"
        for directory in RUNTIME_DIRS:
            (self.source / directory).mkdir(parents=True)
        for name in RUNTIME_FILES:
            (self.source / name).write_text(name, encoding="utf-8")
        for name in SKILLS:
            skill = self.source / "skills" / name
            skill.mkdir()
            (skill / "SKILL.md").write_text(f"---\nname: {name}\n---\nCanonical {name}", encoding="utf-8")
        for name in (*REVIEWERS.values(), "synthesizer.md"):
            (self.source / "agents" / name).write_text("Canonical persona", encoding="utf-8")
        standards = self.source / "resources/document_standards"
        standards.mkdir()
        (standards / "standard.md").write_text("Canonical standard", encoding="utf-8")
        self.root = self.base / "project/.github/egm-copilot"
        self.skills = self.root.parent / "skills"
        self.agents = self.root.parent / "agents"

    def install(self):
        install(self.source, self.root, self.skills, self.agents, "test-revision")

    def test_complete_install_and_idempotence(self):
        self.install()
        first = (self.root / "manifest.json").read_bytes()
        self.install()
        self.assertEqual(first, (self.root / "manifest.json").read_bytes())
        self.assertEqual(len(list(self.skills.glob("*/SKILL.md"))), len(SKILLS))
        self.assertEqual(len(list(self.agents.glob("*.agent.md"))), 9)
        for name in SKILLS:
            self.assertEqual(
                (self.source / "skills" / name / "SKILL.md").read_bytes(),
                (self.root / "runtime/skills" / name / "SKILL.md").read_bytes(),
            )
        for name in REVIEWERS:
            profile = (self.agents / f"{name}.agent.md").read_text(encoding="utf-8")
            self.assertIn("tools: [read, search]", profile)
            self.assertIn("user-invocable: false", profile)
            self.assertNotIn("include-custom-instructions:", profile)

    def test_goldfish_model_is_set_kept_on_reinstall_and_removed_on_request(self):
        def models():
            return {(self.agents / f"{name}.agent.md").read_text(encoding="utf-8").split("---")[1].count("model:")
                    for name in REVIEWERS}
        self.install()
        self.assertEqual(models(), {0}, "by default the reviewers run on the chat's model")
        install(self.source, self.root, self.skills, self.agents, "test-revision", goldfish_model="GPT-5 mini (copilot)")
        style = (self.agents / "egm-style.agent.md").read_text(encoding="utf-8")
        self.assertIn("user-invocable: false\nmodel: 'GPT-5 mini (copilot)'\n---", style)
        self.assertNotIn("model:", (self.agents / "egm.agent.md").read_text(encoding="utf-8"), "the Elephant keeps the chat's model")
        manifest = json.loads((self.root / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["goldfish_model"], "GPT-5 mini (copilot)")
        self.install()
        self.assertEqual(models(), {1}, "a reinstall without the option keeps the choice")
        install(self.source, self.root, self.skills, self.agents, "test-revision", goldfish_model="Bob's model")
        self.assertIn("model: 'Bob''s model'\n", (self.agents / "egm-style.agent.md").read_text(encoding="utf-8"))
        install(self.source, self.root, self.skills, self.agents, "test-revision", goldfish_model="")
        self.assertEqual(models(), {0}, "'' goes back to the chat's model")
        with self.assertRaisesRegex(ValueError, "one line"):
            install(self.source, self.root, self.skills, self.agents, "test-revision", goldfish_model="a\nmodel: b")

    def test_unmanaged_conflict_changes_nothing(self):
        self.agents.mkdir(parents=True)
        conflict = self.agents / "egm.agent.md"
        conflict.write_text("User agent", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "unmanaged"):
            self.install()
        self.assertEqual(conflict.read_text(encoding="utf-8"), "User agent")
        self.assertFalse(self.root.exists())

    def test_language_override_reaches_draft_and_reviewers_without_changing_upstream(self):
        draft = self.source / "skills/egm-draft/SKILL.md"
        canonical = b"Plain-English Standard: You MUST write all drafts in English.\n"
        draft.write_bytes(canonical)
        self.install()
        self.assertEqual((self.root / "runtime/skills/egm-draft/SKILL.md").read_bytes(), canonical)
        entries = [self.root / "runtime/VSCODE.md"]
        entries.extend(self.skills / name / "SKILL.md" for name in SKILLS)
        entries.extend(self.agents.glob("*.agent.md"))
        self.assertEqual(len(entries), len(SKILLS) + len(REVIEWERS) + 2)
        for entry in entries:
            content = entry.read_text(encoding="utf-8")
            self.assertIn(LANGUAGE_POLICY, content, entry)
            self.assertNotIn("Canonical workflow language requirements remain unchanged", content)
        self.assertIn("overrides English-only requirements", LANGUAGE_POLICY)
        self.assertIn("French is fully supported", LANGUAGE_POLICY)
        self.assertIn("Pass the chosen output language explicitly", LANGUAGE_POLICY)

    def test_modified_files_block_update_and_uninstall(self):
        self.install()
        modified = self.root / "runtime/README.md"
        modified.write_text("User changes", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Modified"):
            self.install()
        with self.assertRaisesRegex(ValueError, "Modified"):
            uninstall(self.root)
        self.assertTrue((self.root / "manifest.json").exists())

    def test_uninstall_preserves_other_files(self):
        self.install()
        user_file = self.agents / "other.agent.md"
        user_file.write_text("User agent", encoding="utf-8")
        uninstall(self.root)
        self.assertTrue(user_file.exists())
        self.assertFalse(self.root.exists())
        self.assertFalse(self.skills.exists())

    def test_project_install_keeps_egm_files_out_of_git_and_uninstall_restores_the_gitignore(self):
        project = self.base / "project"
        (project / ".git").mkdir(parents=True)
        ignore = project / ".gitignore"
        ignore.write_bytes(b"node_modules/\r\n.github/copilot-instructions.md.bak\r\n")
        options = ["--project", str(project), "--source", str(self.source)]
        for attempt in range(2):
            with self.subTest(attempt=attempt), redirect_stdout(io.StringIO()):
                self.assertEqual(main(["install", *options]), 0)
            text = ignore.read_bytes().decode("utf-8")
            self.assertTrue(text.startswith("node_modules/\r\n.github/copilot-instructions.md.bak\r\n\r\n# >>> EGM"))
            self.assertEqual(text.count("# >>> EGM"), 1, "a reinstall does not repeat the block")
            for line in ("/.egm-office/", "/.github/egm-copilot/", "/.github/agents/egm*.agent.md", "/.github/skills/egm-*/"):
                self.assertIn(line + "\r\n", text)
            self.assertNotIn("\n/.github/copilot-instructions.md", text, "the project's own instructions stay in git")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(main(["uninstall", *options[:2]]), 0)
        self.assertEqual(ignore.read_bytes(), b"node_modules/\r\n.github/copilot-instructions.md.bak\r\n")

    def test_apply_files_puts_every_file_back_after_any_failure_even_ctrl_c(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            kept, new, gone = root / "kept.md", root / "new.md", root / "gone.md"
            kept.write_bytes(b"old")
            gone.write_bytes(b"removed later")
            real = __import__("egm_copilot.office", fromlist=["write_atomic"]).write_atomic
            written = []

            def interrupted(path, data):
                if written:
                    raise KeyboardInterrupt
                written.append(path)
                return real(path, data)

            with patch("egm_copilot.office.write_atomic", interrupted), self.assertRaises(KeyboardInterrupt):
                apply_files({kept: b"new", new: b"new"}, {gone})
            self.assertEqual(kept.read_bytes(), b"old")
            self.assertFalse(new.exists())
            self.assertEqual(gone.read_bytes(), b"removed later")
            self.assertEqual(sorted(p.name for p in root.iterdir()), ["gone.md", "kept.md"])

    def test_a_gitignore_in_another_encoding_is_kept_byte_for_byte(self):
        project = self.base / "latin"
        (project / ".git").mkdir(parents=True)
        ignore = project / ".gitignore"
        ignore.write_bytes(b"donn\xe9es/\n")
        self.assertIsNotNone(update_gitignore(project))
        self.assertTrue(ignore.read_bytes().startswith(b"donn\xe9es/\n\n# >>> EGM"))
        update_gitignore(project, add=False)
        self.assertEqual(ignore.read_bytes(), b"donn\xe9es/\n")

    def test_gitignore_block_is_only_written_in_a_git_tree_and_removed_with_its_file(self):
        project = (self.base / "plain").resolve()  # Windows CI: RUNNER~1 short names resolve to the long path
        project.mkdir()
        self.assertIsNone(update_gitignore(project), "not a git working tree: nothing written")
        self.assertFalse((project / ".gitignore").exists())
        (project / ".git").mkdir()
        self.assertEqual(update_gitignore(project), project / ".gitignore")
        self.assertIsNone(update_gitignore(project), "already there")
        (project / ".gitignore").write_text((project / ".gitignore").read_text(encoding="utf-8") + "dist/\n", encoding="utf-8")
        update_gitignore(project, add=False)
        self.assertEqual((project / ".gitignore").read_text(encoding="utf-8"), "dist/\n")
        update_gitignore(project)
        (project / ".gitignore").write_text((project / ".gitignore").read_text(encoding="utf-8").replace("dist/\n", ""), encoding="utf-8")
        update_gitignore(project, add=False)
        self.assertFalse((project / ".gitignore").exists(), "a .gitignore holding only the block goes with it")

    def test_gitignore_block_leaves_out_the_work_folder_of_a_project_that_shares_it(self):
        project = (self.base / "shared").resolve()
        (project / ".git").mkdir(parents=True)
        update_gitignore(project)
        own = project / ".egm-office" / ".gitignore"
        own.parent.mkdir()
        own.write_text("*\n", encoding="utf-8")
        self.assertIsNone(update_gitignore(project), "not shared: nothing changes")
        own.write_text("# egm-office: shared\n/runs/*/approvals/\n", encoding="utf-8")
        self.assertEqual(update_gitignore(project), project / ".gitignore")
        lines = (project / ".gitignore").read_text(encoding="utf-8").splitlines()
        self.assertNotIn("/.egm-office/", lines)
        self.assertIn("/.github/egm-copilot/", lines)
        self.assertIsNone(update_gitignore(project), "an update keeps the choice")

    def test_incomplete_source_is_rejected(self):
        (self.source / "agents/design_critic.md").unlink()
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            self.install()
        self.assertFalse(self.root.exists())

    def test_utf8_accents_survive_install_status_update_and_uninstall(self):
        project = self.base / "projet été équipe"
        root = project / ".github/egm-copilot"
        filename = "spécification-équipe.md"
        content = "# Spécification\nÉléphant, français, cœur, Noël, déjà approuvé.\n"
        (self.source / "docs" / filename).write_bytes(content.encode("utf-8"))
        options = ["--project", str(project)]
        for attempt in range(2):
            with self.subTest(attempt=attempt), redirect_stdout(io.StringIO()):
                self.assertEqual(main(["install", *options, "--source", str(self.source)]), 0)
            self.assertEqual((root / "runtime/docs" / filename).read_bytes(), content.encode("utf-8"))
        manifest = (root / "manifest.json").read_text(encoding="utf-8")
        self.assertIn(filename, manifest)
        self.assertNotIn("\\u00e9", manifest)
        output = io.StringIO()
        with redirect_stdout(output):
            self.assertEqual(main(["status", *options]), 0)
        self.assertIn(filename, output.getvalue())
        self.assertIn("runtime/docs/" + filename, json.loads(output.getvalue())["files"])
        with redirect_stdout(io.StringIO()):
            self.assertEqual(main(["uninstall", *options]), 0)
        self.assertFalse(root.exists())
        self.assertIn("Write generated text artifacts as UTF-8", LANGUAGE_POLICY)
        self.assertIn("do not transliterate French to ASCII", LANGUAGE_POLICY)

    def test_relative_links_survive_project_relocation(self):
        self.install()
        moved = self.base / "relocated project"
        self.root.parent.parent.rename(moved)
        import re
        for file in (moved / ".github").rglob("*.md"):
            if "runtime" in file.parts:
                continue
            content = file.read_text(encoding="utf-8")
            for target in re.findall(r"\]\(<([^>]+)>\)", content):
                self.assertTrue((file.parent / target).is_file(), (file, target))
            # VS Code 1.148 resolved file-relative links against the workspace's parent:
            # every link must also name its target relative to the workspace root.
            hints = re.findall(r"\(`([^`]+)`, relative to the workspace root\)", content)
            self.assertEqual(len(hints), len(re.findall(r"\]\(<", content)), file)
            for target in hints:
                self.assertTrue(target.startswith(".github/egm-copilot/runtime/"), target)
                self.assertTrue((moved / target).is_file(), (file, target))
        guide_hint = "(`.github/egm-copilot/runtime/VSCODE.md`, relative to the workspace root)"
        self.assertIn(guide_hint, (moved / ".github/agents/egm.agent.md").read_text(encoding="utf-8"))
        self.assertIn(guide_hint, (moved / ".github/skills/egm-review/SKILL.md").read_text(encoding="utf-8"))
        relocated_root = moved / ".github/egm-copilot"
        install(self.source, relocated_root, moved / ".github/skills", moved / ".github/agents", "test")
        uninstall(relocated_root)
        self.assertTrue(moved.exists())
        self.assertFalse(relocated_root.exists())

    def test_user_scope_does_not_change_vscode_settings(self):
        home = self.base / "fake home"
        prompts = home / "Code profile/prompts"
        prompts.mkdir(parents=True)
        settings = prompts.parent / "settings.json"
        settings.write_text('{"existing": true}', encoding="utf-8")
        options = ["--scope", "user", "--vscode-prompts-dir", str(prompts)]
        with patch("pathlib.Path.home", return_value=home), redirect_stdout(io.StringIO()):
            self.assertEqual(main(["install", *options, "--source", str(self.source)]), 0)
            self.assertTrue((home / ".copilot/skills/egm-review/SKILL.md").is_file())
            self.assertTrue((prompts / "egm.agent.md").is_file())
            self.assertEqual(main(["status", *options]), 0)
            self.assertEqual(main(["uninstall", *options]), 0)
        self.assertEqual(settings.read_text(encoding="utf-8"), '{"existing": true}')

    def test_user_scope_defaults_to_native_copilot_directory(self):
        home = self.base / "native home"
        with patch("pathlib.Path.home", return_value=home), redirect_stdout(io.StringIO()):
            self.assertEqual(main(["install", "--scope", "user", "--source", str(self.source)]), 0)
            agent = (home / ".copilot/agents/egm.agent.md").read_text(encoding="utf-8")
            guide = (home / ".copilot/egm-copilot/runtime/VSCODE.md").resolve()
            self.assertIn(f"(`{guide.as_posix()}`)", agent)
            self.assertNotIn("workspace root", agent)
            self.assertEqual(main(["uninstall", "--scope", "user"]), 0)

    def test_office_install_leaves_the_classic_agent_files_unchanged(self):
        """EGM Office has no Copilot Chat tools: the egm agent delegates natively, with or without it."""
        self.install()
        guide = self.root / "runtime/VSCODE.md"
        agent = self.agents / "egm.agent.md"
        classic = (guide.read_text(encoding="utf-8"), agent.read_text(encoding="utf-8"))
        install(self.source, self.root, self.skills, self.agents, "test-revision", office=True)
        self.assertEqual((guide.read_text(encoding="utf-8"), agent.read_text(encoding="utf-8")), classic)
        self.assertNotIn("egmGoldfish", classic[0] + classic[1])
        self.assertIn("tools: [read, search, edit, agent]\n", classic[1])
        self.assertFalse((self.skills / "egm-office").exists())
        manifest = json.loads((self.root / "manifest.json").read_text(encoding="utf-8"))
        self.assertTrue(manifest["office"])

    def test_status_detects_missing_files_and_install_repairs_them(self):
        self.install()
        missing = self.agents / "egm.agent.md"
        missing.unlink()
        with redirect_stderr(io.StringIO()):
            self.assertEqual(main(["status", "--project", str(self.root.parent.parent)]), 1)
        self.install()
        self.assertTrue(missing.is_file())

    def test_elephant_model_goes_to_the_egm_agent_only(self):
        install(self.source, self.root, self.skills, self.agents, "test-revision", elephant_model="Claude Sonnet 4.5 (copilot)")
        self.assertIn("model: 'Claude Sonnet 4.5 (copilot)'\n---", (self.agents / "egm.agent.md").read_text(encoding="utf-8"))
        self.assertNotIn("model:", (self.agents / "egm-style.agent.md").read_text(encoding="utf-8"))
        self.install()
        self.assertIn("model:", (self.agents / "egm.agent.md").read_text(encoding="utf-8"), "kept on reinstall")

    def interactive_run(self, answers, **values):
        args = Namespace(scope="project", project=self.base, with_office=False, goldfish_model=None, elephant_model=None,
                         vscode_prompts_dir=None, **values)
        replies = iter(answers)
        shown = []
        confirmed = interactive(args, ask=lambda question: (shown.append(question), next(replies))[1], out=shown.append)
        return args, confirmed, shown

    def test_interactive_install_asks_scope_project_office_and_models(self):
        project = self.base / "projet interactif"
        project.mkdir()
        # Scope (3 is refused), project (a missing folder is refused), EGM Office and its engine
        # (9 is refused, 2 = Claude Code), then for each model: 1 = the chat's model (default), 2 = a model name.
        args, confirmed, shown = self.interactive_run(
            ["3", "1", str(self.base / "absent"), str(project), "o", "9", "2", "", "2", "GPT-5 mini (copilot)", ""])
        self.assertTrue(confirmed)
        self.assertEqual((args.scope, args.project, args.with_office), ("project", project.resolve(), True))
        self.assertEqual(args.office_engine, "claude")
        self.assertIn("  2. Claude Code", shown)
        self.assertTrue(any("with EGM Office (Claude Code)" in str(line) for line in shown))
        self.assertEqual((args.elephant_model, args.goldfish_model), ("", "GPT-5 mini (copilot)"))
        self.assertIn("Type 1 or 2.", shown)
        self.assertTrue(any(str(line).startswith("No such folder") for line in shown))
        self.assertIn("  1. No model set: the one chosen in the chat's model picker", shown)
        # User scope: no project question; a declined confirmation installs nothing.
        with patch("pathlib.Path.home", return_value=self.base / "home"):
            args, confirmed, _ = self.interactive_run(["2", "", "", "", "n"])
        self.assertEqual((args.scope, args.elephant_model, args.goldfish_model), ("user", "", ""))
        self.assertFalse(confirmed)

    def test_interactive_defaults_are_the_current_installation(self):
        install(self.source, self.root, self.skills, self.agents, "test-revision", goldfish_model="GPT-5 mini (copilot)",
                elephant_model="Claude Sonnet 4.5 (copilot)")
        project = self.root.parent.parent
        # Elephant: Enter keeps "a specific model" and its name; Goldfish: 1, back to the chat's model.
        args, _, shown = self.interactive_run(["1", str(project), "", "", "", "1", ""])
        self.assertTrue(any("(now: Claude Sonnet 4.5 (copilot))" in str(line) for line in shown))
        self.assertEqual((args.elephant_model, args.goldfish_model), ("Claude Sonnet 4.5 (copilot)", ""))

    def test_interactive_engine_defaults_to_the_installed_one(self):
        install(self.source, self.root, self.skills, self.agents, "test-revision", office=True, office_engine="claude")
        project = self.root.parent.parent
        args, _, shown = self.interactive_run(["1", str(project), "", "", "", "", ""])
        self.assertEqual((args.with_office, args.office_engine), (True, "claude"))
        self.assertIn("Choice [2]: ", shown)

    @patch("egm_copilot.prereqs.find_code", return_value=("/bin/code", True))
    def test_office_engine_is_written_to_the_project_settings_and_kept_in_the_manifest(self, _code):
        project = self.base / "projet moteur"
        settings = project / ".vscode/settings.json"
        settings.parent.mkdir(parents=True)
        claude = prereqs.Check("claude", False, "Claude Code (`claude`) not found.", help="Install it.")
        settings.write_text('{\n  // mes réglages\n  "editor.tabSize": 2\n}\n', encoding="utf-8")
        with patch("egm_copilot.office.install_office", return_value="egm-vscode-copilot.egm-office") as office_install, \
                patch.dict("egm_copilot.prereqs.ENGINE_CHECKS", {"claude": lambda *args, **kwargs: claude}), \
                redirect_stdout(io.StringIO()) as out:
            self.assertEqual(main(["install", "--project", str(project), "--source", str(self.source),
                                   "--office-engine", "claude", "--no-fix"]), 0)
        office_install.assert_called_once_with(engine="claude")
        self.assertIn("EGM Office actions need Claude Code", out.getvalue())
        self.assertNotIn("GitHub Copilot CLI", out.getvalue(), "only the chosen engine is checked")
        self.assertIn("[missing] Claude Code (`claude`) not found.", out.getvalue())
        text = settings.read_text(encoding="utf-8")
        self.assertIn("// mes réglages", text)
        self.assertIn('"egmOffice.engine": "claude"', text)
        manifest = json.loads((project / ".github/egm-copilot/manifest.json").read_text(encoding="utf-8"))
        self.assertEqual((manifest["office"], manifest["office_engine"]), (True, "claude"))
        # A reinstall without the option keeps the engine and leaves the settings alone.
        settings.write_text("{}", encoding="utf-8")
        with patch("egm_copilot.office.install_office", return_value="x") as office_install, redirect_stdout(io.StringIO()):
            self.assertEqual(main(["install", "--project", str(project), "--source", str(self.source), "--with-office",
                                   "--no-fix"]), 0)
        office_install.assert_called_once_with(engine="claude")
        self.assertEqual(settings.read_text(encoding="utf-8"), "{}")

    def test_uninstall_with_office_can_retry_after_vscode_failure(self):
        self.install()
        args = ["uninstall", "--project", str(self.root.parent.parent)]
        with patch("egm_copilot.office.uninstall_office", side_effect=[OSError("VS Code unavailable"), "office"]) as remove, \
                redirect_stdout(io.StringIO()) as out, redirect_stderr(io.StringIO()) as err:
            self.assertEqual(main([*args, "--with-office"]), 1)
            self.assertIn("VS Code unavailable", err.getvalue())
            self.assertFalse((self.root / "manifest.json").exists())
            self.assertEqual(main(args), 1)
            remove.assert_called_once_with()
            self.assertEqual(main([*args, "--with-office"]), 0)
            self.assertIn("EGM Office removed: office", out.getvalue())
            self.assertEqual(remove.call_count, 2)

    def test_install_alone_in_a_terminal_is_interactive(self):
        with patch("sys.stdin") as stdin, patch("egm_copilot.__main__.interactive", return_value=False) as asked:
            stdin.isatty.return_value = True
            with redirect_stdout(io.StringIO()) as out:
                self.assertEqual(main(["install"]), 1)
            asked.assert_called_once()
            self.assertIn("Nothing was installed.", out.getvalue())
            stdin.isatty.return_value = False
            with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
                main(["install", "--project", str(self.base / "cli"), "--source", str(self.source), "--no-fix"])
            asked.assert_called_once()

    def test_project_cli(self):
        self.assertEqual(main([
            "install", "--project", str(self.base / "cli project"),
            "--source", str(self.source),
        ]), 0)
        manifest = self.base / "cli project/.github/egm-copilot/manifest.json"
        self.assertEqual(json.loads(manifest.read_text(encoding="utf-8"))["revision"], "local-unverified")

    @unittest.skipIf(os.name == "nt" or not shutil.which("bash"), "Requires Linux Bash")
    def test_linux_installer_from_another_directory(self):
        self.run_installer(["bash", str(Path(__file__).resolve().parents[1] / "install.sh")])

    @unittest.skipUnless(shutil.which("pwsh") or shutil.which("powershell"), "Requires PowerShell")
    def test_windows_installer_from_another_directory(self):
        shell = shutil.which("pwsh") or shutil.which("powershell")
        self.run_installer([
            shell, "-NoProfile", "-NonInteractive", "-File",
            str(Path(__file__).resolve().parents[1] / "install.ps1"),
        ])

    @unittest.skipUnless(os.name == "nt", "Requires Windows PowerShell")
    def test_windows_portable_python_fallback(self):
        wrapper = self.base / "bootstrap.ps1"
        wrapper.write_text(r"""
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 autoloads Get-FileHash from this module and would bypass the mock below.
Import-Module Microsoft.PowerShell.Utility
function Get-Command {
    param($Name, $ErrorAction)
    if ($env:EGM_TEST_SCENARIO -eq 'empty-launcher' -and $Name -eq 'py') {
        [PSCustomObject]@{ Source = 'Invoke-EmptyLauncher' }
    }
}
function Invoke-EmptyLauncher { $global:LASTEXITCODE = 103 }
function Invoke-WebRequest {
    param($Uri, $OutFile, [switch]$UseBasicParsing)
    Set-Content -LiteralPath $env:EGM_TEST_DOWNLOAD -Value $Uri
    if ($env:EGM_TEST_SCENARIO -eq 'download-error') { throw 'Test download failed' }
    Set-Content -LiteralPath $OutFile -Value 'Mock archive'
}
function Get-FileHash {
    param($LiteralPath, $Algorithm)
    $hash = '90905e64a840557d8c1bc4f5b74db3d7ee85e3ffb217611cac1c7813acea4159'
    if ($env:EGM_TEST_SCENARIO -eq 'hash-error') { $hash = 'invalid' }
    [PSCustomObject]@{ Hash = $hash }
}
function Expand-Archive {
    param($LiteralPath, $DestinationPath)
    Set-Content -LiteralPath $env:EGM_TEST_EXTRACTED -Value 'extracted'
    Set-Item -Path "Function:\global:$DestinationPath\python.exe" -Value {
        if ($env:EGM_TEST_SCENARIO -eq 'installer-error') {
            $global:LASTEXITCODE = 23
            return
        }
        & $env:EGM_TEST_PYTHON -I @args
        $global:LASTEXITCODE = $LASTEXITCODE
    }
}
$previousProtocol = [Net.ServicePointManager]::SecurityProtocol
try {
    & $env:EGM_TEST_INSTALLER @args
    $code = $LASTEXITCODE
} finally {
    [IO.File]::WriteAllText($env:EGM_TEST_RESTORED, $env:PYTHONPATH)
    if ([Net.ServicePointManager]::SecurityProtocol -ne $previousProtocol) {
        throw 'TLS settings were not restored'
    }
}
exit $code
""", encoding="ascii")
        shells = {shutil.which("powershell"), shutil.which("pwsh")} - {None}
        scenarios = ("missing", "empty-launcher", "download-error", "hash-error",
                     "installer-error", "explicit-invalid")
        for shell in sorted(shells):
            for scenario in scenarios:
                with self.subTest(shell=shell, scenario=scenario):
                    case = self.base / Path(shell).stem / scenario
                    case.mkdir(parents=True)
                    temporary = case / "temp"
                    temporary.mkdir()
                    project = case / "project with spaces"
                    download = case / "download.txt"
                    extracted = case / "extracted.txt"
                    restored = case / "restored.txt"
                    result = subprocess.run(
                        [shell, "-NoProfile", "-NonInteractive", "-File", str(wrapper),
                         "--project", str(project), "--source", str(self.source)],
                        cwd=self.base, capture_output=True, text=True,
                        env={
                            **os.environ,
                            "EGM_PYTHON": "missing-egm-python" if scenario == "explicit-invalid" else "",
                            "EGM_TEST_SCENARIO": scenario,
                            "EGM_TEST_PYTHON": sys.executable,
                            "EGM_TEST_INSTALLER": str(Path(__file__).resolve().parents[1] / "install.ps1"),
                            "EGM_TEST_DOWNLOAD": str(download),
                            "EGM_TEST_EXTRACTED": str(extracted),
                            "EGM_TEST_RESTORED": str(restored),
                            "PROCESSOR_ARCHITECTURE": "AMD64",
                            "PROCESSOR_ARCHITEW6432": "AMD64",
                            "PYTHONPATH": "original python path",
                            "TEMP": str(temporary),
                            "TMP": str(temporary),
                        },
                    )
                    self.assertEqual(list(temporary.iterdir()), [])
                    self.assertEqual(restored.read_text(), "original python path")
                    self.assertIn("[EGM] Searching for Python 3.10+...", result.stdout)
                    if scenario == "explicit-invalid":
                        self.assertNotEqual(result.returncode, 0)
                        self.assertIn("EGM_PYTHON", result.stderr)
                        self.assertFalse(download.exists())
                        self.assertNotIn("[EGM] Installation completed.", result.stdout)
                        continue
                    self.assertIn("Downloading portable Python", result.stdout)
                    self.assertIn("[EGM] Removing temporary portable Python files...", result.stdout)
                    self.assertEqual("Verifying portable Python archive" in result.stdout,
                                     scenario != "download-error")
                    self.assertEqual("Extracting portable Python" in result.stdout,
                                     scenario not in ("download-error", "hash-error"))
                    self.assertTrue(download.exists(), result.stdout + result.stderr)
                    self.assertIn("https://www.python.org/", download.read_text())
                    self.assertEqual(extracted.exists(),
                                     scenario not in ("download-error", "hash-error"))
                    if scenario in ("missing", "empty-launcher"):
                        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                        self.assertTrue((project / ".github/agents/egm.agent.md").is_file())
                        self.assertIn("[EGM] Installing EGM...", result.stdout)
                        self.assertIn("[EGM] Installation completed.", result.stdout)
                    else:
                        self.assertNotEqual(result.returncode, 0)
                        self.assertNotIn("[EGM] Installation completed.", result.stdout)
                        self.assertFalse((project / ".github").exists())
                        if scenario == "installer-error":
                            self.assertEqual(result.returncode, 23)
                            self.assertIn("[EGM] Installation failed (exit code 23).", result.stdout)
                        else:
                            self.assertIn("download failed" if scenario == "download-error"
                                          else "SHA-256", result.stderr)

    def run_installer(self, command):
        project = self.base / "projet été avec espaces"
        result = subprocess.run(
            [*command, "--project", str(project), "--source", str(self.source)],
            cwd=self.base, capture_output=True, text=True,
            env={**os.environ, "EGM_PYTHON": sys.executable},
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((project / ".github/agents/egm.agent.md").is_file())


if __name__ == "__main__":
    unittest.main()