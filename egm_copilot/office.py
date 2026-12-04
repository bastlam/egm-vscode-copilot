"""Optional EGM Office extension: VSIX packaging and installation through the `code` CLI."""
import json
from pathlib import Path
import shutil
import os
import subprocess
import tempfile
import zipfile

from egm_copilot import prereqs
from xml.sax.saxutils import escape

OFFICE_DIR = Path(__file__).resolve().parents[1] / "office"
EXCLUDED = ("dev/", "engine/cli.ts", "engine/fake-copilot.mjs", "engine/fake-claude.mjs")
CONTENT_TYPES = {
    ".json": "application/json", ".cjs": "application/javascript", ".js": "application/javascript",
    ".ts": "text/plain", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
    ".vsixmanifest": "text/xml", ".md": "text/markdown",
}


def office_files(office_dir=OFFICE_DIR):
    """Files shipped in the extension, keyed by their path relative to the office folder."""
    if not (office_dir / "package.json").is_file():
        raise ValueError(f"EGM Office sources not found: {office_dir}")
    files = {}
    for path in sorted(office_dir.rglob("*")):
        relative = path.relative_to(office_dir).as_posix()
        if path.is_symlink():
            raise ValueError(f"Symbolic links are not accepted in EGM Office: {path}")
        if not path.is_file() or relative.startswith(EXCLUDED) or relative.endswith(".test.ts"):
            continue
        if path.suffix not in CONTENT_TYPES:
            raise ValueError(f"Unexpected file type in EGM Office: {relative}")
        files[relative] = path.read_bytes()
    return files


def extension_id(office_dir=OFFICE_DIR):
    package = json.loads((office_dir / "package.json").read_text(encoding="utf-8"))
    return f"{package['publisher']}.{package['name']}", package


def build_vsix(destination, office_dir=OFFICE_DIR):
    """Writes a VSIX (zip with an OPC manifest) that `code --install-extension` accepts."""
    identifier, package = extension_id(office_dir)
    files = office_files(office_dir)
    icon = package.get("icon")
    if icon and icon not in files:
        raise ValueError(f"EGM Office icon not found: {icon}")
    icon_tag = f"\n    <Icon>extension/{escape(icon)}</Icon>" if icon else ""
    icon_asset = (
        "\n    <Asset Type=\"Microsoft.VisualStudio.Services.Icons.Default\" "
        f"Path=\"extension/{escape(icon)}\" Addressable=\"true\" />"
        if icon else ""
    )
    manifest = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="{escape(package['name'])}" Version="{escape(package['version'])}" Publisher="{escape(package['publisher'])}" />
    <DisplayName>{escape(package['displayName'])}</DisplayName>
    <Description xml:space="preserve">{escape(package['description'])}</Description>
    <Categories>Other</Categories>{icon_tag}
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{escape(package['engines']['vscode'])}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />{icon_asset}
  </Assets>
</PackageManifest>
"""
    suffixes = sorted({Path(name).suffix for name in files} | {".vsixmanifest"})
    types = "".join(f'<Default Extension="{s}" ContentType="{CONTENT_TYPES[s]}" />' for s in suffixes)
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="utf-8"?>'
            f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">{types}</Types>',
        )
        archive.writestr("extension.vsixmanifest", manifest)
        for name, content in files.items():
            archive.writestr(f"extension/{name}", content)
    return identifier


def code_cli():
    """The VS Code command line: on PATH, or at its usual install location."""
    code, _ = prereqs.find_code()
    if not code:
        raise ValueError(
            "The VS Code command line (`code`) is required for EGM Office. Run "
            "`python -m egm_copilot doctor` to check and fix the prerequisites."
        )
    return code


def code_env(environ=None):
    """
    Environment for the VS Code command line without Node's warnings: `code` runs on Node, whose
    deprecation warnings (DEP0169 `url.parse()`, from VS Code itself) would show in the installer.
    """
    env = dict(os.environ if environ is None else environ)
    options = env.get("NODE_OPTIONS", "")
    if "--no-deprecation" not in options.split():
        env["NODE_OPTIONS"] = f"{options} --no-deprecation".strip()
    env["NODE_NO_WARNINGS"] = "1"
    return env


def install_office(office_dir=OFFICE_DIR, run=subprocess.run):
    code = code_cli()
    if not prereqs.find_copilot()[0]:
        print("EGM Office: GitHub Copilot CLI (`copilot`) was not found; install it and sign in before launching an action.")
    with tempfile.TemporaryDirectory(prefix="egm-office-") as temporary:
        vsix = Path(temporary) / "egm-office.vsix"
        identifier = build_vsix(vsix, office_dir)
        run([code, "--install-extension", str(vsix), "--force"], check=True, env=code_env())
    return identifier


def uninstall_office(office_dir=OFFICE_DIR, run=subprocess.run):
    identifier, _ = extension_id(office_dir)
    run([code_cli(), "--uninstall-extension", identifier], check=True, env=code_env())
    return identifier


def office_status(office_dir=OFFICE_DIR, run=subprocess.run):
    identifier, package = extension_id(office_dir)
    listed = run([code_cli(), "--list-extensions", "--show-versions"], check=True, capture_output=True, text=True,
                 env=code_env()).stdout
    installed = next((line.split("@", 1)[1] for line in listed.splitlines() if line.lower().startswith(identifier.lower() + "@")), None)
    return {"extension": identifier, "installed": installed, "available": package["version"]}
