"""Builds the release assets: archive with bundled EGM, EGM Office VSIX and the install-egm scripts.

python release/build_release.py [--upstream <EGM checkout at REVISION>] [--out dist-release] [--repo owner/name]

Assets (in --out):
  egm-vscode-copilot-<version>.zip   installer + EGM Office sources + EGM at the pinned revision
  egm-office-<office version>.vsix   the extension, with the installer and EGM (offline install)
  install-egm.ps1 / install-egm.sh   download this exact archive, check its SHA-256, run the installer
  SHA256SUMS
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from egm_copilot import __version__, office  # noqa: E402
from egm_copilot.__main__ import REVISION, fetch_source  # noqa: E402

# Files of this repository shipped in the archive (tests, CI and dev tools stay out).
INCLUDED = ("egm_copilot", "office", "install.ps1", "install.sh", "README.md", "README.en.md", "GUIDE.md", "GUIDE.en.md", "CHANGELOG.md", "LICENSE", "NOTICE", "pyproject.toml")
EXCLUDED_PARTS = {"__pycache__", "dev", ".egm-office"}
FIXED_TIME = (2020, 1, 1, 0, 0, 0)  # reproducible archives


def repository_files():
    for name in INCLUDED:
        path = ROOT / name
        if path.is_file():
            yield path
            continue
        for child in sorted(path.rglob("*")):
            relative = child.relative_to(ROOT)
            if child.is_file() and not EXCLUDED_PARTS.intersection(relative.parts) and not child.name.endswith((".pyc", ".test.ts")) \
                    and child.name != "fake-copilot.mjs":
                yield child


def upstream_files(upstream):
    for child in sorted(upstream.rglob("*")):
        relative = child.relative_to(upstream)
        if child.is_symlink():
            raise ValueError(f"Symbolic links are not accepted in the EGM source: {child}")
        if child.is_file() and ".git" not in relative.parts:
            yield child, relative


def write_archive(destination, version, upstream):
    prefix = f"egm-vscode-copilot-{version}"
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as archive:
        def add(name, data):
            info = zipfile.ZipInfo(f"{prefix}/{name}", FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, data)

        for path in repository_files():
            add(path.relative_to(ROOT).as_posix(), path.read_bytes())
        for path, relative in upstream_files(upstream):
            add(f"egm-upstream/{relative.as_posix()}", path.read_bytes())
        add("egm-upstream/.egm-revision", f"{REVISION}\n")
        add("RELEASE.json", json.dumps({"version": version, "egm_revision": REVISION}, indent=2) + "\n")
    return prefix


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def render_bootstrap(template, version, archive, digest, repo):
    text = template.read_text(encoding="utf-8")
    for key, value in {"__EGM_VERSION__": version, "__EGM_ZIP__": archive, "__EGM_SHA256__": digest, "__EGM_REPO__": repo}.items():
        text = text.replace(key, value)
    if "__EGM_" in text:
        raise ValueError(f"Unfilled placeholder in {template.name}")
    return text


def checked_upstream(path):
    """A local EGM checkout must be at the pinned revision when it is a git repository."""
    if (path / ".git").exists():
        head = subprocess.check_output(["git", "-C", str(path), "rev-parse", "HEAD"], text=True).strip()
        if head != REVISION:
            raise ValueError(f"EGM checkout is at {head}, expected {REVISION}")
    return path


def build(out, upstream=None, repo="bastlam/egm-vscode-copilot", version=__version__):
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="egm-release-") as temporary:
        if upstream is None:
            upstream = Path(temporary) / "upstream"
            fetch_source(upstream, REVISION)
        else:
            upstream = checked_upstream(upstream)
        archive = out / f"egm-vscode-copilot-{version}.zip"
        write_archive(archive, version, upstream)
        # The extension carries the installer and EGM too: it installs EGM in a project offline.
        _, package = office.extension_id()
        vsix = out / f"egm-office-{package['version']}.vsix"
        office.build_vsix(vsix, upstream=upstream)
    digest = sha256(archive)
    for name in ("install-egm.ps1", "install-egm.sh"):
        (out / name).write_text(
            render_bootstrap(ROOT / "release" / f"{name}.in", version, archive.name, digest, repo),
            encoding="utf-8", newline="\n" if name.endswith(".sh") else "\r\n",
        )
    assets = [archive, vsix, out / "install-egm.ps1", out / "install-egm.sh"]
    (out / "SHA256SUMS").write_text("".join(f"{sha256(a)}  {a.name}\n" for a in assets), encoding="utf-8", newline="\n")
    return assets


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--upstream", type=Path, help="EGM checkout at the pinned revision (default: download it with git).")
    parser.add_argument("--out", type=Path, default=ROOT / "dist-release")
    parser.add_argument("--repo", default="bastlam/egm-vscode-copilot")
    args = parser.parse_args(argv)
    if args.out.exists():
        shutil.rmtree(args.out)
    for asset in build(args.out, args.upstream, args.repo):
        print(f"{asset}  ({asset.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
