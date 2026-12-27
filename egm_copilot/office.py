"""Optional EGM Office extension: VSIX packaging and installation through the `code` CLI."""
import json
from pathlib import Path
import shutil
import os
import re
import stat
import subprocess
import sys
import tempfile
import zipfile

from egm_copilot import prereqs
from xml.sax.saxutils import escape

OFFICE_DIR = Path(__file__).resolve().parents[1] / "office"
# What VS Code shows as the extension's page: shipped as its README.md (see build_vsix).
PAGE = "extension-page.md"
# The maintainers' README files stay out: VS Code would show office/README.md as the extension's page.
# engine/fake-*: every fake CLI of the tests (and their helpers), whatever its name.
EXCLUDED = ("dev/", "engine/cli.ts", "engine/fake-", "README.md", "engine/README.md", PAGE)
CONTENT_TYPES = {
    ".json": "application/json", ".cjs": "application/javascript", ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".ts": "text/plain", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
    ".vsixmanifest": "text/xml", ".md": "text/markdown", ".txt": "text/plain",
    ".py": "text/x-python", ".yaml": "text/yaml", ".yml": "text/yaml",
}
# Files of the bundled installer without a known type (LICENSE, .egm-revision...): one override each.
OTHER_TYPE = "application/octet-stream"
INSTALLER_DIR = Path(__file__).resolve().parent


def installer_files(upstream):
    """
    The installer and EGM at the pinned revision, keyed by their path in the extension
    (`installer/egm_copilot/...`, `installer/egm-upstream/...`): the extension installs EGM in a
    project from them, offline (see installTerminal in office/project.cjs). Only what the install
    copies is taken from EGM (RUNTIME_DIRS and RUNTIME_FILES), with the `.egm-revision` marker the
    installer checks (bundled_source).
    """
    from egm_copilot.__main__ import REVISION, RUNTIME_DIRS, RUNTIME_FILES

    files = {}
    for path in sorted(INSTALLER_DIR.rglob("*.py")):
        relative = path.relative_to(INSTALLER_DIR)
        if "__pycache__" not in relative.parts:
            files[f"installer/egm_copilot/{relative.as_posix()}"] = path.read_bytes()
    for name in (*RUNTIME_DIRS, *RUNTIME_FILES):
        origin = upstream / name
        if not origin.exists():
            raise ValueError(f"Missing EGM runtime resource: {origin}")
        for path in sorted(origin.rglob("*")) if origin.is_dir() else [origin]:
            if path.is_symlink():
                raise ValueError(f"Symbolic links are not accepted in the EGM source: {path}")
            if path.is_file():
                files[f"installer/egm-upstream/{path.relative_to(upstream).as_posix()}"] = path.read_bytes()
    files["installer/egm-upstream/.egm-revision"] = f"{REVISION}\n".encode("utf-8")
    return files


def office_files(office_dir=OFFICE_DIR):
    """Files shipped in the extension, keyed by their path relative to the office folder."""
    if not (office_dir / "package.json").is_file():
        raise ValueError(f"EGM Office sources not found: {office_dir}")
    files = {}
    for path in sorted(office_dir.rglob("*")):
        relative = path.relative_to(office_dir).as_posix()
        if path.is_symlink():
            raise ValueError(f"Symbolic links are not accepted in EGM Office: {path}")
        # The guides of media/themes/ (README.md, COMPANY-THEMES.md) are for theme authors.
        if (not path.is_file() or relative.startswith(EXCLUDED) or relative.endswith(".test.ts") or path.name == "README.md"
                or (relative.startswith("media/themes/") and path.suffix == ".md")):
            continue
        if path.suffix not in CONTENT_TYPES:
            raise ValueError(f"Unexpected file type in EGM Office: {relative}")
        files[relative] = path.read_bytes()
    return files


def extension_id(office_dir=OFFICE_DIR):
    package = json.loads((office_dir / "package.json").read_text(encoding="utf-8"))
    return f"{package['publisher']}.{package['name']}", package


def build_vsix(destination, office_dir=OFFICE_DIR, upstream=None):
    """
    Writes a VSIX (zip with an OPC manifest) that `code --install-extension` accepts. With
    `upstream` (EGM at the pinned revision), the installer and EGM go with it: the extension then
    installs EGM in a project without downloading anything (Python 3.10+ still needed).
    """
    identifier, package = extension_id(office_dir)
    files = office_files(office_dir)
    if upstream is not None:
        files.update(installer_files(Path(upstream)))
    icon = package.get("icon")
    if icon and icon not in files:
        raise ValueError(f"EGM Office icon not found: {icon}")
    icon_tag = f"\n    <Icon>extension/{escape(icon)}</Icon>" if icon else ""
    icon_asset = (
        "\n    <Asset Type=\"Microsoft.VisualStudio.Services.Icons.Default\" "
        f"Path=\"extension/{escape(icon)}\" Addressable=\"true\" />"
        if icon else ""
    )
    # The repository's license (Apache-2.0) goes with the extension, as VS Code shows it.
    license_file = office_dir.parent / "LICENSE"
    license_tag = license_asset = ""
    if license_file.is_file():
        files["LICENSE.txt"] = license_file.read_bytes()
        license_tag = "\n    <License>extension/LICENSE.txt</License>"
        license_asset = (
            "\n    <Asset Type=\"Microsoft.VisualStudio.Services.Content.License\" "
            "Path=\"extension/LICENSE.txt\" Addressable=\"true\" />"
        )
    # The extension's page in VS Code (English, then French), under the name VS Code looks for.
    page_asset = ""
    page = office_dir / PAGE
    if page.is_file():
        files["README.md"] = page.read_bytes()
        page_asset = (
            "\n    <Asset Type=\"Microsoft.VisualStudio.Services.Content.Details\" "
            "Path=\"extension/README.md\" Addressable=\"true\" />"
        )
    manifest =f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="{escape(package['name'])}" Version="{escape(package['version'])}" Publisher="{escape(package['publisher'])}" />
    <DisplayName>{escape(package['displayName'])}</DisplayName>
    <Description xml:space="preserve">{escape(package['description'])}</Description>
    <Categories>Other</Categories>{icon_tag}{license_tag}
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
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />{icon_asset}{license_asset}{page_asset}
  </Assets>
</PackageManifest>
"""
    suffixes = sorted({Path(name).suffix for name in files if Path(name).suffix in CONTENT_TYPES} | {".vsixmanifest"})
    types = "".join(f'<Default Extension="{s}" ContentType="{CONTENT_TYPES[s]}" />' for s in suffixes)
    types += "".join(
        f'<Override PartName="/extension/{escape(name)}" ContentType="{OTHER_TYPE}" />'
        for name in files if Path(name).suffix not in CONTENT_TYPES
    )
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


ENGINES = {"copilot": "GitHub Copilot CLI", "claude": "Claude Code", "codex": "Codex CLI"}
ENGINE_SETTING = "egmOffice.engine"


def user_settings_path(prompts_dir=None, environ=None, platform=None):
    """VS Code user settings.json: next to the profile's prompts folder when given, else the default profile."""
    if prompts_dir:
        return Path(prompts_dir).expanduser().resolve().parent / "settings.json"
    env = os.environ if environ is None else environ
    platform = sys.platform if platform is None else platform
    if platform.startswith("win"):
        base = Path(env["APPDATA"]) if env.get("APPDATA") else Path.home() / "AppData" / "Roaming"
    elif platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(env["XDG_CONFIG_HOME"]) if env.get("XDG_CONFIG_HOME") else Path.home() / ".config"
    return base / "Code" / "User" / "settings.json"


_JSONC_TOKEN = re.compile(
    r'(?P<comment>//[^\n]*|/\*[\s\S]*?\*/)|"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,"/]+|[^\s]'
)


def _root_tokens(text):
    """Keep offsets for the root object and its immediate tokens, ignoring comments."""
    tokens, stack = [], []
    closing = {"{": "}", "[": "]"}
    for match in _JSONC_TOKEN.finditer(text):
        if match.lastgroup == "comment":
            continue
        token = match.group()
        if token in ("}", "]"):
            if not stack or stack.pop() != token:
                return []
        if len(stack) <= 1:
            tokens.append(match)
        if token in closing:
            stack.append(closing[token])
    return [] if stack else tokens


def write_atomic(path, data):
    """
    Writes bytes through a temporary file in the same folder, then a rename: a crash or a full disk
    leaves the old file or the new one, never half of it. The file keeps its permissions, and a
    symbolic link (settings.json kept with dotfiles) keeps pointing at the file it names.
    """
    path = Path(path)
    target = path.resolve() if path.is_symlink() else path
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        mode = stat.S_IMODE(target.stat().st_mode)
    else:
        umask = os.umask(0)
        os.umask(umask)
        mode = 0o666 & ~umask
    with tempfile.NamedTemporaryFile(dir=target.parent, prefix=f".{target.name}.", suffix=".tmp", delete=False) as temporary:
        temporary.write(data)
        temporary_path = Path(temporary.name)
    try:
        os.chmod(temporary_path, mode)
        os.replace(temporary_path, target)
    finally:
        temporary_path.unlink(missing_ok=True)
    return path


def set_setting(path, key, value):
    """
    Sets one top-level VS Code setting in a settings.json (JSON with comments), changing only that
    entry: comments, order and the other settings stay as they are.
    """
    path = Path(path)
    text = path.read_text(encoding="utf-8-sig") if path.is_file() else ""
    encoded = json.dumps(value, ensure_ascii=False)
    entry = f"{json.dumps(key)}: {encoded}"
    tokens = _root_tokens(text)
    if not text.strip():
        text = "{\n  " + entry + "\n}\n"
    elif len(tokens) < 2 or tokens[0].group() != "{" or tokens[-1].group() != "}":
        raise ValueError(f"Not a VS Code settings file (no top-level object): {path}")
    else:
        for i in range(len(tokens) - 2, 1, -1):
            if tokens[i].group() != ":":
                continue
            name = tokens[i - 1].group()
            if not name.startswith('"') or json.loads(name) != key:
                continue
            start = end = tokens[i + 1]
            if start.group() in ("}", "]", ",", ":"):
                raise ValueError(f"Missing value for {key} in VS Code settings: {path}")
            if start.group() in ("{", "["):
                end = tokens[i + 2]
            text = text[:start.start()] + encoded + text[end.end():]
            break
        else:
            brace = tokens[0].end()
            rest = text[brace:]
            if len(tokens) > 2:
                entry += ","
            elif not text[brace:tokens[-1].start()].strip():
                rest = "\n" + rest.lstrip()
            text = text[:brace] + "\n  " + entry + rest
    # Same bytes as write_text: the system's line endings.
    return write_atomic(path, text.replace("\n", os.linesep).encode("utf-8"))


def install_office(office_dir=OFFICE_DIR, run=subprocess.run, engine="copilot"):
    code = code_cli()
    if engine == "claude":
        if not prereqs.find_claude()[0]:
            print("EGM Office: Claude Code (`claude`) was not found; install it and sign in before launching an action.")
    elif engine == "codex":
        if not prereqs.find_codex()[0]:
            print("EGM Office: Codex CLI (`codex`) was not found; install it and sign in (or set up a local model) "
                  "before launching an action.")
    elif not prereqs.find_copilot()[0]:
        print("EGM Office: GitHub Copilot CLI (`copilot`) was not found; install it and sign in before launching an action.")
    with tempfile.TemporaryDirectory(prefix="egm-office-") as temporary:
        vsix = Path(temporary) / "egm-office.vsix"
        # From a release archive, EGM ships with it: the extension can then install it offline too.
        from egm_copilot.__main__ import REVISION, bundled_source
        identifier = build_vsix(vsix, office_dir, bundled_source(REVISION))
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
