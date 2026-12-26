<div align="right">

**English** | [Français](README.md)

</div>

<p align="center"><img src="office/media/icon.png" width="96" alt="EGM Office: a pixel-art goldfish"></p>

# EGM Office: EGM in VS Code

[Elephant-Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model) helps
explore an idea, write a specification, and have it reviewed by reviewers that each start
from a fresh context. **EGM Office** is a VS Code extension that installs EGM in your project
and shows the work in an animated office: the elephant leads the action, the goldfish
review, and you approve the steps with one click. It does not contain an AI model: it relies
on GitHub Copilot CLI, Claude Code, or Codex CLI.

![EGM Office demo, review: the elephant waits for step 7 approval while the goldfish have left their findings and envelopes](docs/images/egm-office-review.png)

<details>
<summary>The office during a brainstorm: the goldfish at work, the elephant walking around</summary>

![EGM Office demo, brainstorm: the goldfish at their desks, the first report has arrived, and the elephant and Willy, the dunce-cap character, are walking around](docs/images/egm-office-brainstorm.png)

</details>

These screenshots come from the built-in **demo**: no model is called.

> Installation without the extension, the `egm` agent in Copilot Chat, engines, settings,
> installed files, and limitations: see the **[detailed guide](GUIDE.en.md)**.

## Quickstart

### 1. Check the prerequisites

- VS Code
- Python 3.10+
- One engine, installed and signed in: **GitHub Copilot CLI** (`copilot`, the default),
  Claude Code (`claude`), or Codex CLI (`codex`)

On Linux or macOS:

```bash
python3 --version
code --version
copilot --version
```

On Windows, Python can usually be detected with `py -3`.

### 2. Install the extension

Download `egm-office-<version>.vsix` from the
[latest release](https://github.com/bastlam/egm-vscode-copilot/releases/latest), then install
it in VS Code:

- drag the `.vsix` file into the **Extensions** view, then confirm;
- or, in the Extensions view, click **…** › **Install from VSIX…**;
- or from the command line:

  ```bash
  code --install-extension egm-office-<version>.vsix
  ```

The extension then installs EGM in the open project: no script, clone, or manual setting, and
offline when Python 3.10+ is installed (EGM ships in the VSIX).
It updates itself from the releases (once a day, or with **EGM Office: Check for updates**).

### 3. Try it without a model

Open the command palette (`Ctrl+Shift+P`, `Cmd+Shift+P` on macOS) and run
**EGM Office: Demo**: a brainstorm or a review played in the office, with no model and no
token.

### 4. Start an action

1. Open the target project in VS Code (if the EGM Office commands do not show up yet, run
   **Developer: Reload Window**).
2. Run **EGM Office: Start an EGM action** from the palette, or click **Start an action** in
   the office.
3. Pick the action, the elephant's model, the goldfish's model, and the language.
4. Give what the action asks for:
   - for a **review**, pick the document in the list of the project's Markdown files;
   - for a **brainstorm**, type the idea in the office, on as many lines as needed
     (`Ctrl+Enter` to start).
5. Follow the work in the office. When the elephant asks a question, answer with the buttons
   or in free text; **Ask Willy** opens a conversation with Willy, the dunce-cap
   character, who reads the project and helps you answer (each message costs one request);
   **Ask someone's opinion** prepares a document to send to the right person.
   Click a goldfish or its desk to read its findings.

### 5. Make it yours

- **Office theme**: **EGM Office: Change the office theme** offers Random (the default),
  three offices (classic, modern and light, dim and dark), and No theme, without animation.
  "More themes…" installs the [theme pack](https://github.com/bastlam/egm-office-theme_pack): forest, spaceship, pirate ship,
  Far West and about twenty more rooms.
- **Engine**: asked when EGM is installed in a project, then **EGM Office: Change the
  engine** (GitHub Copilot CLI, Claude Code, or Codex CLI).
- **Languages**: `egmOffice.uiLanguage` for the interface, `egmOffice.language` for the
  exchanges and deliverables.
- **Settings**: the office's **gear**, to the right of **Help**, gathers the most useful ones:
  languages, theme, drawing, text size, notifications.
- **Help**: the office's **Help** button sums up the commands, characters, and settings.

## Going further

The [detailed guide](GUIDE.en.md) covers in particular:

- [installation without the extension](GUIDE.en.md#installation-without-a-clone-releases), by script;
- the [`egm` agent in Copilot Chat](GUIDE.en.md#in-vs-code) and its commands;
- [EGM Office](GUIDE.en.md#egm-office-optional-experimental) in detail: resuming, Willy's help,
  someone else's opinion, comments for the elephant, themes;
- [choosing an engine](GUIDE.en.md#choosing-an-engine) (Copilot CLI, Claude Code, Codex CLI);
- [updates and removal](GUIDE.en.md#version-updates-and-removal);
- [verification and limitations](GUIDE.en.md#verification-and-limitations).

Changes in each version are in the [changelog](CHANGELOG.md) (in French).

## License

[Apache-2.0](LICENSE).
