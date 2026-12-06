# EGM Office Quickstart

This path installs EGM and its animated office in VS Code for one project.

## 1. Check prerequisites

- Python 3.10+
- VS Code with GitHub Copilot connected
- GitHub Copilot CLI installed and signed in (`copilot`) - the default option

On Linux or macOS:

```bash
python3 --version
code --version
copilot --version
```

On Windows, Python can usually be detected with `py -3`.

## 2. Install

Download `egm-office-<version>.vsix` from the [latest release](https://github.com/bastlam/egm-vscode-copilot/releases/latest), then install it in VS Code:

- drag the `.vsix` file into VS Code's **Extensions** view, then confirm the installation;
- or open **…** in the Extensions view, choose **Install from VSIX…**, and select the file;
- or install it from the command line:

  ```bash
  code --install-extension egm-office-<version>.vsix
  ```

The extension then automatically installs EGM in the open project:
no scripts, cloning, or other manual setup is required.

## 3. Launch an action

1. Open the target project in VS Code.
2. Run **Developer: Reload Window**.
3. Open the command palette with `Ctrl+Shift+P` (`Cmd+Shift+P` on macOS).
4. Find **EGM Office: Start EGM Action**.
5. Choose an action and enter its arguments.

For a first review, choose `review` and provide the path to the document to
inspect, for example `docs/design.md`. EGM Office shows progress in the
animated office and asks you to approve any required gates.

## 4. Try it without a model

From the command palette, run **EGM Office: Demo** to see a simulated review or
brainstorm. No model or token is used.

Full configuration, other engines, and non-Office options are documented in the
[README](README.en.md).
