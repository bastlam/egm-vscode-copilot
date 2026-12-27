import json
import re
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from egm_copilot import office


class OfficePackagingTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="egm office ")
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)

    def test_vsix_contains_the_extension_and_excludes_dev_and_test_files(self):
        vsix = self.base / "egm-office.vsix"
        identifier = office.build_vsix(vsix)
        package = json.loads((office.OFFICE_DIR / "package.json").read_text(encoding="utf-8"))
        self.assertEqual(identifier, f"{package['publisher']}.{package['name']}")
        with zipfile.ZipFile(vsix) as archive:
            names = set(archive.namelist())
            manifest = archive.read("extension.vsixmanifest").decode("utf-8")
            types = archive.read("[Content_Types].xml").decode("utf-8")
        for required in ("extension/package.json", "extension/extension.cjs", "extension/engine/engine.ts",
                         "extension/engine/protocol.ts", "extension/engine/copilot.ts", "extension/media/office.html",
                         "extension/media/scene.js", "extension/media/vector.js", "extension/media/vector-sprites.js", "extension/media/themes/vector/modern.js", "extension/media/themes/vector/dim.js", "extension/media/sprites.js", "extension/media/themes/kit.js", "extension/media/themes/modern.js", "extension/media/themes/dim.js", "extension/media/i18n.js", "extension/media/panel.js"):
            self.assertIn(required, names)
        self.assertFalse([n for n in names if n.startswith("extension/dev/") or n.endswith(".test.ts")])
        self.assertFalse([n for n in names if n.startswith("extension/engine/fake-")], "no fake CLI of the tests")
        # The approval server of the Claude Code Elephant ships (the fakes of the tests do not).
        self.assertIn("extension/engine/approval-mcp.mjs", names)
        # The ACP client of the Copilot CLI Elephant ships too.
        self.assertIn("extension/engine/acp.ts", names)
        # The only README is the extension's page (English, then French), not the maintainers' one.
        self.assertEqual([n for n in names if n.endswith("README.md")], ["extension/README.md"])
        self.assertNotIn(f"extension/{office.PAGE}", names)
        self.assertIn('Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md"', manifest)
        with zipfile.ZipFile(vsix) as archive:
            page = archive.read("extension/README.md").decode("utf-8")
        self.assertIn("## Getting started", page)
        self.assertIn("## En français", page)
        # VS Code resolves no relative link there.
        self.assertFalse(re.findall(r"\]\((?!https://)", page))
        self.assertIn(f'Version="{package["version"]}"', manifest)
        self.assertIn('Path="extension/package.json"', manifest)
        self.assertIn(f"<Icon>extension/{package['icon']}</Icon>", manifest)
        self.assertIn('Type="Microsoft.VisualStudio.Services.Icons.Default"', manifest)
        self.assertIn(f"extension/{package['icon']}", names)
        self.assertFalse([n for n in names if n.endswith(".py")])
        with zipfile.ZipFile(vsix) as archive:
            icon = archive.read(f"extension/{package['icon']}")
        self.assertEqual(icon[:8], bytes.fromhex("89504e470d0a1a0a"))
        self.assertEqual(int.from_bytes(icon[16:20], "big"), 128)
        for suffix in (".ts", ".cjs", ".svg", ".png", ".txt", ".vsixmanifest"):
            self.assertIn(f'Extension="{suffix}"', types)
        # The repository's Apache-2.0 license goes with the extension.
        self.assertIn("<License>extension/LICENSE.txt</License>", manifest)
        self.assertIn('Type="Microsoft.VisualStudio.Services.Content.License"', manifest)
        with zipfile.ZipFile(vsix) as archive:
            self.assertIn(b"Apache License", archive.read("extension/LICENSE.txt"))
        self.assertEqual(package["license"], "Apache-2.0")

    def test_engine_and_media_references_resolve_inside_the_package(self):
        files = office.office_files()
        html = files["media/office.html"].decode("utf-8")
        for placeholder in ("{{style}}", "{{locales}}", "{{i18n}}", "{{sprites}}", "{{themes}}", "{{scene}}", "{{vectorSprites}}", "{{vectorThemes}}", "{{vector}}", "{{panel}}", "{{markdown}}", "{{recognise}}", "{{demo}}", "{{csp}}", "{{nonce}}"):
            self.assertIn(placeholder, html)
        extension = files["extension.cjs"].decode("utf-8")
        for name in ("office.css", "i18n.js", "sprites.js", "scene.js", "vector-sprites.js", "vector.js", "panel.js", "markdown.js", "recognise.js", "demo.js", "office.html", "icon.svg"):
            self.assertIn(f"media/{name}", files)
            self.assertIn(name, extension)
        self.assertIn("'engine', 'engine.ts'", extension)
        # The interface texts: every language of _meta.json, without the translators' guide.
        languages = json.loads(files["media/locales/_meta.json"])
        self.assertEqual({f"media/locales/{kind}/{entry['id']}.json" for kind in ("ui", "documents") for entry in languages[kind]}
                         | {f"media/locales/demo/{lang}.json" for lang in languages["demo"]} | {"media/locales/_meta.json"},
                         {name for name in files if name.startswith("media/locales/")})
        # The room themes: media/themes/, the shared kit first, read by the extension.
        self.assertIn("media/themes/kit.js", files)
        self.assertIn("'media', 'themes'", extension)
        # Their vector versions, in media/themes/vector/.
        self.assertIn("media/themes/vector/modern.js", files)
        self.assertIn("'media', 'themes', 'vector'", extension)

    def test_install_uses_the_code_cli_with_a_built_vsix(self):
        calls = []

        def run(command, check, env):
            self.assertIn("--no-deprecation", env["NODE_OPTIONS"])
            vsix = Path(command[2])
            self.assertTrue(zipfile.is_zipfile(vsix))
            calls.append(command)

        with patch("egm_copilot.office.shutil.which", side_effect=lambda name: f"/bin/{name}"):
            identifier = office.install_office(run=run)
        self.assertEqual(calls[0][0], "/bin/code")
        self.assertEqual(calls[0][1], "--install-extension")
        self.assertEqual(calls[0][3], "--force")
        self.assertTrue(identifier.endswith(".egm-office"))

    def test_set_setting_changes_one_entry_and_keeps_comments(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "Code/User/settings.json"
            office.set_setting(path, "egmOffice.engine", "claude")
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"egmOffice.engine": "claude"})
            for before, after in (
                ("{}", '{\n  "egmOffice.engine": "claude"\n}'),
                ('{\n  // "egmOffice.engine": "x"\n  "a": 1\n}\n',
                 '{\n  "egmOffice.engine": "claude",\n  // "egmOffice.engine": "x"\n  "a": 1\n}\n'),
                ('{"egmOffice.engine": "copilot", "b": "//"}', '{"egmOffice.engine": "claude", "b": "//"}'),
                ('// c\n{ /* { */ "z": [1, 2] }', '// c\n{\n  "egmOffice.engine": "claude", /* { */ "z": [1, 2] }'),
            ):
                path.write_text(before, encoding="utf-8")
                office.set_setting(path, "egmOffice.engine", "claude")
                self.assertEqual(path.read_text(encoding="utf-8"), after)
            path.write_text("[1]", encoding="utf-8")
            with self.assertRaises(ValueError):
                office.set_setting(path, "egmOffice.engine", "claude")

    def test_set_setting_only_edits_root_even_with_nested_or_escaped_keys(self):
        path = self.base / "settings.json"
        nested = '"[python]": {"egmOffice.engine": "nested", "other": ["}", "{"]}'
        for before, after in (
            ('{' + nested + ', "egmOffice\\u002eengine" /* keep */ : "copilot",}',
             '{' + nested + ', "egmOffice\\u002eengine" /* keep */ : "claude",}'),
            ('{' + nested + '}', '{\n  "egmOffice.engine": "claude",' + nested + '}'),
            ('{/* keep */}', '{\n  "egmOffice.engine": "claude"/* keep */}'),
        ):
            with self.subTest(before=before):
                path.write_text(before, encoding="utf-8")
                office.set_setting(path, "egmOffice.engine", "claude")
                self.assertEqual(path.read_text(encoding="utf-8"), after)

    def test_write_atomic_leaves_the_old_file_on_failure_and_follows_a_link(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            path = folder / "settings.json"
            path.write_text('{"a": 1}', encoding="utf-8")
            with patch("egm_copilot.office.os.replace", side_effect=OSError("disk full")), self.assertRaises(OSError):
                office.set_setting(path, "egmOffice.engine", "claude")
            self.assertEqual(path.read_text(encoding="utf-8"), '{"a": 1}')
            self.assertEqual([p.name for p in folder.iterdir()], ["settings.json"], "no temporary file left")
            link = folder / "linked.json"
            try:
                link.symlink_to(path)
            except OSError:
                self.skipTest("symbolic links not allowed here")
            office.set_setting(link, "egmOffice.engine", "claude")
            self.assertTrue(link.is_symlink(), "a dotfiles link stays a link")
            self.assertIn('"egmOffice.engine": "claude"', path.read_text(encoding="utf-8"))

    def test_user_settings_path_follows_the_platform_and_the_profile(self):
        self.assertEqual(office.user_settings_path(environ={"APPDATA": "C:/AD"}, platform="win32"),
                         Path("C:/AD/Code/User/settings.json"))
        self.assertEqual(office.user_settings_path(environ={"XDG_CONFIG_HOME": "/cfg"}, platform="linux"),
                         Path("/cfg/Code/User/settings.json"))
        self.assertEqual(office.user_settings_path(Path("/p/User/prompts")).name, "settings.json")
        self.assertEqual(office.user_settings_path(Path("/p/User/prompts")).parent.name, "User")

    def test_status_reports_installed_and_available_versions(self):
        identifier, package = office.extension_id()

        def run(command, check, capture_output, text, env):
            return subprocess.CompletedProcess(command, 0, stdout=f"other.ext@1.0.0\n{identifier}@0.0.9\n")

        with patch("egm_copilot.office.shutil.which", return_value="/bin/code"):
            status = office.office_status(run=run)
        self.assertEqual(status, {"extension": identifier, "installed": "0.0.9", "available": package["version"]})

    def test_code_cli_runs_without_node_warnings(self):
        env = office.code_env({"NODE_OPTIONS": "--max-old-space-size=4096", "PATH": "x"})
        self.assertEqual(env["NODE_OPTIONS"], "--max-old-space-size=4096 --no-deprecation")
        self.assertEqual((env["NODE_NO_WARNINGS"], env["PATH"]), ("1", "x"))
        self.assertEqual(office.code_env(env)["NODE_OPTIONS"], env["NODE_OPTIONS"], "added once")

    def test_missing_code_cli_is_a_clear_error(self):
        with patch("egm_copilot.office.shutil.which", return_value=None),                 patch("egm_copilot.prereqs.code_candidates", return_value=[]):
            with self.assertRaisesRegex(ValueError, "VS Code command line"):
                office.install_office(run=lambda *a, **k: None)


if __name__ == "__main__":
    unittest.main()
