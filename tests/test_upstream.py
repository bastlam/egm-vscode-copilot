from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from egm_copilot import upstream
from egm_copilot.__main__ import REVIEWERS, SKILLS


def tree(skills=SKILLS, personas=(*REVIEWERS.values(), "synthesizer.md"), extra=()):
    files = {f"skills/{name}/SKILL.md" for name in skills}
    files |= {f"agents/{name}" for name in personas}
    files |= {"plugin.json", "LICENSE", "README.md", "resources/document_standards/feature-spec-standard.md", *extra}
    return files


class UpstreamAnalysisTests(unittest.TestCase):
    def test_identical_trees_report_nothing_to_adapt(self):
        report = upstream.analyze(tree(), tree(), [])
        self.assertFalse(report["blocking"])
        self.assertEqual(report["skills"]["new_upstream"], [])
        self.assertEqual(report["personas"]["missing_upstream"], [])
        self.assertEqual(report["runtime_changes"], 0)

    def test_new_and_removed_skills_and_personas_are_reported(self):
        new = tree(skills=[s for s in SKILLS if s != "egm-lite"] + ["egm-router"],
                   personas=[*REVIEWERS.values(), "synthesizer.md", "security.md"])
        report = upstream.analyze(tree(), new, [("A", "skills/egm-router/SKILL.md"), ("D", "skills/egm-lite/SKILL.md")])
        self.assertEqual(report["skills"]["new_upstream"], ["egm-router"])
        self.assertEqual(report["skills"]["missing_upstream"], ["egm-lite"])
        self.assertEqual(report["personas"]["new_upstream"], ["security.md"])
        self.assertTrue(report["blocking"])

    def test_runtime_watched_standard_and_other_changes_are_separated(self):
        changes = [
            ("M", "docs/copilot.md"), ("M", "resources/document_standards/feature-spec-standard.md"),
            ("M", "agents/synthesizer.md"), ("M", "site/package.json"), ("M", ".github/workflows/x.yml"),
        ]
        report = upstream.analyze(tree(), tree(), changes)
        self.assertEqual(report["watched"], ["agents/synthesizer.md", "docs/copilot.md"])
        self.assertEqual(report["standards"], ["resources/document_standards/feature-spec-standard.md"])
        self.assertEqual(report["runtime_changes"], 3)
        self.assertEqual(report["other_changes"], 2)
        self.assertEqual(report["runtime_areas"], {"agents": 1, "docs": 1, "resources": 1})

    def test_office_actions_are_checked_against_upstream_workflows(self):
        office = set(SKILLS) - {"egm-bootstrap", "egm-lite"} | {"egm-old"}
        report = upstream.analyze(tree(), tree(), [], office=office)
        self.assertEqual(report["office"], {"missing_actions": ["egm-lite"], "unknown_actions": ["egm-old"]})

    def test_office_workflows_are_read_from_the_extension_source(self):
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / "extension.cjs"
            source.write_text("const A = [{ workflow: 'egm-review' }, { workflow: 'egm-brainstorm' }];", encoding="utf-8")
            self.assertEqual(upstream.office_workflows(source), {"egm-review", "egm-brainstorm"})
            self.assertIsNone(upstream.office_workflows(Path(temporary) / "missing.cjs"))

    def test_render_flags_blocking_changes_and_watched_files(self):
        report = upstream.analyze(tree(), tree(skills=SKILLS[:-1]), [("M", "docs/harnesses.md")], "0.2.0", "0.3.0")
        text = upstream.render(report, "v0.3.0", "a" * 40, "b" * 40)
        self.assertIn("# EGM amont : v0.3.0", text)
        self.assertIn("**Bloquant**", text)
        self.assertIn(f"`{SKILLS[-1]}`", text)
        self.assertIn("`docs/harnesses.md` :", text)
        self.assertIn("plugin 0.3.0", text)


class UpstreamTargetTests(unittest.TestCase):
    def test_latest_picks_the_highest_semver_tag_and_its_peeled_commit(self):
        listing = "\n".join([
            "1111111111111111111111111111111111111111\trefs/tags/v0.9.0",
            "2222222222222222222222222222222222222222\trefs/tags/v0.10.0",
            "3333333333333333333333333333333333333333\trefs/tags/v0.10.0^{}",
            "4444444444444444444444444444444444444444\trefs/tags/v1.0.0-rc.1",
        ])
        with patch("egm_copilot.upstream.git", return_value=listing):
            self.assertEqual(upstream.resolve_target("latest"), ("v0.10.0", "3" * 40))

    def test_invalid_target_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "--target"):
            upstream.resolve_target("v0.2")

    def test_up_to_date_exits_zero_and_update_exits_ten(self):
        with patch("egm_copilot.upstream.resolve_target", return_value=("v0.2.0", upstream.REVISION)):
            self.assertEqual(upstream.main(["--target", "latest"]), 0)
        report = upstream.analyze(tree(), tree(), [])
        with patch("egm_copilot.upstream.resolve_target", return_value=("v9.0.0", "f" * 40)), \
                patch("egm_copilot.upstream.compare", return_value=report):
            self.assertEqual(upstream.main(["--target", "latest"]), upstream.UPDATE_AVAILABLE)

    def test_json_reports_current_revision_without_comparing(self):
        with patch.object(upstream, "compare") as compare, redirect_stdout(io.StringIO()) as output:
            self.assertEqual(upstream.main(["--target", upstream.REVISION, "--json"]), 0)
        self.assertEqual(json.loads(output.getvalue()), {
            "target": upstream.REVISION[:12], "sha": upstream.REVISION, "update_available": False,
        })
        compare.assert_not_called()


if __name__ == "__main__":
    unittest.main()
