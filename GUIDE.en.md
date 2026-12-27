<div align="right">

**English** | [Français](GUIDE.md)

</div>

<p align="center"><img src="office/media/icon.png" width="96" alt="EGM Office: a pixel-art goldfish"></p>

# EGM for GitHub Copilot in VS Code

An installer for [Elephant-Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model)
with GitHub Copilot in VS Code on Linux and Windows. No MCP server or additional API key is
required; the animated EGM Office extension is optional.

EGM helps explore an idea, write a specification, and send it for review to subagents that
receive fresh contexts. This package installs the upstream workflows, an `egm` agent, and
eight read-only review profiles. It does not contain an AI model.

![EGM Office demo, review: the elephant waits for step 7 approval while the goldfish have left their findings and envelopes](docs/images/egm-office-review.png)

> **Detailed guide.** To get started in a few minutes, see the [quickstart](README.en.md).

<details>
<summary>The office during a brainstorm: the goldfish at their desks, with the elephant and Willy, the dunce-cap character, walking around</summary>

![EGM Office demo, brainstorm: the goldfish at their desks, the first report has arrived, and the elephant and Willy, the dunce-cap character, are walking around](docs/images/egm-office-brainstorm.png)

These screenshots come from the built-in **demo** at the bottom of **Launch an action**:
no model is called.

</details>

With **EGM Office**, each goldfish reviewer sits at a desk with a fresh context, performs
the review, shows findings in a speech bubble, and then leaves. Room lighting follows the
EGM stage, and approvals are presented as buttons. See
[EGM Office](#egm-office-optional-experimental).

**Status: experimental VS Code adapter.** This repository's tests validate installation and
generated files, not workflow execution by a model or effective isolation of reviewers. The
upstream Copilot adapter primarily targets the CLI and is not a VS Code validation.

## Prerequisites

- Python 3.10 or newer on Linux; Git to download EGM.
- A recent VS Code with GitHub Copilot connected and access to agent features.
- A session that supports skills, custom agents, and subagents.
- HTTPS access to GitHub for online installation; no elevation is required.

On Windows, if no compatible Python 3.10+ is detected, `install.ps1` downloads the official
embedded Python from `python.org` (HTTPS access required). The scripts do not download Git
or change system security settings. They use only the Python standard library. Dependencies
required by some upstream EGM workflows remain upstream dependencies.

The installer first checks the VS Code command line (`code` in `PATH`) and, only with EGM
Office, the command line for its engine: [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli)
(`copilot`, the default), Claude Code, or Codex CLI (see **Choosing an engine**). EGM Office
is not required; without it, EGM runs in Copilot Chat inside VS Code and none of these
command-line tools is needed.

For each missing prerequisite, the installer may propose a fix. In an interactive terminal,
fixes are applied only after approval. `--yes` applies them without prompting; `--no-fix`
only reports them. Without an interactive terminal, prerequisite fixes are not applied unless
`--yes` is used.

For prerequisites only, run:

```powershell
py -3 -m egm_copilot doctor
```

## Installation Without a Clone (Releases)

Every [release](https://github.com/bastlam/egm-vscode-copilot/releases) includes an installer
that downloads the matching archive, verifies its SHA-256 fingerprint (embedded in the
installer), extracts it to a temporary directory, runs installation with the supplied
options, and then cleans up. EGM is included at the pinned upstream revision, so neither
Git nor a clone is required.

Supported options include `--scope`, `--project`, `--with-office`, `--office-engine`,
`--goldfish-model`, `--yes`, `--no-fix`, and `--version`.

### Windows (PowerShell)

```powershell
irm https://github.com/bastlam/egm-vscode-copilot/releases/latest/download/install-egm.ps1 -OutFile install-egm.ps1
.\install-egm.ps1 --scope user --with-office
```

For one project instead of all projects:

```powershell
.\install-egm.ps1 --scope project --project "C:\Projects\my-project" --with-office
```

### Linux or macOS

```bash
curl -fsSLO https://github.com/bastlam/egm-vscode-copilot/releases/latest/download/install-egm.sh
bash install-egm.sh --scope user --with-office
bash install-egm.sh --scope project --project "/path/to/my-project" --with-office
```

The release scripts also accept `doctor`, `status`, and `uninstall` as their first argument:

```powershell
.\install-egm.ps1 uninstall --scope user --with-office
```

If a PowerShell policy blocks the script, follow your organization's policy.

The release packages contain the archive, the EGM Office `.vsix`, and `SHA256SUMS`.
The GitHub `Release` action builds these files for every `v*` tag
(`python release/build_release.py` produces them locally).

**Checking where a file comes from**: `SHA256SUMS` proves a file is intact, but it is hosted
next to it. After 0.30.0, every release file also carries a build provenance
attestation, signed with Sigstore and kept by GitHub: it proves the file was built by this
repository's `Release` action from the tag. With [GitHub CLI](https://cli.github.com/):

```bash
gh attestation verify install-egm.sh --repo bastlam/egm-vscode-copilot
```

EGM Office's automatic update still checks the VSIX against `SHA256SUMS`.

## Quick Installation

**Without parameters, installation is interactive:** run `.\install.ps1` or
`bash ./install.sh` (and the release scripts `install-egm.ps1` or `install-egm.sh`).
The installer asks for project or user scope, the project directory, whether to add EGM
Office and which engine to use, and the elephant and goldfish models. With at least one
parameter, it does not ask most questions, except prerequisite fixes.

Run `--help` to list every parameter:

```powershell
.\install.ps1 --help
```

```bash
bash ./install.sh --help
py -3 -m egm_copilot install --help
```

| Parameter | Purpose |
| --- | --- |
| `install`, `uninstall`, `status`, `doctor` | Install/update, remove, inspect installed files, or check prerequisites |
| `--scope project` or `user` | One project (`.github`) or all projects (`~/.copilot`) |
| `--project PATH` | Project directory for `--scope project` |
| `--with-office` | Install the EGM Office extension |
| `--office-engine copilot`, `claude`, or `codex` | Engine for EGM Office |
| `--elephant-model`, `--goldfish-model` | Elephant and goldfish models |
| `--source DIRECTORY`, `--revision SHA` | Local EGM copy or upstream revision to download |
| `--vscode-prompts-dir DIRECTORY` | Agent directory for legacy VS Code Local profiles |
| `--yes`, `--no-fix` | Apply fixes without prompting or report fixes only |
| `--version` | Installer version |

### Linux

For one project:

```bash
bash ./install.sh --scope project --project "/path/to/my-project"
```

For all projects:

```bash
bash ./install.sh --scope user
```

### Windows (PowerShell)

For one project:

```powershell
.\install.ps1 --scope project --project "C:\Projects\my-project"
```

For all projects:

```powershell
.\install.ps1 --scope user
```

Use Python directly if a PowerShell policy blocks the script:

```powershell
py -3 -m egm_copilot install --scope project --project "C:\Projects\my-project"
```

Without `--project`, project scope uses the current directory, not the script directory.

With project scope, when the project is a git working tree, installation adds a marked
`# >>> EGM (egm-copilot)` block to its `.gitignore` that keeps the installed files
(`.github/egm-copilot/`, `.github/agents/egm*.agent.md`, `.github/skills/egm-*/`) and the
EGM Office work folder (`.egm-office/`) out of git. The rest of the file, including
`.github/copilot-instructions.md`, is left alone; `uninstall` removes the block.
`EGM_PYTHON` selects the Python executable used by the installers. If this variable is set,
a missing or incompatible executable produces an error rather than using a fallback
download.

The Windows fallback portable Python is version 3.14.10 for x64, ARM64, or x86. Its archive
is verified with SHA-256 before extraction into a temporary directory, which is removed when
the command finishes, including on error. It needs no administrator rights, pip, `PATH`,
or registry changes. It is not kept for later status or uninstall commands; those commands
require a separately installed Python.

## In VS Code

1. Open the target project, run `Developer: Reload Window`, and open a new chat with the
   Copilot harness.
2. Select the **egm** agent from the agent picker.
3. Invoke a workflow and provide its arguments:

```text
/egm-brainstorm Add webhooks with retry behavior.
/egm-draft
/egm-review docs/designs/webhooks.md
```

Other available commands include `/egm-lite`, `/egm-review-loop`, `/egm-resolve`,
`/egm-bootstrap`, and `/egm-drift-report`. Command availability does not guarantee that
every tool required by a workflow is available.

EGM does not choose output language automatically. The language is the one explicitly
requested or, otherwise, the chat language. The upstream English requirements are adapted
so “plain-English” means clear, direct language.

```text
/egm-draft Write the specification in English from the existing brief.
```

After upgrading this package, reinstall with the same scope and project, reload VS Code,
and open a new chat to avoid retaining older instructions in context.

To choose a deliverables directory, add:

```text
EGM artifact directory: .dev/docs
```

**Models.** The `egm` agent and its reviewers use the model selected in chat by default.
To pin one or both models, pass `--elephant-model` or `--goldfish-model` with the name shown
by the chat model picker:

```powershell
.\install.ps1 --scope project --project "C:\Projects\my-project" --goldfish-model "GPT-5 mini (copilot)"
```

The elephant model is written to the `model:` field of `egm.agent.md`; the goldfish model
is written to the reviewer profiles. Reinstalling without model options preserves an
existing selection. `--goldfish-model ""` returns goldfish to the chat model.

The `egm` agent is for design and review, not terminal command execution. Switch to the
general agent to implement an approved specification.

## EGM Office (Optional, Experimental)

EGM Office is a VS Code extension that adds an animated office. The elephant
works at a desk, and each goldfish reviewer arrives at a fresh context, works at a desk,
and leaves. EGM approvals appear as buttons and reports open in the office.

Install it with an EGM scope:

```powershell
.\install.ps1 --scope project --project "C:\Projects\my-project" --with-office
```

Additional prerequisites: VS Code's `code` command in `PATH`, and a connected
[GitHub Copilot CLI](https://docs.github.com/copilot/concepts/agents/about-copilot-cli)
(`copilot`), Claude Code, or Codex CLI. The extension is built locally from `office/` and
installed with `code --install-extension`; no other dependencies are required.

### Extension Only

Every [release](https://github.com/bastlam/egm-vscode-copilot/releases/latest) includes
`egm-office-<version>.vsix`.

- In VS Code, download the VSIX, open Extensions (`Ctrl+Shift+X`), open the `...` menu,
  choose **Install from VSIX...**, and select the file.
- On the command line:

  ```powershell
  code --install-extension egm-office-<version>.vsix
  ```

- Download and install the latest VSIX in one PowerShell command:

  ```powershell
  $vsix = (irm https://api.github.com/repos/bastlam/egm-vscode-copilot/releases/latest).assets | ? name -like '*.vsix'; irm $vsix.browser_download_url -OutFile $vsix.name; code --install-extension $vsix.name
  ```

Reload VS Code, then run **EGM Office: Start an EGM action** or **EGM Office: Initialize
a project** from the Command Palette. If EGM is not installed for the project or user,
EGM Office can start the latest release installer for the project or for all projects.

### Updates

Once a day, EGM Office checks the latest release. If a newer VSIX is available, it offers
to verify it against `SHA256SUMS` and install it. **Ignore this version** suppresses that
version, while **EGM Office: Check for Update** performs an immediate check.
`egmOffice.checkUpdates` disables automatic checks. The office's footer shows the EGM Office
version at the bottom right and, when a check found a newer one (a quiet check runs at every
start, besides the daily notification), an **Update to …**
link that installs it at once (disabled during an action, as installing reloads the window).
Updates do not update EGM itself;
rerun the installer for project or user updates.

**Little room:** when the office is low (most often because VS Code's bottom panel, terminal
or output, is open), a bar offers **Hide the panel** (like `Ctrl+J`); **Don't offer again**
turns the setting `egmOffice.panelHint` off (turn it back on to get the bar again), the cross
hides it for this opening of the office.

**Notifications:** when the elephant asks a question, asks to run a command, or when an
action ends, EGM Office can tell you outside VS Code:

- `egmOffice.notifications.system` (on by default): a system notification with the
  extension's icon. On Windows, a toast (through Windows PowerShell, nothing to install); on
  macOS, Notification Center (through `osascript`, with Script Editor's icon); on Linux,
  `notify-send` (package `libnotify-bin` or `libnotify`), otherwise `gdbus`.
- `egmOffice.notifications.apprise.enabled` (off by default): sends through an
  [Apprise API](https://github.com/caronc/apprise-api) server, which relays to Slack, Teams,
  Telegram, ntfy, e-mail… Set `egmOffice.notifications.apprise.server` (e.g.
  `http://localhost:8000`) and either `…apprise.key`, the key of a configuration saved on the
  server (with `…apprise.tag` to target part of it), or `…apprise.urls`, the
  [Apprise](https://github.com/caronc/apprise) URLs of the channels. **What leaves the
  machine**: the text of the Elephant's question, or **the command** waiting for your approval
  (240 characters at most), and at the end the action's and project's names. A command may hold
  paths, parameters or a secret passed as an argument: it then goes through the Apprise server
  and every channel (Slack, e-mail…). Only enable Apprise towards a server and channels you
  would trust with that content. These settings cannot be set per project.
- `egmOffice.notifications.onlyWhenUnfocused` (on by default): nothing while VS Code is in
  front, since the office already shows the question.

**EGM Office: Test the notifications** sends one on every channel turned on, even with VS Code
in front. In the settings, the links **Test the desktop notification** and **Test Apprise**
try their channel alone, even when it is off. The demo notifies its questions and its end too, with the same settings: switch to
another window while it plays to get them. A failing channel is reported once per session.

When a project is opened and before an action starts, EGM Office reads the EGM version from
the `manifest.json` of the install it finds (the project's `.github/egm-copilot/`, otherwise
`~/.copilot/egm-copilot/`). If it is older than EGM Office, a notification says so, once per
session and project. **Update** reruns the latest release installer in a VS Code terminal
with the same scope (project or user), reusing the recorded models and engine. **Later**
lets the action run with the installed EGM. **Don't ask again for this version** stops the
offer until EGM or EGM Office changes version (remembered per workspace). Nothing runs
without that click, nor while an action is running. If an installed file was edited by
hand, the installer refuses without changing anything and the terminal names the file.

### Use

Reload VS Code, then launch **EGM Office: Start an EGM action** from the Command Palette
or the status-bar button. Choose the action, the elephant model and its reasoning effort, the
goldfish model and theirs, the language, and the arguments. The effort is `auto` (the tool's
default, nothing passed) or a level: low, medium, high, xhigh, max (Codex: minimal to xhigh).
It becomes `--effort` for Claude Code, `--reasoning-effort` for Copilot CLI and
`model_reasoning_effort` for Codex; a model can refuse a level it does not know. With Copilot's
`auto` model, which refuses any effort, the question is not asked. A good balance:
high for the elephant, which sorts and writes, medium for the goldfish, which each read from one
angle (high for a complex design or a check against the code). Resuming an action keeps its
models (the elephant's session belongs to them) but offers the efforts again, the action's own
first: Enter keeps them, or another level replaces one a model refused. Willy takes the
goldfish's effort with their model. The last choices are preselected. A draft first asks for the document to start
from: a brief, RFC, or design of the project, or **Automatic** (`concepts_brief.md`, else
`discussion_summary.md`, as egm-draft looks for them; with neither, the elephant asks for the
context), then its instructions.

The language applies to chat messages, approvals, deliverables, and goldfish instructions.
Set `egmOffice.language` to pin it, or leave it to prompt for each action.

The goldfish run with `copilot -p` in read-only mode: writes and shell access are refused.
The lead has no hidden subagent; its commands depend on `egmOffice.elephantCommands`:

- `ask` (default): the lead keeps its terminal, but **every command waits for your
  approval** in the "The elephant wants to run a command" box, which shows it as it will run,
  with its reason. "Allow" runs it, "Refuse" stops it (optionally with a word on what to do
  instead); "Always allow for this action" also runs the later ones of the action (resume
  included) without asking, each one still showing in the journal. Reading
  and writing files of the project or the EGM package needs no approval; a
  URL, an MCP tool or a file elsewhere does. The box names the command's folder when it is not
  the project's. The approval "for this action" is kept by VS Code, outside the project: the
  elephant cannot give it to itself. If that storage is inside the project or EGM package, `ask`
  refuses to start; choose a project that does not contain it, or use `never`.
  Nothing runs without an answer, and a request
  still waiting when the action stops is refused. As Copilot CLI cannot ask anything in `-p`
  mode, the lead then runs with `copilot --acp` (Agent Client Protocol), on the same session
  `copilot -p` would resume. A refusal ends Copilot's turn: EGM Office hands it back with your
  reason, which costs one more request. Claude Code and Codex CLI work the same way (see their
  sections below).
- `never`: the lead runs with `copilot -p`, without a terminal, and asks you to run commands.

**Demo:** at the bottom of the launch menu or with **EGM Office: Demo (no model, no
tokens)**, play a simulated brainstorm or review, with two elephant questions to try
Willy's help. Each answer to them shows the elephant at another task (reading, writing, a
command, the web, thinking): play the demo again with other answers to see them all. The brainstorm starts like a real one, with its idea already typed in the
office: **Start** to go. No model is called and no tokens are consumed.

**Ask Willy:** during an elephant question, **Ask
Willy** folds the question into one line and opens a conversation with Willy, the dunce-cap character, who stands
up by his chair with a "?". Pick the model and ask (Ctrl+Enter): "Thinking", with the time elapsed, shows under the
question until his reply. Willy answers pragmatically:
his recommendation first, his reasons in a few points, then, in a **Suggested reply to the
elephant** box, the reply he suggests sending. **Use in my answer** copies that reply (or the
selected part, or his whole message when he suggests none) into the answer box without sending
it. To know where an option leads, he reads the current workflow's EGM skill rather than
guessing. Each
question starts a new conversation; **Resume the previous conversation** brings back the one
from the question before, even after VS Code was reloaded and the action resumed; until you
send something, **Start a new conversation instead** undoes that choice. Willy runs on the action's engine (Copilot CLI, Claude Code or
Codex), read-only like a goldfish: he reads the document, the reports and the project, writes
nothing and never answers the elephant for you. Each message costs one engine request (shown
under the model). Conversations are kept in `.egm-office/runs/<action>/help/`, linked from the
journal. There is no button when the action is driven from the chat. In the demo the replies
are written in advance and cost nothing.

**Ask someone's opinion:** when the question is for someone else (a technology choice for the
architect, for example), this button prepares a one to two page Markdown document to send them.
Say who it is for and which points to settle if needed, pick the model, then **Prepare the document**. A
read-only agent writes the context, what each option means and what is not known; EGM Office puts
in the question and its options word for word, removes excerpts that are not in their file, lists
the sources it cannot find and names the documents missing from the shared repository. After a review step, or
when you name points ("the major points"), the document states each finding, what the reviewer
recommends and the possible answers, with a decision to fill in for each. When the model's answer is
incomplete, no document is created and a message suggests trying again or picking another model.
These checks do not see everything, a point left out for example: **read the document before sending it**, it may hold internal
information. **Copy** puts it on the clipboard; the file is in
`.egm-office/runs/<action>/opinions/`. EGM Office sends nothing itself.

The reply may take days: stop the action, then **Resume** brings back the question, and the same
button the document. If a project document changed meanwhile, the elephant asks again: worded
differently, its question does not find the prepared document, which stays in `opinions/`. The **Opinions asked**
block, under the goldfish, lists every document prepared in the action, even for a past question.

Opened in EGM Office, one of these documents ends with a form: decision, why, name and date. What
you type is saved in the file when you leave the box; a file filled in the editor, or by someone
else, shows there too. **Use in my answer** puts the decisions into the answer box for the elephant,
unsent.

In this form, **Edit** and **Delete** act on a question and on the text that explains it higher in
the document; **Add a question** writes a new one. The other questions keep their numbers. An answer
already given stays when its question is edited, and goes with it when it is deleted.

On a document prepared by Willy, **Add information** writes an "Added information" section just
before "Your answer", for what the document does not say. It stays apart from Willy's text, whose excerpts are
checked word for word. Empty it to remove it.

The block is there as soon as an action is shown, even a finished one. **Add a document…** takes a
Markdown file from wherever it is (the reply a colleague sent back, or a questionnaire written
beforehand) and keeps a copy in `opinions/`, beside the others. If it has no question to fill in (no
"Your decision"… label), its text is shown and questions can be added to it. **New questionnaire…**
creates an empty one: you first write its context (in Markdown, left empty if not needed), then its
questions. **Edit the context**, under the title, brings you back to it. **✕** puts a document in
the system's trash.

A reply that came as a message, without the document, is pasted under **When the reply arrives**.
Paste the reply with its author's name; **Use in my answer** puts both into
the answer box, unsent, asking the elephant to record who gave this opinion and why. Each
document costs one engine request; a more capable model gives a more useful document.

**Initialize a project:** launch an action or the initialization command. If no folder is
open, EGM Office asks to open one. It then offers to install EGM for the project or for
all projects, and asks for the engine (see **Choosing an engine**). A release VSIX carries the
installer and EGM at the pinned revision: with Python 3.10 or later on the machine, nothing is
downloaded and the install works **offline**. Without a compatible Python, the latest release's
script runs instead and downloads the archive (and a portable Python on Windows).

When a goldfish leaves, it places an envelope on its desk until the report is read.
Select the goldfish, desk, speech bubble, or name to open the report. **Previous reports**
shows reports from earlier waves. The **Elephant** block lists the documents the elephant
wrote and, for a draft, the document it starts from, marked **start** and read-only (no
comments). The document a review reads (or a resolve corrects) comes first, marked **target**,
read-only in the office as well: to edit it, **file** opens it in the editor. Below, **Earlier documents** lists what the last 10 actions wrote and the project's
design documents (`docs/designs/`), with the action and date: unfolded when an action starts,
to read what came before. They open read-only. While the elephant waits for your answer, its question is recalled in a box that
stays at the top of its document, even when you scroll, so you read it knowing what it asks
and can answer with comments. **Answer**
closes the document and goes to the question. Ctrl+F searches the document being read
(the rest of the panel is hidden while you read). **Refresh** reads the file again
after a change saved in the editor, at the same place. The contents lists its titles
(`#`) and subtitles (`##`): a click goes there, and the title being read is highlighted (from two
titles on). On a wide panel it stays open on the right and follows the reading; on a narrow one
it folds into the "Contents" button.

### Comments for the Elephant

In one of the elephant's documents shown in the office (not in the goldfish's reports,
which stay read-only), select one or more lines. A **💬 Comment**
bubble appears. Comments are saved as `<!-- ... -->` HTML comments below the selected
lines. The elephant reads them in a later step. Comments appear in green with **Edit** and
**Delete** actions.

The elephant's questions appear to the right of the animation, or below it on a narrow
panel. A click on an option selects it (in blue; the default one is selected at first), and
a click on the selected option sends it, so that no answer leaves by mistake. A free-text
field accompanies suggested choices: once filled, it goes with the option you send as a
detail (the options then show "+ your text"), or alone with **Send my
text only**, which replaces **Answer** while the field is not empty. Ctrl+Enter sends the text
alone only for a question without options. The **My answer is in comments**
link directs the elephant to comments left in the latest document it wrote; it only shows
once such a document exists. A long question enlarges its frame by itself, shortening the journal
below it. The enlarge icon (top right of the question) hides the animation
(a small status icon replaces it; with no theme, it is already there) and folds the Elephant, Goldfish, and Journal blocks, so the
question takes the whole upper part of the panel, the Elephant's documents staying clickable
under the icon; the reduce icon (or a click on a block's
title) shows them again, and the choice
is kept for the next questions. The same icon enlarges the box where you type a brainstorm's
idea (or another action's text). While you type it, the previous action's documents, Goldfish,
journal, frieze and state are put aside; Cancel brings them back. There, the bar between the question and the answer sets the
height of the answer box (drag it, or use the up and down arrows; double-click for the
automatic height), also kept.

The EGM Office interface—desk, log, help, choices, and notifications—is available in
English and French. `egmOffice.uiLanguage` selects it and defaults to the VS Code display
language, or English when it is neither. `egmOffice.language` separately controls the language of elephant
responses and deliverables.

The `egmOffice.theme` setting changes the room: `classic`, `modern` (a bright open-plan
office) or `dim` (a dark office in soft colours that rests the eyes). `random` (the default)
chooses a theme for each office window. `none` removes the animated room and shows compact status lists and icons (Willy with a "?" while he helps you).

**The theme pack.** The other rooms (forest, spaceship, medieval fantasy, under the sea,
pirate ship, construction site, mountain, Far West, and a dozen more) come with the
[EGM Office theme pack](https://github.com/bastlam/egm-office-theme_pack), a separate extension. While it is not installed,
**More themes…** at the bottom of **Change the office theme** downloads it from its latest
release, checks the VSIX against the release's `SHA256SUMS`, installs it and opens the list
again with its rooms. Once installed, the list looks up its latest release and offers
**Update the theme pack** when a newer version exists. A setting that still names a moved room
(`forest`, `pirate`…) draws the pack's when it is installed; otherwise the office picks a room
at random and offers, once, to install the pack.

The **EGM Office: Change the office theme** command (palette) offers No theme, Random,
the three offices, and the rooms of installed extensions, and applies the choice at once to the office; picking Random again draws
another room than the one shown. The choice is saved in the `egmOffice.theme` setting (in
the workspace if it is already set there, otherwise in the user settings). The faint dice in
the top-left corner of the scene also draws another room, for this panel only: the setting
stays.

**Drawing.** The `egmOffice.renderer` setting, also under the office's gear, is
`vector` (**Vector**, the default) or `pixel` (**Pixel art**). Vector draws the three offices
(`classic`, `modern`, `dim`) with smooth shapes, sharp at any size. The characters, their clothes,
their moves and the clicks are the same. A theme of another extension (the theme pack, a company
theme) is drawn in vector when it brings a vector version; any other theme, picked or drawn by
Random, stays in pixel art.

**Company themes.** Another VS Code extension can bring rooms of its own, in a company's colours
for instance. Installing it changes nothing by itself: its themes join the **Change the office
theme** command, under "Themes from extensions", with the extension that brings them, and
Random can draw them too. Picking one sets `egmOffice.theme` to **Theme from an extension**
(`extension`) and `egmOffice.extensionTheme` to `<extension id>/<theme>`. Several theme
extensions can be installed together. If the chosen theme's extension is uninstalled, the
office picks a room at random and says so once. To create one:
[`office/media/themes/COMPANY-THEMES.md`](office/media/themes/COMPANY-THEMES.md).

The theme applies immediately to an open office. Character clothing, desk reports, and
stage movements follow the selected theme.

Working files—prompts, goldfish responses, and logs—go into `.egm-office/` at the project
root, which keeps itself out of git (it holds its own `.gitignore`) unless you share it (below). EGM deliverables are written to the project
as in chat mode.

A line at the bottom of the panel totals what the action consumed, as the engine's
CLI reports it: tokens (input and output), plus premium requests and AI credits with Copilot
CLI, or an estimated cost in dollars with Claude Code. Its tooltip details the elephant and
the goldfish (including the share served from the cache). With Claude Code, the line also
shows the account limit (5-hour, weekly) when it is nearly reached (orange) or reached (red),
with the reset time in the tooltip, and only while an action runs: once it ends, or on a
resume until Claude Code reports it again, it is no longer current. Copilot's monthly quota and Codex's limits are not given
by their CLI: see `/usage` in Copilot CLI or your account settings. Willy's help is not
counted.

Closing the office tab does not stop the action. Reopening it restores the log, goldfish,
envelopes, and pending approval.

The enlarge icon beside **Export** shows the journal over the whole panel; it keeps following
the action. The reduce icon or Escape puts it back, and it goes back by itself when a question,
a command to allow or a new action's text waits for you.

**Export**, at the top right of the journal (or the command **EGM Office: Export the journal of
the action shown**), saves the action's journal as a Markdown file where you choose (by default
`journal.md` in the action's folder): the elephant's turns, questions and answers, goldfish and
their reports, documents written and consumption, with links to the files. If VS Code still
holds the agents' live activity ("see what it is doing"), it closes the file, by elephant turn
and by goldfish; it is missing from an export made after a restart. To keep it in git,
save it outside `.egm-office/`.

**Passing on an action when something went wrong:** the command **EGM Office: Archive an action
(zip) for analysis** gathers in a zip the action's folder (journal, elephant turns, questions and
answers, goldfish reports, commands asked), the useful versions and, if you choose so, the documents
written. The notification settings, which hold keys, are left out. Nothing is sent: **read the
archive before passing it on**, it holds excerpts of the project and paths of your machine.

**The elephant at work**: in its turn, its bubble in the office shows what it is doing, from
that same live activity: a magnifying glass when it reads or searches (it holds a sheet up), a
pencil when it writes (a sheet more on the pile on its desk), a small screen for a command, a
globe for the web, dots when it thinks. Each posture lasts a few seconds at least; hovering over
it shows the file or command at hand. Once it has worked a while (at random, between 30 seconds
and 2 minutes), Willy brings it a coffee, which steams on its desk. The elephant drinks it a
little later, at a random moment, and the cup is gone; Willy brings another one after another
while of work. Goldfish at work show what they are doing too, in the bubble over their desk: a
magnifying glass when they read or search, a globe for the web, dots when they think. Hovering
over a goldfish shows the file or address at hand.

**Live activity**: the line “The elephant is thinking (turn N)…” in the journal unfolds, like a
turn's summary, and “see” beside a goldfish in its list unfolds a block under it. They show what
it is actually doing, as it happens: its
thoughts when the model shows them (some give only a summary, others nothing), the files read
or written, searches and commands, their results (folded) and its messages. EGM Office saves
none of it: it stays in memory while VS Code is open, and does not exist for the turns played
before an action was resumed.

**Resolve with the elephant that wrote the document**: a Resolve action asks for the report
(files whose name says so: `report`, `review`, `goldfish`, `findings`…), then the document to
fix. When an earlier action wrote that document (a draft, a review that edited it, a resolve),
EGM Office offers to **continue with that action's elephant**: the resolve is a new action, with
its own journal and deliverables, but the elephant picks up the session that wrote the document
and remembers its choices. The author (draft, resolve) comes first; **New elephant** starts
without that context. The engine must be the same as the earlier action's: its session exists
in that engine only.

**How to start**: in a project where no action has run yet, the office shows EGM's usual path
step by step (brainstorm, draft, review, resolve, approval by a person, drift report), with two
buttons to start (**Start with a brainstorm**, **I already have a document: have it reviewed**)
and a link to the demo, which uses nothing. As with « What next? », a button prepares the action
without starting it. **Later** hides the screen; it comes back at the next opening as long as the
project has no action.

Under it, in place of the blocks still empty (elephant, goldfish, journal), the **Settings** block
lets you choose the interface language, the working language, the office theme (the same list as
**EGM Office: Change the office theme**, with **More themes…** when the theme pack is not
installed) and the text size. The **Notify me when the elephant asks a question** box turns system
notifications on or off (setting `egmOffice.notifications.system`, which also covers a command to
approve and the end of an action). Each choice applies at once and is saved in VS Code's settings: for
all your projects, or in the workspace when it already sets that setting. The working language
applies to the next actions: the one in progress, or a resumed one, keeps its own; keep the same
from the brainstorm to the resolution of a study. **All EGM Office settings…** opens the others. The **gear**, to the right of **Help**, opens the same block at any
time; a click elsewhere or <kbd>Esc</kbd> closes it.

**Sharing actions in Git:** in a git project, the box **Share this project's EGM actions in Git**
(gear, off by default) lets `.egm-office/` be committed, to resume an action on another machine or
hand it to a colleague. EGM Office only changes the `.gitignore` files: you commit, preferably an
action that is paused or finished. The choice is kept in `.egm-office/.gitignore`, so it goes with
the repository, and an EGM update respects it.

- Anyone with access to the repository can read the questions, answers, exchanges with Willy,
  opinions received and reports, and paths of your machine.
- Elsewhere, **Resume** finds the project's documents and reports. The agent's conversation, kept by
  its CLI, stays on the first machine: the elephant starts again from the history and reads the
  documents, with a less complete context. The same engine is needed, installed and signed in.
- Commands allowed "for this action" are not shared: each person gives their own.
- Do not resume the same action from two machines at once: its files would conflict.
- Unticking the box does not take out of git what is already there; EGM Office gives the command.

Rarer settings, in VS Code's settings: `egmOffice.fontSize` (the same text size, 9 to 24 px),
`egmOffice.maxParallel` (goldfish working at the same time, 8 by default), and
`egmOffice.copilotPath`, `egmOffice.claudePath`, `egmOffice.codexPath` (the path of an engine's
CLI when it is not found). The CLI paths, `egmOffice.elephantCommands` and the Apprise settings are
set in your user settings (or the remote machine's): VS Code ignores a project's, which could
otherwise choose the program run.

**Getting out of EGM Lite reviews**: EGM Lite only approves the checklist (before
implementing) or the code (after) on a review with no finding at all, and a fresh goldfish
nearly always finds something. From the second review on, when no blocker (P0) is left, the
elephant also offers, never as the default: fix only the P0/P1 findings and contest the P2/P3
ones as they stand (their rationale goes into `egm_lite_checklist.md`), then go on as after an
approval. Nothing is applied unless you pick it.

**Where the process stands**: for a brainstorm, a draft, a review or a resolve, a frieze in the
top bar shows EGM's usual path: Brainstorm, Draft, Review, Resolve. Steps done in an earlier EGM
Office action are ticked: the brief the draft started from, the draft that wrote the reviewed
document, the review that wrote the report being resolved. A click on a step opens its document, when it is in the project.
A step done elsewhere (in the chat, by hand) is dashed. During a review, dots and the stage's
name ("Review 7/9", "Critical review") show where it is. Once the action is over, it names the
next step, which the « What next? » card prepares. The other workflows (EGM Lite, bootstrap,
drift report) have no frieze. On a narrow panel, only the current step keeps its name.

**What next?**: when an action finishes (neither stopped nor paused), a « What next? » card
appears next to the office. It follows EGM's « What to Run Next » table: first read what the
action wrote, then the usual next step. After a brainstorm, draft the design from the brief.
After a draft saved in `docs/designs/`, have the goldfish review it. After a review, resolve its
findings (or resume it if it stopped before its last stage). After a resolve, the card reminds
you that a person must approve the design before it is implemented; after a review whose findings
were resolved on the way, it goes straight to this. If the design was corrected after the goldfish
last read it, it first offers to **have the corrected plan read again**: a review of the
implementation plan alone, where the goldfish also check that every goal, journey and file belongs
to a step. After this second reading, a new correction gives a reminder, with
a secondary button to have it read once more. **Copy a prompt to
implement…** puts on the clipboard a prompt to paste in your coding agent's chat: check the
environment before coding, point out what the plan forgot to put in a step, ask
whether you have anything to add (language of the code, of the comments…), depart from the
document (library, technique, feature) only with your agreement, follow the plan's order without
stopping in the middle of a step, except for a question, and finish with a compliance table; **See the prompt** shows
it in the card before you copy it. The card then offers to
compare the document with the code once implemented. After EGM Lite, when its checklist still has tasks to
do, the card offers to read it, then to implement it: a new EGM Lite action with « exec »
already written. An action button starts nothing: it prepares the
action with its documents already chosen, and you still pick the models and the language as
usual. As with the elephant's questions, a click selects a button (in blue; the
suggested step at first) and a click on the selected button confirms it.
**Later** closes the card; it comes back when the office shows a finished action again.

**File and folder paths in the text:** to point a brainstorm (an answer to the elephant, or a
question to Willy) to reference files or folders, right-click in the text box › **Attach
files…** or **Attach folders…** (picker, anywhere on the disk), or right-click files or folders
in VS Code's explorer, or a tab › **Add the path to EGM Office**: their absolute paths go in at
the cursor. Dragging a file onto the office does not work: VS Code does
not let a drag reach it.

Paused, stopped, or interrupted actions can be resumed with **EGM Office: Resume an EGM
action**. The lead continues in the same Copilot session with the same models and language.
A **finished** action (a completed brainstorm, say) can be resumed too: EGM Office then asks
whether to **only look at it** (journal, goldfish and documents shown again, office asleep,
nothing runs, no request) or to **complete it** (the elephant picks up its session with your
message, as an ordinary resume). After **complete it**, **Undo the resume** brings back the
finished action as it was (journal, state, goldfish reports): on the notification at the end of
the resume, a stop included, or in the **Resume** list. Opinions asked for stay as
they are, with what you wrote in them since. The elephant is stopped if still at work;
documents it changed meanwhile stay as they are (git can restore them), and its session remembers
the resume. When the resume ends on its own, only its end notification offers the undo.
If the action stopped on an elephant question (VS Code reloaded, or **Stop** during the
question) and no project document changed since, the question is shown again as it was, with
no resume message: your answer is the elephant's next turn on its session, as if nothing had
stopped, so resuming costs no request. `<!-- -->` comments added meanwhile to the
elephant's documents do not count as a change: the question comes back, and **My answer is in
comments** tells the elephant to read them. If a document changed otherwise, the usual resume
applies (the elephant re-reads it and asks again, which costs one turn). If the action
stopped after your answer, while the elephant was working on it, resuming starts its turn
again (it thinks, as expected) and gives it that answer again, so it is not lost.

### From Copilot Chat

EGM Office has no chat tools: drive it from its office or the Command Palette. Installed with
or without EGM Office, the chat `egm` agent (`/egm-review`…) stays the elephant in the chat and
runs its goldfish through its native subagents; it does not go through the office. An earlier
installation that added the `egm-office` skill removes it at the next update.

### Choosing an Engine

EGM Office supports GitHub Copilot CLI (default), Claude Code, and Codex CLI:
`egmOffice.engine` accepts `copilot`, `claude`, or `codex`. The installer also accepts
`--office-engine`.

```powershell
.\install.ps1 --scope project --project "C:\Projects\my-project" --office-engine claude
```

The setting is stored in `.vscode/settings.json` for project scope or VS Code user settings
for user scope. Reinstalling without `--office-engine` preserves the existing setting.

When EGM Office installs EGM in a project (the offer on opening it, or **EGM Office:
Initialize a project**), it also asks for the engine, after the scope: a list shows
whether each one is installed on this machine, with the current one selected, and the
choice is saved for the project or for the user, following the scope.

Later, the **EGM Office: Change the engine** command (same list) or VS Code settings
(**EGM Office › Engine**) change it. The change affects the next action; resuming an
action keeps the engine that started it.

**Model actually used.** An alias (`opus`, `sonnet`…) or `auto` lets the engine pick the
version. As soon as the engine names it, the journal writes it ("Elephant's model:
claude-opus-5-5 (asked: opus)", likewise for the goldfish) and the header shows it after the
alias (`opus → claude-opus-5-5`). The next model choice recalls, for each alias, the version
seen at the last launch: a hint only, as the alias may have moved on since. To pin a version: with Claude Code, the list also offers the full names already seen
(`claude-opus-5-5`, "Version seen behind opus"); otherwise type the full name with "Other…", as
`claude-<family>-<version>` ("Opus 5.5" is not understood).

### Claude Code Engine

EGM Office can run the elephant and goldfish with
[Claude Code](https://docs.claude.com/en/docs/claude-code/overview).

- **Prerequisites:** Claude Code must be installed and logged in. EGM Office looks for
  `claude` in `PATH`, `~/.local/bin/claude`, and the Claude Code VS Code extension binary.
- **Models:** `auto` or a Claude model name for the elephant and goldfish.
- **Elephant commands** (`egmOffice.elephantCommands`, `ask` by default): as with Copilot
  CLI, the elephant keeps its terminal, but **every command waits for your approval**. The "The elephant wants to run
  a command" box shows it as it will run, with its reason; "Allow" runs it, "Refuse" stops it
  (optionally with a word on what to do instead). "Always allow for this action" runs it and
  every later command of the action (resume included) without asking; each one still shows
  in the journal. Nothing runs without an answer; a command
  still waiting when the action stops is refused. Reading and writing files needs no
  approval. With `never`, the elephant has no terminal and asks you to run commands.
- **Isolation:** the elephant runs with `claude -p`, with subagent, skill and plugin access
  removed; its only MCP server is the approval one (none, and no terminal, with `never`).
  Goldfish run as new read-only processes without a terminal.
- **Resume:** resumed actions keep their original engine.

### Codex CLI Engine (Experimental)

With `egmOffice.engine = "codex"`, the elephant and goldfish run with
[Codex CLI](https://developers.openai.com/codex/cli) using `codex exec`.

- **Prerequisites:** Codex CLI must be installed and configured for a ChatGPT account,
  an API key, or a local provider such as LM Studio or Ollama.
- **Models:** `auto` or a model name passed with `-m`.
- **Isolation:** goldfish run in read-only, ephemeral sessions. The elephant runs in a
  workspace-write sandbox that is restricted to the project and has no network access.
- **Elephant commands** (`egmOffice.elephantCommands`, `ask` by default): as with the other
  engines, **every command waits for your approval** in the "The elephant wants to run a
  command" box ("Allow", "Refuse" with an optional word, "Always allow for this action").
  As `codex exec` cannot ask anything, the elephant then runs through `codex app-server`
  (experimental in Codex, version 0.175 or later), on the same thread, resume included, even
  for an action started with `codex exec`. Codex runs the reading
  commands it deems safe (`cat`, `ls`, `grep`…) by itself, without asking, even on files outside the
  project. Of those it submits, EGM Office only accepts without you a plain read, alone and
  unambiguous, of project or EGM package files; edits inside the project run without approval too,
  except in `.git`, `.vscode`, `.idea`, `.codex`, `.claude`, `.husky` and `.mcp.json`. On
  Windows, where Codex recognises no command run through `cmd.exe` or PowerShell, a lone `type`, `Get-Content`, `dir`, `ls`,
  `findstr` or `rg` (no `&`, `|`, redirection, variable, parenthesis or `~`)
  on such files runs without approval
  as well. Reads that also search subfolders (`dir /s`, `-Recurse`) are asked: they may follow a
  link out of the project. **The workspace-write sandbox does not protect you from what you allow**:
  when it blocks an allowed command (a write outside the project, the network…), Codex runs it again
  without the sandbox, without asking before its version 0.179; since then it asks again, and the
  box says so. An allowed file change is retried that way in all these versions. A refusal
  lets Codex go on with its turn, and your reason is passed to it. Without a usable
  app-server, or with `never`, the elephant stays on `codex exec`.
- **Terminal limit:** Codex reads files through its terminal, so terminal access cannot
  be completely removed. With `never` (or without app-server), it is instructed to use it only
  for reading and to defer testing and Git commands to the user.
- **Windows:** Codex uses an unelevated sandbox. EGM Office excludes Microsoft Store
  `WindowsApps\pwsh.exe` from Codex's `PATH`; Codex CLI 0.175 still uses that alias, which
  cannot start in the sandbox, so when it exists the elephant and goldfish are told to run
  their commands with `cmd.exe`.
- **Local models:** `openai/gpt-oss-20b` in LM Studio runs the engine but follows EGM
  inconsistently, which suits installation checks, not real reviews. A model served by Strata
  (`qwen4-35b-a3b-compact`) ran a full brainstorm: see [Local Model](#local-model-strata-qwen4)
  below.

#### Local Model (Strata, Qwen4…)

EGM Office can run on a local model served by an OpenAI-compatible API, for example
Strata with `qwen4-35b-a3b-compact`, through the **Codex CLI** engine.
Tried with Codex CLI 0.177 on Windows: a full brainstorm (questions, a wave of 7 goldfish,
synthesis, brief).

1. **The model's catalog.** Codex only gives its file-writing tool (`apply_patch`) to models
   it knows. Without it, the elephant wears itself out writing files through commands.
   Generate an entry for your model from the catalog bundled with your Codex (again after
   each Codex update). On Windows (PowerShell):

   ```powershell
   $model = 'qwen4-35b-a3b-compact'
   [Console]::OutputEncoding = [Text.Encoding]::UTF8
   $catalog = codex debug models --bundled | ConvertFrom-Json
   $entry = $catalog.models | Where-Object { $_.slug -eq 'gpt-5.5' } | Select-Object -First 1
   if (-not $entry) { $entry = $catalog.models[0] }
   $entry.slug = $model
   $entry.display_name = "$model (local)"
   $entry.description = 'Local model'
   $entry.apply_patch_tool_type = 'freeform'
   $entry.priority = 99
   $entry.additional_speed_tiers = @()
   $entry.service_tiers = @()
   $entry.upgrade = $null
   $entry.availability_nux = $null
   $entry.model_messages = $null
   [IO.File]::WriteAllText("$HOME\.codex\local-models.json", (@{ models = @($entry) } | ConvertTo-Json -Depth 50))
   ```

   On macOS or Linux:

   ```bash
   codex debug models --bundled | python3 -c "import json,sys; m='qwen4-35b-a3b-compact'; c=json.load(sys.stdin)['models']; e=next((x for x in c if x['slug']=='gpt-5.5'),c[0]); e.update(slug=m,display_name=m+' (local)',description='Local model',apply_patch_tool_type='freeform',priority=99,additional_speed_tiers=[],service_tiers=[],upgrade=None,availability_nux=None,model_messages=None); json.dump({'models':[e]},open(sys.argv[1],'w',encoding='utf-8'))" ~/.codex/local-models.json
   ```

2. **Codex's configuration** (`~/.codex/config.toml`):

   ```toml
   model_provider = "strata"
   model = "qwen4-35b-a3b-compact"
   model_catalog_json = 'C:\Users\<you>\.codex\local-models.json'   # ~/.codex/local-models.json on macOS/Linux
   
   [model_providers.strata]
   name = "Strata"
   base_url = "http://127.0.0.1:47831/v1"   # your server's address
   env_key = "STRATA_API_KEY"
   wire_api = "responses"
   ```

   `wire_api = "responses"` needs a server that accepts `/v1/responses` (Strata does).
   Note: this catalog **replaces** Codex's OpenAI models; comment out `model_catalog_json` to
   get them back.

3. **The server's key**, in an environment variable (never in the file), then restart
   VS Code:

   ```powershell
   [Environment]::SetEnvironmentVariable('STRATA_API_KEY', '<your key>', 'User')
   ```

4. **In VS Code**: `"egmOffice.engine": "codex"` (or **EGM Office: Change the engine**), then
   the `auto` model for the elephant and the goldfish when you start an action.

The model must handle tool calls and a large context (at least 64k tokens loaded). On
Windows, Codex often tries the Microsoft Store's PowerShell first, which its sandbox refuses;
the model goes on with `cmd`. A local model can be slow: a goldfish stopped with « timeout »
went over `egmOffice.goldfishTimeoutMinutes` (25 minutes by default); raise that setting, for
example to 60.

## Installed Files

| Scope | EGM content | Skills | VS Code agents |
| --- | --- | --- | --- |
| Project | `.github/egm-copilot/runtime/` | `.github/skills/egm-*/` | `.github/agents/egm*.agent.md` |
| User | `~/.copilot/egm-copilot/runtime/` | `~/.copilot/skills/egm-*/` | `~/.copilot/agents/egm*.agent.md` |

`~` is the personal home directory (`%USERPROFILE%` on Windows). The recent VS Code Copilot
harness uses these native directories. The legacy VS Code Local harness is obsolete.

In SSH, WSL, or a container, prefer project scope and install inside the workspace
environment. Selecting an EGM Office engine (or passing `--office-engine`) writes
`egmOffice.engine` to VS Code's project or user `settings.json`. The installer does not
modify `AGENTS.md` or existing Copilot instructions.

The runtime contains `skills/`, `agents/`, `resources/`, `docs/`, `assets/`, upstream
Copilot profiles, `plugin.json`, `README.md`, and `LICENSE`.

## Version, Updates, and Removal

The download is pinned to EGM commit
`95a088f4348798a1e0053d026d27d9b4b81ec613` (tag `v0.2.0`), not the upstream `main`
branch. Git verifies the downloaded commit, and the local manifest records the revision
and SHA-256 fingerprints. The pinned SHA is not an editor signature.

```bash
python3 -m egm_copilot install --scope project --project "/path/to/my-project" --revision <40_CHARACTER_SHA>
python3 -m egm_copilot status --scope project --project "/path/to/my-project"
python3 -m egm_copilot uninstall --scope project --project "/path/to/my-project"
```

On Windows, replace `python3` with `py -3`. Reinstalling updates managed files without
touched unrelated files. A preexisting unmanaged file or modified managed file causes
installation to stop before writes or deletions. Move or restore the conflicting file
before retrying. There is no forced-overwrite option.

`status` reports modified or missing managed files. It exits with code 1 when managed
files are modified or missing.

`uninstall --with-office` also removes the extension. If VS Code fails after the EGM files
are removed, run the same command again: when the manifest is missing, it only removes the extension.

For offline installation from a complete, trusted copy of EGM:

```bash
bash ./install.sh --project "/path/to/my-project" --source "/path/to/elephant-goldfish-model"
```

This copy is marked `local-unverified`; the package does not claim to verify its commit or
origin. Installer scripts from the source are not executed.

### Tracking upstream EGM (maintainers)

```bash
python3 -m egm_copilot.upstream --target latest
```

Exit code 0 means the pinned revision is current; code 10 means a newer revision is
available. The report identifies skills or personas added or removed, document-format
changes, upstream files used by the adapter and EGM Office, and Office actions to add.
`--json` prints the report as JSON or, when EGM is already current, an object
containing `target`, `sha`, and `update_available: false`.

The maintainer procedure is documented in
[`egm-upstream-update`](.claude/skills/egm-upstream-update/SKILL.md).
The GitHub **EGM upstream check** action runs this comparison every Monday and opens an
issue for a new upstream version.

## UTF-8 Encoding

Documentation and generated text files use UTF-8 without a BOM. French deliverables,
filenames, paths, and JSON manifests preserve accents. EGM resources are copied byte for
byte without converting their original encoding.

The `.editorconfig` file requests UTF-8 in compatible editors. Git keeps LF line endings
for Bash scripts and CRLF line endings for PowerShell scripts.

## Python Distribution

The scripts run without pip installation. The project can also be installed in a virtual
environment and distributed as a wheel:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/egm-copilot install --scope user
```

On Windows, virtual-environment executables are in `.venv\Scripts\`.

```bash
python -m pip install build
python -m build
```

The wheel contains the installer, not EGM. A network or `--source` is still required.

## Verification and Limitations

```bash
python3 -m unittest discover -s tests -v
bash -n install.sh
```

CI runs tests on Linux and Windows, validates the available launcher, and builds a wheel
and source archive. Tests use temporary directories and do not call models or personal
settings.

After installation, open `Chat: Open Customizations` and verify the eight skills and nine
agent profiles, then run a small workflow. Reviewers are hidden from the main picker and
available only as subagents. Verify that exposed tools are limited to read and search.

A fresh context does not exclude project or user instructions and is not a file sandbox.
Instruction exclusion and effective isolation are not guaranteed. EGM workflows and reviews
do not replace tests or human approval.

EGM is distributed upstream under Apache-2.0. See the
[VS Code documentation](https://code.visualstudio.com/docs/copilot/customization/custom-agents),
[agent skills documentation](https://code.visualstudio.com/docs/copilot/customization/agent-skills),
and the [upstream adapter limitations](https://github.com/google/elephant-goldfish-model/blob/95a088f4348798a1e0053d026d27d9b4b81ec613/docs/copilot.md).

## License

This project—the `egm-copilot` installer and EGM Office extension—is distributed under
[Apache License 2.0](LICENSE); see [NOTICE](NOTICE) too. EGM, included in release archives,
is distributed upstream under the same license with its own `LICENSE` file.
