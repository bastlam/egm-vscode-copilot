// EGM Office: VS Code side. Commands, action and model pickers, bridge between the engine and the panel.
'use strict';
const vscode = require('vscode');
const fs = require('node:fs');
const os = require('node:os');
const { execFile } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { readHistory, namedDocuments, opinionDocuments, saveReceivedOpinion, addOpinion, relativize, restoreMessages, isFinished, saveBeforeResume, canUndoResume, undoResume, beforeResumeStamp, dropBeforeResume } = require('./restore.cjs');
const { nextSteps, planState, wroteSinceGoldfish, rereadArgs } = require('./next.cjs');
const { flowSteps } = require('./flow.cjs');
const { createJournal } = require('./journal.cjs');
const { transcriptMarkdown, helpFiles } = require('./transcript.cjs');
const { sharedState, setShared, stillIgnored, alreadyTracked } = require('./share.cjs');
const { zip, archiveEntries, runDocuments } = require('./archive.cjs');
const i18n = require('./media/i18n.js');

/** Interface language: egmOffice.uiLanguage, or VS Code's when it is "auto". */
function uiLanguage() {
  return i18n.resolveLanguage(vscode.workspace.getConfiguration('egmOffice').get('uiLanguage', 'auto'), vscode.env?.language);
}

/** Translator of the interface language: tr()(key, vars), tr().n(key, count, vars). */
function tr() {
  return i18n.translator(uiLanguage());
}

/** EGM workflows offered as actions; `target`: the argument is a document to pick. */
const ACTIONS = [
  { workflow: 'egm-brainstorm' },
  { workflow: 'egm-draft', optional: true },
  { workflow: 'egm-review', target: true },
  { workflow: 'egm-review-loop', target: true },
  { workflow: 'egm-resolve' },
  { workflow: 'egm-lite' },
  { workflow: 'egm-drift-report', target: true },
];

/** An action with its label, detail and prompt in the interface language. */
function actionText(action, t = tr()) {
  const key = (part) => t(`action.${action.workflow}.${part}`);
  return { ...action, label: key('label'), detail: key('detail'), prompt: key('prompt') };
}

/** Label of a workflow in the interface language (the workflow itself when it is not an action). */
function labelOf(workflow, t = tr()) {
  return ACTIONS.some((a) => a.workflow === workflow) ? t(`action.${workflow}.label`) : workflow;
}

let panel;
let current; // { run, pendingAnswer }
let enginePromise;

function engine(context) {
  enginePromise ??= import(pathToFileURL(path.join(context.extensionPath, 'engine', 'engine.ts')).href);
  return enginePromise;
}

const { findRuntime, runtimeFor, installedVersion, outdatedEgm, installTerminal, bundledInstaller } = require('./project.cjs');
const EGMMarkdown = require('./media/markdown.js');
const { REPORT_NAME } = require('./media/recognise.js');
const { findUpdate, findThemePack, findThemePackUpdate, downloadVerified, compareVersions } = require('./update.cjs');
const { THEME_PACK, discoverThemes, themeLabel, resolveTheme } = require('./themes.cjs');
const { fontSize, settingUpdates } = require('./settings.cjs');

const LAST_UPDATE_CHECK = 'egmOffice.lastUpdateCheck';
const SKIPPED_VERSION = 'egmOffice.skippedVersion';
/** The latest release's version, as the last check found it (shown in the panel's footer). */
const LATEST_RELEASE = 'egmOffice.latestRelease';

/** The footer's version: the running one, and a newer one when the last check found it. */
function versionMessage(context) {
  const version = context.extension.packageJSON.version;
  const latest = context.globalState.get(LATEST_RELEASE);
  return { type: 'version', version, update: latest && compareVersions(latest, version) > 0 ? latest : undefined };
}

/** Keeps what a check found, for the footer, and shows it in an open panel. */
async function rememberLatest(context, update) {
  await context.globalState.update(LATEST_RELEASE, update?.version);
  if (panelReady) panel?.webview.postMessage(versionMessage(context));
}

/**
 * Looks for a newer EGM Office in the latest GitHub release and offers to install it: the VSIX
 * is checked against the release's SHA256SUMS, installed with VS Code's own command, then the
 * window can be reloaded. At startup (`manual` false) it stays silent when up to date or offline,
 * and does not offer again a version the person chose to skip.
 */
async function checkForUpdate(context, { manual = false } = {}) {
  const t = tr();
  const installed = context.extension.packageJSON.version;
  let update;
  try {
    update = await findUpdate(installed);
  } catch (error) {
    if (manual) vscode.window.showErrorMessage(t('ext.updateFailed', { error: error.message }));
    return;
  }
  await rememberLatest(context, update);
  if (!update) {
    if (manual) vscode.window.showInformationMessage(t('ext.upToDate', { version: installed }));
    return;
  }
  if (!manual && context.globalState.get(SKIPPED_VERSION) === update.version) return;
  const install = t('ext.updateInstall');
  const notes = t('ext.updateNotes');
  const skip = t('ext.updateSkip');
  const choice = await vscode.window.showInformationMessage(
    t('ext.updateAvailable', { version: update.version, current: installed }), install, notes, ...(manual ? [] : [skip]),
  );
  if (choice === notes) vscode.env.openExternal(vscode.Uri.parse(update.notes));
  if (choice === skip) await context.globalState.update(SKIPPED_VERSION, update.version);
  if (choice !== install) return;
  await installUpdate(context, update);
}

/**
 * « Update » in the panel's footer: never during an action (installing would reload the window
 * under it), then the latest release is fetched again and installed without asking twice.
 */
async function updateFromPanel(context) {
  const t = tr();
  if (current && !current.finished) {
    vscode.window.showWarningMessage(t('ext.updateBusy'));
    return;
  }
  let update;
  try {
    update = await findUpdate(context.extension.packageJSON.version);
  } catch (error) {
    vscode.window.showErrorMessage(t('ext.updateFailed', { error: error.message }));
    return;
  }
  await rememberLatest(context, update);
  if (!update) {
    vscode.window.showInformationMessage(t('ext.upToDate', { version: context.extension.packageJSON.version }));
    return;
  }
  await installUpdate(context, update);
}

/** Downloads the release's VSIX, checks it, installs it, then offers to reload the window. */
async function installUpdate(context, update) {
  const t = tr();
  // A folder of its own (mkdtemp: unique, private on Linux and macOS), not a fixed name in the
  // shared temporary folder, where a planted link could redirect the write.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'egm-office-update-'));
  const file = path.join(dir, path.basename(update.name));
  try {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: t('ext.updateDownloading', { version: update.version }) },
      async () => {
        fs.writeFileSync(file, await downloadVerified(update));
        await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(file));
      },
    );
  } catch (error) {
    vscode.window.showErrorMessage(t('ext.updateFailed', { error: error.message }));
    return;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const reload = t('ext.updateReload');
  const busy = current && !current.finished;
  if (await vscode.window.showInformationMessage(t(busy ? 'ext.updatedBusy' : 'ext.updated', { version: update.version }), reload) === reload) {
    vscode.commands.executeCommand('workbench.action.reloadWindow');
  }
}

/** Folder whose EGM install is offered after the window reopens on it (see openProjectFolder). */
const PENDING_INIT = 'egmOffice.pendingInit';

/**
 * No folder open: offers to open one. Opening a folder reloads the window, so the folder is kept
 * and the next step (installing EGM there if needed) is offered once it has reopened.
 */
async function openProjectFolder(context) {
  const t = tr();
  const open = t('ext.openFolder');
  if (await vscode.window.showWarningMessage(t('ext.noFolder'), open) !== open) return;
  const picked = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: t('ext.openFolderLabel') });
  if (!picked?.[0]) return;
  await context.globalState.update(PENDING_INIT, picked[0].fsPath);
  await vscode.commands.executeCommand('vscode.openFolder', picked[0]);
}

/** Running installs, by runtime folder: one terminal and one wait each. */
const installing = new Set();

/**
 * EGM is installed neither for this project nor for the user: offers to install it, for this
 * project or for all the person's projects, with the release's script in a VS Code terminal (the
 * person sees what runs and answers its questions). Once the runtime appears, offers to start an
 * action. Returns without waiting for the install.
 */
async function offerEgmInstall(context, folder) {
  const t = tr();
  const project = t('ext.installProject');
  const user = t('ext.installUser');
  const choice = await vscode.window.showWarningMessage(t('ext.notInstalledOffer', { folder: path.basename(folder) }), project, user);
  if (!choice) return;
  const scope = choice === user ? 'user' : 'project';
  // The engine too, while the project is being set up: saved for the project or for the user.
  const engine = await pickEngine();
  if (!engine) return;
  await saveEngine(engine, scope === 'user' ? vscode.ConfigurationTarget.Global : vscode.ConfigurationTarget.Workspace);
  const target = runtimeFor(scope, folder);
  if (installing.has(target)) return;
  installing.add(target);
  // From the installer and EGM bundled in the extension when there are (offline), else the release.
  const { shellPath, shellArgs, isTransient } = installTerminal(scope, folder, process.platform, bundledInstaller(context.extensionPath));
  const terminal = vscode.window.createTerminal({ name: t('ext.installTerminal'), shellPath, shellArgs, cwd: folder, isTransient });
  terminal.show();
  // Wait for the runtime (at most 15 minutes), then offer to start an action.
  const started = Date.now();
  const timer = setInterval(async () => {
    const done = fs.existsSync(path.join(target, 'skills'));
    if (!done && Date.now() - started < 15 * 60 * 1000) return;
    clearInterval(timer);
    installing.delete(target);
    if (!done) return;
    const go = t('ext.installedStart');
    if (await vscode.window.showInformationMessage(t('ext.installed'), go) === go) start(context);
  }, 3000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

/** Projects whose outdated EGM was already offered for an update in this session. */
const egmUpdateOffered = new Set();
/** The « EGM x → EGM Office y » pairs the person chose not to be asked about again. */
const SKIPPED_EGM_UPDATE = 'egmOffice.skippedEgmUpdate';

/**
 * EGM installed for this project (or for the user) is older than EGM Office: offers, once per
 * session and project, to update it by rerunning the release's installer with the same scope, in
 * a VS Code terminal. Never waits for the answer (an action goes on whatever the person picks),
 * and runs nothing without their click. The installer refuses, without changing anything, an
 * install whose files were edited by hand; the terminal shows why.
 */
async function offerEgmUpdate(context, folder, runtime) {
  if (!folder || !runtime) return;
  const office = context.extension.packageJSON.version;
  const outdated = outdatedEgm(runtime, office, folder);
  if (!outdated) return;
  const pair = `${outdated.version}->${office}`;
  if (egmUpdateOffered.has(folder) || context.workspaceState.get(SKIPPED_EGM_UPDATE, []).includes(pair)) return;
  egmUpdateOffered.add(folder);
  const t = tr();
  const update = t('ext.egmUpdate');
  const later = t('ext.egmUpdateLater');
  const never = t('ext.egmUpdateSkip');
  const where = t(outdated.scope === 'user' ? 'ext.egmUpdateUser' : 'ext.egmUpdateProject');
  const choice = await vscode.window.showInformationMessage(
    t('ext.egmUpdateOffer', { version: outdated.version, office, where }), update, later, never,
  );
  if (choice === never) {
    const skipped = context.workspaceState.get(SKIPPED_EGM_UPDATE, []);
    await context.workspaceState.update(SKIPPED_EGM_UPDATE, [...skipped.filter((p) => p !== pair), pair]);
  }
  if (choice !== update) return;
  if (current && !current.finished) {
    // The installer rewrites the runtime an action is reading: ask again once it is over.
    egmUpdateOffered.delete(folder);
    vscode.window.showWarningMessage(t('ext.egmUpdateBusy'));
    return;
  }
  if (installing.has(runtime)) return;
  installing.add(runtime);
  const { shellPath, shellArgs, isTransient } = installTerminal(outdated.scope, folder, process.platform, bundledInstaller(context.extensionPath));
  const terminal = vscode.window.createTerminal({ name: t('ext.egmUpdateTerminal'), shellPath, shellArgs, cwd: folder, isTransient });
  terminal.show();
  // Wait for the manifest's new version (at most 15 minutes), then say so.
  const started = Date.now();
  const timer = setInterval(() => {
    const version = installedVersion(runtime);
    const done = version !== undefined && version !== outdated.version;
    if (!done && Date.now() - started < 15 * 60 * 1000) return;
    clearInterval(timer);
    installing.delete(runtime);
    if (done) vscode.window.showInformationMessage(t('ext.egmUpdated', { version }));
  }, 3000);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
}

/** The project folder with EGM installed, or undefined after offering what is missing. */
async function projectWithEgm(context) {
  const folder = await pickFolder(context);
  if (!folder) return undefined;
  const runtime = findRuntime(folder);
  if (runtime) {
    offerEgmUpdate(context, folder, runtime);
    return { folder, runtime };
  }
  offerEgmInstall(context, folder);
  return undefined;
}

/** « Initialize a project »: open a folder if none, then install EGM there if missing. */
async function initProject(context) {
  const folder = await pickFolder(context);
  if (!folder) return;
  const runtime = findRuntime(folder);
  if (runtime) {
    offerEgmUpdate(context, folder, runtime);
    const go = tr()('ext.installedStart');
    if (await vscode.window.showInformationMessage(tr()('ext.alreadyInstalled'), go) === go) start(context);
    return;
  }
  offerEgmInstall(context, folder);
}

async function pickFolder(context) {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 0) {
    await openProjectFolder(context);
    return undefined;
  }
  if (folders.length === 1) return folders[0].uri.fsPath;
  const picked = await vscode.window.showWorkspaceFolderPick({ placeHolder: tr()('ext.pickProject') });
  return picked?.uri.fsPath;
}

const { ENGINE_LABELS, setupOf, findEngineBinary } = require('./engines.cjs');

/** The agent CLI chosen in the settings: GitHub Copilot CLI (default), Claude Code or Codex CLI. */
function configuredEngine() {
  const engine = vscode.workspace.getConfiguration('egmOffice').get('engine', 'copilot');
  return engine === 'claude' || engine === 'codex' ? engine : 'copilot';
}

/** The egmOffice.<engine>Path setting. */
const enginePath = (engine) => vscode.workspace.getConfiguration('egmOffice').get(`${engine}Path`, engine);

/** Claude Code's binary bundled with the Claude Code for VS Code extension (anthropic.claude-code). */
function bundledClaude() {
  const extension = vscode.extensions?.getExtension?.('anthropic.claude-code');
  return extension ? [path.join(extension.extensionPath, 'resources', 'native-binary', process.platform === 'win32' ? 'claude.exe' : 'claude')] : [];
}

/** Where the engine's CLI is, or undefined (see engines.cjs). */
function detectEngine(engine) {
  return findEngineBinary(engine, enginePath(engine), { extra: engine === 'claude' ? bundledClaude() : [] });
}

/**
 * Claude Code executable: `egmOffice.claudePath` when set to something else than `claude`; else
 * `claude` on PATH, the native installer's ~/.local/bin, then the binary bundled with the
 * Claude Code for VS Code extension.
 */
function claudeBinary() {
  const configured = String(enginePath('claude') || '').trim() || 'claude';
  return configured !== 'claude' ? configured : detectEngine('claude');
}

/**
 * Codex CLI executable: `egmOffice.codexPath` when set to something else than `codex`; else
 * `codex` on PATH, then the native binary of a global npm install of @openai/codex. On Windows
 * npm only puts `codex.cmd` on PATH, which `spawn` (no shell) cannot start: the binary is used.
 */
function codexBinary() {
  const configured = String(enginePath('codex') || '').trim() || 'codex';
  return configured !== 'codex' ? configured : detectEngine('codex');
}

/**
 * Copilot CLI executable: `egmOffice.copilotPath` when set to something else than `copilot`; else
 * the one findEngineBinary finds, which passes over VS Code's own copilot launcher (bin/copilot-shim,
 * on PATH): the Goldfish cannot start through it. Else `copilot`, looked up on PATH by spawn.
 */
function copilotBinary() {
  const configured = String(enginePath('copilot') || '').trim() || 'copilot';
  return configured !== 'copilot' ? configured : detectEngine('copilot') ?? 'copilot';
}

/** Executable of the engine, or undefined (with an error shown) when Claude Code or Codex cannot be found. */
function engineBinary(engine) {
  if (engine === 'copilot') return copilotBinary();
  const bin = engine === 'codex' ? codexBinary() : claudeBinary();
  if (!bin) {
    vscode.window.showErrorMessage(tr()(engine === 'codex' ? 'ext.codexMissing' : 'ext.claudeMissing'));
  }
  return bin;
}

/**
 * After egmOffice.engine changed: when the new engine's CLI cannot be found, offers to install it
 * in a VS Code terminal (the person sees the command and its output), to read its docs, or to go
 * back to Copilot CLI. Signing in stays the person's step: the message after install says how.
 */
async function checkEngineAfterChange() {
  const engine = configuredEngine();
  if (detectEngine(engine)) return;
  const t = tr();
  const setup = setupOf(engine);
  const install = t('ext.engineInstall');
  const docs = t('ext.engineDocs');
  const back = t('ext.engineBack');
  const choice = await vscode.window.showWarningMessage(
    t('ext.engineMissing', { engine: ENGINE_LABELS[engine], command: setup.command }),
    install, docs, ...(engine === 'copilot' ? [] : [back]),
  );
  if (choice === install) {
    const terminal = vscode.window.createTerminal({ name: `EGM Office: ${ENGINE_LABELS[engine]}` });
    terminal.show();
    terminal.sendText(setup.command);
    vscode.window.showInformationMessage(t('ext.engineSignIn', { engine: ENGINE_LABELS[engine], signIn: t(`ext.signIn.${engine}`, { command: setup.signIn }) }));
  } else if (choice === docs) {
    vscode.env.openExternal(vscode.Uri.parse(setup.docs));
  } else if (choice === back) {
    // Where it was set: the workspace's setting wins over the user's.
    const inspected = vscode.workspace.getConfiguration('egmOffice').inspect('engine');
    const target = inspected?.workspaceFolderValue !== undefined ? vscode.ConfigurationTarget.WorkspaceFolder
      : inspected?.workspaceValue !== undefined ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
    await vscode.workspace.getConfiguration('egmOffice').update('engine', 'copilot', target);
  }
}

/** Claude Code model aliases, with their description key. */
const CLAUDE_MODELS = [
  { model: 'auto', key: 'model.claudeAuto' },
  { model: 'opus', key: 'model.claudeOpus' },
  { model: 'sonnet', key: 'model.claudeSonnet' },
  { model: 'haiku', key: 'model.claudeHaiku' },
];

/**
 * The model `model` (an alias such as opus, or auto) stood for at the last launch on `engine`, as
 * the CLI said (event `model`): a hint after the item, or '' when unknown or the same name.
 */
function seenModel(context, engine, model, t = tr()) {
  const seen = model ? context.globalState.get(`egmOffice.seenModel.${engine}.${model}`) : undefined;
  return typeof seen === 'string' && seen && seen !== model ? ` · ${t('model.seen', { model: seen })}` : '';
}

/**
 * The full Claude model names seen behind an alias or auto (event `model`, see seenModel), with
 * the aliases each stood for: offered in the choice, so a version is pinned without typing it.
 */
function seenClaudeIds(context) {
  const prefix = 'egmOffice.seenModel.claude.';
  const byId = new Map();
  for (const key of context.globalState.keys?.() ?? []) {
    if (!key.startsWith(prefix)) continue;
    const alias = key.slice(prefix.length);
    const id = context.globalState.get(key);
    if (typeof id !== 'string' || !id || id === alias) continue;
    byId.set(id, [...(byId.get(id) ?? []), alias]);
  }
  return [...byId].map(([id, aliases]) => ({ id, aliases })).sort((a, b) => b.id.localeCompare(a.id));
}

/** Last Claude Code model chosen in EGM Office (also used by @egm-office on this engine). */
function lastClaudeModel(context) {
  return context.globalState.get('egmOffice.lastModel.claude', 'auto');
}

/** Stored for the Goldfish when they take the Elephant's model. */
const SAME_AS_LEAD = '=lead';

async function pickClaudeModel(context, role = 'lead', leadModel) {
  const t = tr();
  const forRole = { role: t(`role.${role}`) };
  const key = role === 'lead' ? 'egmOffice.lastModel.claude' : 'egmOffice.lastModel.claude.goldfish';
  const last = role === 'lead' ? lastClaudeModel(context) : context.globalState.get(key, SAME_AS_LEAD);
  const items = [
    ...(role === 'goldfish' ? [{ label: t('model.sameAsLead'), description: t('model.sameAsLeadDesc', { model: leadModel }), model: SAME_AS_LEAD }] : []),
    ...CLAUDE_MODELS.map((m) => ({ label: m.model, description: t(m.key) + seenModel(context, 'claude', m.model, t), model: m.model })),
    // The versions seen at earlier launches, to pin one (the last choice is shown once, below).
    ...seenClaudeIds(context).filter((s) => s.id !== last && !CLAUDE_MODELS.some((m) => m.model === s.id))
      .map((s) => ({ label: s.id, description: t('model.seenFor', { aliases: s.aliases.join(', ') }), model: s.id })),
    ...(last === SAME_AS_LEAD || CLAUDE_MODELS.some((m) => m.model === last) ? [] : [{ label: last, description: t('model.typedBefore') + seenModel(context, 'claude', last, t), model: last }]),
  ].map((item) => ({ ...item, description: item.model === last ? `${item.description} · ${t('model.lastChoice')}` : item.description }))
    .sort((a, b) => (b.model === last) - (a.model === last));
  items.push({ label: t('model.other'), description: t('model.claudeOtherDesc'), model: '' });
  const picked = await vscode.window.showQuickPick(items, {
    title: t('model.claudeTitle', forRole), placeHolder: t('model.placeholder'), matchOnDescription: true,
  });
  if (!picked) return undefined;
  let model = picked.model;
  if (!model) {
    model = (await vscode.window.showInputBox({
      title: t('model.claudeInputTitle', forRole), placeHolder: t('model.claudeInputPlaceholder'),
    }))?.trim();
  }
  if (model) await context.globalState.update(key, model);
  return model === SAME_AS_LEAD ? leadModel : model || undefined;
}

/**
 * Codex model: `auto` (the person's Codex configuration, which also names the provider, OpenAI
 * or a local one) or a name typed once and offered again.
 */
async function pickCodexModel(context, role = 'lead', leadModel) {
  const t = tr();
  const forRole = { role: t(`role.${role}`) };
  const key = `egmOffice.lastModel.codex.${role}`;
  const last = context.globalState.get(key, role === 'lead' ? 'auto' : SAME_AS_LEAD);
  const items = [
    ...(role === 'goldfish' ? [{ label: t('model.sameAsLead'), description: t('model.sameAsLeadDesc', { model: leadModel }), model: SAME_AS_LEAD }] : []),
    { label: 'auto', description: t('model.codexAuto') + seenModel(context, 'codex', 'auto', t), model: 'auto' },
    ...(last === SAME_AS_LEAD || last === 'auto' ? [] : [{ label: last, description: t('model.typedBefore') + seenModel(context, 'codex', last, t), model: last }]),
  ].map((item) => ({ ...item, description: item.model === last ? `${item.description} · ${t('model.lastChoice')}` : item.description }))
    .sort((a, b) => (b.model === last) - (a.model === last));
  items.push({ label: t('model.other'), description: t('model.codexOtherDesc'), model: '' });
  const picked = await vscode.window.showQuickPick(items, {
    title: t('model.codexTitle', forRole), placeHolder: t('model.placeholder'), matchOnDescription: true,
  });
  if (!picked) return undefined;
  const model = picked.model || (await vscode.window.showInputBox({
    title: t('model.codexInputTitle', forRole), placeHolder: t('model.codexInputPlaceholder'),
  }))?.trim();
  if (!model) return undefined;
  await context.globalState.update(key, model);
  return model === SAME_AS_LEAD ? leadModel : model;
}

/**
 * Asks the model of the Elephant (`role` lead) or of its Goldfish (`role` goldfish, offered the
 * Elephant's model first). Returns undefined when the person cancels.
 */
async function pickModel(context, engine = 'copilot', role = 'lead', leadModel) {
  if (engine === 'claude') return pickClaudeModel(context, role, leadModel);
  if (engine === 'codex') return pickCodexModel(context, role, leadModel);
  const t = tr();
  const forRole = { role: t(`role.${role}`) };
  const key = `egmOffice.lastModel.copilot.${role}`;
  const last = context.globalState.get(key, role === 'lead' ? 'auto' : SAME_AS_LEAD);
  const items = [
    ...(role === 'goldfish' ? [{ label: t('model.sameAsLead'), description: t('model.sameAsLeadDesc', { model: leadModel }), model: SAME_AS_LEAD }] : []),
    { label: 'auto', description: t('model.copilotAuto') + seenModel(context, 'copilot', 'auto', t), model: 'auto' },
  ];
  try {
    const models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
    const seen = new Set(['auto']);
    for (const m of models) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      items.push({ label: m.name || m.id, description: m.id, model: m.id });
    }
  } catch { /* no language model access: auto and free entry remain */ }
  if (last !== SAME_AS_LEAD && !items.some((item) => item.model === last)) items.push({ label: last, description: t('model.typedBefore') + seenModel(context, 'copilot', last, t), model: last });
  const ordered = items.map((item) => ({ ...item, description: item.model === last ? `${item.description} · ${t('model.lastChoice')}` : item.description }))
    .sort((a, b) => (b.model === last) - (a.model === last));
  ordered.push({ label: t('model.other'), description: t('model.copilotOtherDesc'), model: '' });
  const picked = await vscode.window.showQuickPick(ordered, {
    title: t('model.copilotTitle', forRole), placeHolder: t('model.placeholder'), matchOnDescription: true,
  });
  if (!picked) return undefined;
  const model = picked.model || (await vscode.window.showInputBox({
    title: t('model.copilotInputTitle', forRole), placeHolder: t('model.copilotInputPlaceholder'),
  }))?.trim();
  if (!model) return undefined;
  await context.globalState.update(key, model);
  return model === SAME_AS_LEAD ? leadModel : model;
}

/**
 * Reasoning efforts each engine accepts, as in engine/copilot.ts (EFFORTS): the panel module is
 * loaded only once the action is chosen, after this pick.
 */
const EFFORTS = {
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  copilot: ['low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['minimal', 'low', 'medium', 'high', 'xhigh'],
};

/**
 * The reasoning effort of `role` after its model: auto (the tool's default), a level, or for the
 * Goldfish the Elephant's. The last choice comes first: Enter keeps it. `current`: on a resume,
 * the action's own effort, first instead (the model cannot change there, the effort can).
 */
async function pickEffort(context, engine = 'copilot', role = 'lead', model = 'auto', leadEffort = 'auto', current) {
  // Copilot's auto model refuses any effort (engine/copilot.ts, effortAllowed): nothing to ask.
  if (engine === 'copilot' && String(model).trim().toLowerCase() === 'auto') return 'auto';
  const t = tr();
  const key = `egmOffice.lastEffort.${engine}.${role}`;
  const levels = EFFORTS[engine] ?? EFFORTS.copilot;
  let last = current ?? context.globalState.get(key, role === 'lead' ? 'auto' : SAME_AS_LEAD);
  if (last !== SAME_AS_LEAD && last !== 'auto' && !levels.includes(last)) last = 'auto';
  const items = [
    ...(role === 'goldfish' ? [{ label: t('effort.sameAsLead'), description: t('effort.sameAsLeadDesc', { effort: leadEffort }), effort: SAME_AS_LEAD }] : []),
    { label: 'auto', description: t('effort.auto'), effort: 'auto' },
    ...levels.map((level) => ({ label: level, description: t(`effort.${level}`), effort: level })),
  ].map((item) => ({ ...item, description: item.effort === last ? `${item.description} · ${t(current ? 'effort.current' : 'model.lastChoice')}` : item.description }))
    .sort((a, b) => (b.effort === last) - (a.effort === last));
  const picked = await vscode.window.showQuickPick(items, {
    title: t('effort.title', { role: t(`role.${role}`), model }), placeHolder: t('effort.placeholder'),
  });
  if (!picked) return undefined;
  await context.globalState.update(key, picked.effort);
  return picked.effort === SAME_AS_LEAD ? leadEffort : picked.effort;
}

/** Languages a document can be written in, in the order they are offered. */
const LANGUAGES = i18n.META.documents.map(({ id, name }) => ({ label: name, language: id }));

/** The configured language, or a pick (last choice first) when the setting is "ask". */
async function pickLanguage(context) {
  const configured = vscode.workspace.getConfiguration('egmOffice').get('language', 'ask');
  if (configured && configured !== 'ask') return configured;
  const t = tr();
  const last = context.globalState.get('egmOffice.lastLanguage', 'French');
  const items = [
    ...LANGUAGES.map((l) => ({ ...l, description: l.language === last ? t('lang.lastChoice') : undefined })),
    { label: t('model.other'), language: '' },
  ].sort((a, b) => (b.language === last) - (a.language === last));
  const picked = await vscode.window.showQuickPick(items, { title: t('lang.title'), placeHolder: t('lang.placeholder') });
  if (!picked) return undefined;
  let language = picked.language;
  if (!language) language = (await vscode.window.showInputBox({ title: t('lang.otherTitle'), value: last }))?.trim();
  if (language) await context.globalState.update('egmOffice.lastLanguage', language);
  return language || undefined;
}

/** Folders never offered as documents to review: tools, EGM's own package and EGM Office's runs. */
const NOT_DOCUMENTS = '**/{node_modules,.git,.egm-office,.venv,venv,dist,build,out,target,bin,obj}/**';
/** What the EGM installer put in the project (its package, agents and skills), relative path. */
const EGM_INSTALLED = /^\.github\/(egm-copilot\/|agents\/egm[\w.-]*\.agent\.md$|skills\/egm-[^/]+\/)/;

const modified = (ms, t = tr()) => new Date(ms).toLocaleString(t.locale, { dateStyle: 'short', timeStyle: 'short' });
const mtimeOf = (file) => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };
const posix = (from, file) => path.relative(from, file).split(path.sep).join('/');

/** Markdown documents of the project, the open one first, then the most recently changed. */
async function projectDocuments(folder) {
  const uris = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, '**/*.md'), NOT_DOCUMENTS, 2000);
  const active = vscode.window.activeTextEditor?.document.fileName;
  const files = uris.map((uri) => ({ file: uri.fsPath, mtime: mtimeOf(uri.fsPath), rel: posix(folder, uri.fsPath) }))
    .filter(({ rel }) => !EGM_INSTALLED.test(rel));
  return files.sort((a, b) => (b.file === active) - (a.file === active) || b.mtime - a.mtime);
}

function documentItem({ file, rel, mtime }) {
  const t = tr();
  const active = vscode.window.activeTextEditor?.document.fileName;
  return {
    label: `$(markdown) ${path.basename(rel)}`,
    description: path.dirname(rel) === '.' ? '' : path.dirname(rel),
    detail: `${file === active ? t('file.openInEditor') : ''}${t('file.modified', { date: modified(mtime, t) })}`,
    value: rel,
  };
}

/**
 * The Elephant's documents from before the action shown: what the latest `runs` actions wrote
 * (their `deliverable` events) and the project's design documents (`docs/design(s)/`, where
 * egm-draft saves them). Files gone are left out; one entry per file, the newest first.
 */
async function earlierDocuments(folder, exceptRunDir, runs = 10) {
  const root = path.join(folder, '.egm-office', 'runs');
  let names = [];
  try { names = fs.readdirSync(root); } catch { /* no action yet */ }
  const t = tr();
  const found = new Map();
  const add = (file, action, runMtime) => {
    const full = path.resolve(folder, file);
    const rel = posix(folder, full);
    // Not EGM's own files installed in the project (.github/egm-copilot/runtime/docs/designs…).
    if (rel.startsWith('..') || path.isAbsolute(rel) || EGM_INSTALLED.test(rel) || found.has(rel) || !fs.existsSync(full)) return;
    found.set(rel, { report: rel, title: path.basename(rel), action, mtime: mtimeOf(full) || runMtime });
  };
  const latest = names.map((name) => ({ name, dir: path.join(root, name), mtime: mtimeOf(path.join(root, name)) }))
    .filter(({ dir }) => !exceptRunDir || path.resolve(dir) !== path.resolve(exceptRunDir))
    .sort((a, b) => b.mtime - a.mtime).slice(0, runs);
  for (const run of latest) {
    const workflow = ACTIONS.find((a) => run.name.startsWith(`${a.workflow}-`))?.workflow;
    const written = readHistory(run.dir).filter((e) => e?.type === 'deliverable' && typeof e.path === 'string').map((e) => e.path).reverse();
    for (const file of written) add(file, workflow ? labelOf(workflow, t) : run.name, run.mtime);
  }
  try {
    const designs = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, '**/docs/{design,designs,Design,Designs}/**/*.md'), NOT_DOCUMENTS, 200);
    for (const uri of designs) add(uri.fsPath, t('lead.design'), 0);
  } catch { /* no workspace search: deliverables only */ }
  return [...found.values()].sort((a, b) => b.mtime - a.mtime);
}

/** Sends the earlier documents of `folder` to the panel (see earlierDocuments). */
async function postEarlier(folder, runDir) {
  if (!folder) return;
  postOpinions(folder, runDir);
  const items = await earlierDocuments(folder, runDir).catch(() => []);
  if (panelReady) panel?.webview.postMessage({ type: 'earlier', items });
}

/** The documents prepared for someone's opinion in the action shown, for their own list. */
function postOpinions(folder, runDir) {
  if (panelReady && folder && runDir) panel?.webview.postMessage({ type: 'opinions', items: opinionDocuments(runDir, folder) });
}

/** Raw Goldfish reports of the latest EGM Office runs (`.egm-office/runs/<run>/results/<id>.md`). */
function goldfishReports(folder, runs = 5) {
  const root = path.join(folder, '.egm-office', 'runs');
  let names = [];
  try { names = fs.readdirSync(root); } catch { return []; }
  const latest = names.map((name) => ({ name, mtime: mtimeOf(path.join(root, name)) })).sort((a, b) => b.mtime - a.mtime).slice(0, runs);
  return latest.flatMap(({ name }) => {
    const results = path.join(root, name, 'results');
    let files = [];
    try { files = fs.readdirSync(results).filter((file) => /^[^.]+\.md$/.test(file)); } catch { /* no reviewer ran */ }
    const t = tr();
    const workflow = ACTIONS.find((a) => name.startsWith(`${a.workflow}-`));
    return files.map((file) => {
      const full = path.join(results, file);
      return {
        label: `$(mail) ${file.replace(/\.md$/, '').replace(/^\d+-/, '')}`,
        description: `Goldfish · ${workflow ? labelOf(workflow.workflow, t) : name}`,
        detail: t('file.goldfishDetail', { date: modified(mtimeOf(full), t), path: posix(folder, full) }),
        value: posix(folder, full),
      };
    });
  });
}

/**
 * Picks a file from `items`, or takes typed text as it is (a path, several, an instruction).
 * `extra`: items shown after the files (none chosen, free text). Undefined when cancelled.
 */
async function pickFile(title, prompt, items, extra = []) {
  const t = tr();
  const other = { label: `$(edit) ${t('pick.other')}`, description: t('pick.otherDesc'), alwaysShow: true, custom: true };
  const quick = vscode.window.createQuickPick();
  quick.title = title;
  quick.placeholder = t(items.some((item) => item.value) ? 'pick.placeholder' : 'pick.placeholderEmpty', { prompt });
  quick.ignoreFocusOut = true;
  quick.matchOnDescription = true;
  quick.matchOnDetail = true;
  const typed = () => quick.value.trim();
  const refresh = () => {
    const text = typed();
    const exact = items.some((item) => item.value === text);
    quick.items = text && !exact
      ? [{ label: `$(edit) ${t('pick.use', { text })}`, description: t('pick.useDesc'), alwaysShow: true, value: text }, ...items]
      : [...items, ...extra, other];
  };
  refresh();
  quick.onDidChangeValue(refresh);
  const choice = await new Promise((resolveChoice) => {
    quick.onDidAccept(() => {
      const item = quick.selectedItems[0];
      resolveChoice(item && item.kind !== vscode.QuickPickItemKind?.Separator ? item : typed() ? { value: typed() } : undefined);
      quick.hide();
    });
    quick.onDidHide(() => resolveChoice(undefined));
    quick.show();
  });
  quick.dispose();
  if (!choice) return undefined;
  if (choice.custom) return vscode.window.showInputBox({ title, prompt, ignoreFocusOut: true });
  return choice.value;
}

const separator = (label) => ({ label, kind: vscode.QuickPickItemKind?.Separator ?? -1 });

/** The document of a review action: one of the project's Markdown files, or typed. */
async function pickTarget(action, folder) {
  const documents = (await projectDocuments(folder)).map(documentItem);
  return pickFile(`EGM Office: ${action.label}`, action.prompt, documents);
}

/**
 * Resolve: the findings report (a review report of the project, or a Goldfish's raw report), then
 * the document it is about, which the Elephant can also find from the report.
 */
/**
 * The project's EGM Office actions, newest first, with the documents each one wrote (their
 * `deliverable` events, relative to `folder`), whether Goldfish read in it and what it wrote after
 * the last one: { runId, workflow, engine, sessionId, updated, wrote, goldfish, sinceGoldfish }.
 */
function runsWithDocuments(folder) {
  const root = path.join(folder, '.egm-office', 'runs');
  let names = [];
  try { names = fs.readdirSync(root); } catch { return []; }
  return names.flatMap((name) => {
    const runDir = path.join(root, name);
    let record;
    try { record = JSON.parse(fs.readFileSync(path.join(runDir, 'run.json'), 'utf8')); } catch { return []; }
    const history = readHistory(runDir);
    const relative = (files) => new Set(files.map((file) => posix(folder, path.resolve(folder, file))));
    const wrote = relative(deliverablesOf(history));
    const goldfish = history.some((e) => e?.type === 'goldfish.end' && e.status === 'completed');
    const sinceGoldfish = relative(wroteSinceGoldfish(history));
    return [{ runId: record.runId ?? name, name, workflow: record.workflow, args: record.args, engine: record.engine ?? 'copilot', sessionId: record.sessionId, updated: record.updated ?? '', wrote, goldfish, sinceGoldfish }];
  }).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
}

async function pickResolve(action, folder, engine, preset = {}) {
  const documents = await projectDocuments(folder);
  const runs = runsWithDocuments(folder);
  // By its name only: a review also rewrites the document it reviews.
  const isReport = (rel) => REPORT_NAME.test(path.basename(rel));
  const reports = documents.filter(({ rel }) => isReport(rel)).map(documentItem);
  const goldfish = goldfishReports(folder);
  const t = tr();
  const reportItems = [
    ...(reports.length ? [separator(t('resolve.projectReports')), ...reports] : []),
    ...(goldfish.length ? [separator(t('resolve.goldfishReports')), ...goldfish] : []),
  ];
  const title = `EGM Office: ${action.label}`;
  const report = preset.report ?? await pickFile(t('resolve.reportTitle', { title }), t('resolve.reportPrompt'), reportItems);
  if (report === undefined) return undefined;
  const none = { label: `$(sparkle) ${t('resolve.none')}`, description: t('resolve.noneDesc'), alwaysShow: true, value: '' };
  const targets = documents.filter(({ rel }) => !isReport(rel)).map(documentItem);
  const document = preset.document ?? await pickFile(t('resolve.docTitle', { title }), t('resolve.docPrompt'), [none, ...targets]);
  if (document === undefined) return undefined;
  // For the Elephant, whatever the interface language.
  const args = document ? `Report: ${report} — Document: ${document}` : `Report: ${report}`;
  const continueSession = document ? await pickWriterSession(runs, document, engine) : null;
  if (continueSession === undefined) return undefined;
  return continueSession ? { args, continueSession } : args;
}

/** Workflows whose Elephant writes the document itself (its author), not one that reviews it. */
const AUTHORS = new Set(['egm-draft', 'egm-resolve', 'egm-brainstorm', 'egm-lite']);

/**
 * The resolve may go on in the Elephant session of an action that wrote `document`: the author
 * first (a draft, an earlier resolve: it remembers why it wrote it so), then the others (a review
 * that rewrote it), newest first. Resolves with { sessionId, runId }, null for a new Elephant,
 * undefined when cancelled. Only with the same engine: a session exists in its own CLI only.
 */
async function pickWriterSession(runs, document, engine) {
  const wrote = runs.filter((run) => run.sessionId && run.wrote.has(document));
  if (wrote.length === 0) return null;
  const t = tr();
  const writers = wrote.filter((run) => run.engine === engine);
  if (writers.length === 0) {
    const [writer] = wrote;
    vscode.window.showInformationMessage(t('resolve.otherEngine', { action: labelOf(writer.workflow, t), engine: ENGINE_LABELS[writer.engine] ?? writer.engine, current: ENGINE_LABELS[engine] ?? engine }));
    return null;
  }
  writers.sort((a, b) => AUTHORS.has(b.workflow) - AUTHORS.has(a.workflow));
  const date = (run) => (run.updated ? new Date(run.updated).toLocaleString(t.locale, { dateStyle: 'short', timeStyle: 'short' }) : '');
  const picked = await vscode.window.showQuickPick([
    ...writers.map((run, i) => ({
      label: `$(history) ${t('resolve.continue', { action: labelOf(run.workflow, t), date: date(run) })}`,
      description: i === 0 ? t('resolve.recommended') : '',
      detail: t(AUTHORS.has(run.workflow) ? 'resolve.continueDetail' : 'resolve.continueOther', { document: path.basename(document) }),
      value: { sessionId: run.sessionId, runId: run.runId },
    })),
    { label: `$(add) ${t('resolve.fresh')}`, detail: t('resolve.freshDetail'), value: null },
  ], { title: t('resolve.sessionTitle', { title: `EGM Office: ${labelOf('egm-resolve', t)}` }), placeHolder: t('resolve.sessionPrompt'), ignoreFocusOut: true });
  return picked ? picked.value : undefined;
}

/** Where egm-draft looks for its context when none is named, in this order. */
const DRAFT_DEFAULTS = ['concepts_brief.md', 'scratch/concepts_brief.md', 'discussion_summary.md', 'scratch/discussion_summary.md'];

/**
 * Draft: the document it starts from (« automatic »: the one egm-draft finds itself, see
 * DRAFT_DEFAULTS), then optional instructions in the panel. The path comes first in the
 * arguments: egm-draft reads it as its Context File.
 */
async function pickDraft(context, action, folder, preset = {}) {
  const t = tr();
  const found = DRAFT_DEFAULTS.find((name) => fs.existsSync(path.join(folder, name)));
  const auto = { label: `$(sparkle) ${t('draft.auto')}`, description: found ?? t('draft.autoNone'), alwaysShow: true, value: '' };
  const documents = (await projectDocuments(folder)).map(documentItem);
  const source = preset.source ?? await pickFile(t('draft.sourceTitle', { title: `EGM Office: ${action.label}` }), t('draft.sourcePrompt'), [auto, ...documents]);
  if (source === undefined) return undefined;
  const from = source || found;
  const instructions = await askInPanel(context, action.label, from ? t('draft.instructionsFrom', { source: from }) : action.prompt, true);
  if (instructions === undefined) return undefined;
  return [source, instructions.trim()].filter(Boolean).join('\n');
}

/** How long a Goldfish may work (egmOffice.goldfishTimeoutMinutes, 25 by default, 5 to 240). */
function goldfishTimeoutMs(settings) {
  const minutes = Number(settings.get('goldfishTimeoutMinutes', 25));
  return Math.min(240, Math.max(5, Number.isFinite(minutes) ? minutes : 25)) * 60_000;
}

/** `preset`: documents already chosen by « What next? » (target, report, document, source). */
async function askArgs(context, action, folder, engine, preset = {}) {
  if (action.target) return preset.target ? (preset.reread ? rereadArgs(preset.target) : preset.target) : pickTarget(action, folder);
  if (action.workflow === 'egm-resolve') return pickResolve(action, folder, engine, preset);
  if (action.workflow === 'egm-draft') return pickDraft(context, action, folder, preset);
  // EGM Lite after a drift report: the change to make, written for the person to check; after
  // its reviewed checklist: « exec », which implements it.
  const text = action.workflow !== 'egm-lite' ? undefined
    : preset.exec ? 'exec'
      : preset.report ? tr()('next.liteText', { report: preset.report, document: preset.document ?? tr()('next.theDocument') }) : undefined;
  return askInPanel(context, action.label, action.prompt, !!action.optional, text);
}

/** The documents of a preset that still exist in the project: the others are asked as usual. */
function existing(folder, preset) {
  const kept = {};
  for (const key of ['target', 'report', 'document', 'source']) {
    const rel = preset[key];
    if (typeof rel === 'string' && rel && fs.existsSync(path.resolve(folder, rel))) kept[key] = rel;
  }
  if (preset.exec === true) kept.exec = true;
  if (preset.reread === true && kept.target) kept.reread = true;
  return kept;
}

/** The « What next? » card of a finished action, for the panel. */
function nextMessage(workflow, args, history, folder) {
  const wrote = history.filter((e) => e?.type === 'deliverable' && typeof e.path === 'string')
    .map((e) => posix(folder, path.resolve(folder, e.path)));
  const read = (rel) => {
    try { return fs.readFileSync(path.resolve(folder, rel), 'utf8'); } catch { return null; }
  };
  const norm = (rel) => posix(folder, path.resolve(folder, rel));
  const plan = (document) => planState(norm(document), runsWithDocuments(folder), norm);
  const { steps } = nextSteps({ workflow, args, wrote, read, plan });
  return { type: 'next', workflow, steps };
}

/**
 * The frieze of EGM's path in the panel's bar (flow.cjs) for the action of `runDir`: `wrote`, the
 * documents it wrote (paths as its `deliverable` events give them), `status` once it ended.
 */
function flowMessage(workflow, args, wrote, status, folder, runDir) {
  const norm = (rel) => posix(folder, path.resolve(folder, rel));
  const read = (rel) => {
    try { return fs.readFileSync(path.resolve(folder, rel), 'utf8'); } catch { return null; }
  };
  const own = runDir ? path.basename(runDir) : undefined;
  const runs = runsWithDocuments(folder).filter((run) => run.name !== own);
  const flow = flowSteps({ workflow, args, status, wrote: wrote.map(norm), runs, read, norm });
  // Whether each step's document is in the project: the panel opens it on a click only then.
  if (flow) flow.steps = flow.steps.map((step) => (step.doc ? { ...step, exists: fs.existsSync(path.resolve(folder, step.doc)) } : step));
  return { type: 'flow', ...(flow ?? { steps: null }) };
}
const deliverablesOf = (history) => history.filter((e) => e?.type === 'deliverable' && typeof e.path === 'string').map((e) => e.path);

/**
 * Closes the text asked in the panel, if any, as if cancelled: a newer request replaces it, and an
 * action that starts or resumes meanwhile (« Resume » clicked while a brainstorm's idea was asked)
 * ends the launch it belonged to, so two boxes never wait at once.
 */
function cancelAsk() {
  if (!pendingAsk) return;
  if (panelReady) panel?.webview.postMessage({ type: 'askDone', id: pendingAsk.id });
  pendingAsk.resolve(undefined);
}

/** The text asked in the panel, waiting for its answer: { id, message, resolve }. */
let pendingAsk;
let askCount = 0;

/**
 * Asks the text an action needs (a brainstorm's idea, a draft's instructions…) in the panel, on
 * several lines: VS Code's input box has only one. Opens the panel, focused, and resolves with the
 * text, or undefined when the person cancels or closes the panel. A newer request replaces it.
 * `optional`: the action may start without any text (a draft's instructions).
 */
function askInPanel(context, title, prompt, optional = false, text) {
  cancelAsk();
  openPanel(context);
  panel.reveal(undefined, false);
  return new Promise((resolve) => {
    const id = ++askCount;
    const message = { type: 'ask', id, title, prompt, optional, ...(text ? { text } : {}) };
    pendingAsk = {
      id,
      message,
      resolve: (text) => {
        if (pendingAsk?.id === id) pendingAsk = undefined;
        resolve(text);
      },
    };
    if (panelReady) panel.webview.postMessage(message);
  });
}

/** The journal of the action shown (journal.cjs), replayed when the panel is closed and opened again. */
const journal = createJournal();
/**
 * True once the panel's page has loaded (its 'ready' message). Until then nothing is posted: the
 * page gets the whole journal on 'ready', so a message sent while it loads (the action's reset,
 * which tells it whether the chat asks the questions) is never lost.
 */
let panelReady = false;
/** The project and run folder of the action shown (running, or restored from its files). */
let shown;
journal.subscribe((message) => { if (panelReady) panel?.webview.postMessage(message); });

function post(message) {
  journal.publish(message);
  // A new action shown: the Elephant's documents from before it, under its own.
  if (message.type === 'reset') postEarlier(shown?.folder, shown?.runDir);
}

/** Demo asked before the panel's page was ready: played once it is. */
let pendingDemo;

/**
 * « Demo »: the person picks a brainstorm or a review, played by the panel itself (made-up
 * events and reports). No engine, no model, no token; no folder nor EGM install needed.
 */
async function pickDemo(context) {
  const t = tr();
  if (current && !current.finished) {
    vscode.window.showWarningMessage(t('ext.busyDemo'));
    openPanel(context);
    return;
  }
  const picked = await vscode.window.showQuickPick(demoItems(t), { title: t('demo.title'), placeHolder: t('demo.placeholder') });
  if (picked) playDemo(context, picked.demo);
}

/** An action's icon: the EGM skill's own (media/skills/<workflow>.svg), if bundled. */
function actionIcon(context, workflow) {
  const file = path.join(context.extensionPath, 'media', 'skills', `${workflow}.svg`);
  return fs.existsSync(file) ? vscode.Uri.file(file) : undefined;
}

/** The demos as menu items (« Start an action » and the « Demo » command). */
function demoItems(t = tr()) {
  return [
    { label: `$(play) ${t('demo.brainstorm')}`, description: t('demo.noToken'), detail: t('demo.brainstormDetail'), demo: 'brainstorm' },
    { label: `$(play) ${t('demo.review')}`, description: t('demo.noToken'), detail: t('demo.reviewDetail'), demo: 'review' },
  ];
}

/** Plays a demo in the panel (opened if needed; played once its page is ready). */
function playDemo(context, name) {
  openPanel(context);
  if (panelReady) panel?.webview.postMessage({ type: 'demo', name });
  else pendingDemo = name;
}

function openPanel(context) {
  if (panel) {
    // In its own column: « Beside » is relative to the active group, so with the office itself
    // active (clicked in, or a double click on the status bar button) it moved to a new group,
    // as a preview tab.
    panel.reveal(panel.viewColumn, true);
    return panel;
  }
  panel = vscode.window.createWebviewPanel('egmOffice', 'EGM Office', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
    enableScripts: true,
    // Ctrl+F: VS Code's find box, in the document being read (office.css hides the rest then).
    enableFindWidget: true,
    retainContextWhenHidden: true,
    localResourceRoots: resourceRoots(context),
  });
  panelReady = false;
  loadedThemes = themeSignature();
  panel.iconPath = vscode.Uri.file(path.join(context.extensionPath, 'media', 'icon.svg'));
  panel.webview.html = html(context, panel.webview);
  panel.onDidDispose(() => {
    panel = undefined;
    panelReady = false;
    pendingAsk?.resolve(undefined);
  }, null, context.subscriptions);
  panel.webview.onDidReceiveMessage((message) => onMessage(context, message), null, context.subscriptions);
  return panel;
}

/** The office's tab while VS Code shows it as a preview (italic title, replaced by the next file opened). */
function officePreviewTab() {
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (tab.isPreview && tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith('egmOffice')) return tab;
    }
  }
  return undefined;
}

let keeping = false;
const GROUPS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

/**
 * Keeps the office in an ordinary tab: VS Code can open or move it as a preview, which the next
 * file opened from the panel would replace. « Keep Editor » only acts on the active editor: the
 * panel is brought forward for it, then the focus goes back to the group that had it.
 */
async function keepOfficeTab() {
  if (keeping || !panel || !officePreviewTab()) return;
  keeping = true;
  try {
    const back = panel.active ? undefined : vscode.window.tabGroups.activeTabGroup.viewColumn;
    if (!panel.active) {
      await new Promise((resolve) => {
        const timer = setTimeout(done, 1000);
        const sub = panel.onDidChangeViewState(() => { if (panel?.active) done(); });
        function done() { clearTimeout(timer); sub.dispose(); resolve(); }
        panel.reveal(undefined, false);
      });
    }
    if (!panel?.active) return;
    await vscode.commands.executeCommand('workbench.action.keepEditor');
    if (back && GROUPS[back - 1]) await vscode.commands.executeCommand(`workbench.action.focus${GROUPS[back - 1]}EditorGroup`);
  } finally {
    keeping = false;
  }
  // Changed again while it was being kept (quick clicks): once more, a few times at most.
  if (officePreviewTab() && keepTries < 3) {
    keepTries += 1;
    setTimeout(keepOfficeTab, 50);
  } else keepTries = 0;
}
let keepTries = 0;

/**
 * Room themes of other extensions (package.json « egmOffice », see themes.cjs), looked up again
 * at each call: an extension installed or removed since shows at once. Declarations left out
 * are logged once each.
 */
const skippedThemes = new Set();
function extensionThemes() {
  const { themes, skipped } = discoverThemes(vscode.extensions.all);
  for (const { extension, reason } of skipped) {
    const line = `EGM Office: theme of ${extension} ignored: ${reason}`;
    if (!skippedThemes.has(line)) { skippedThemes.add(line); console.warn(line); }
  }
  return themes;
}
/** The themes the open panel loaded, to reload it when extensions bring others. */
let loadedThemes = '';
const themeSignature = () => extensionThemes().map((theme) => `${theme.id}=${theme.file}`).join('\n');

/** Folders the panel may read: its media, and the folders of the extensions bringing a theme. */
function resourceRoots(context) {
  const roots = [path.join(context.extensionPath, 'media'), ...new Set(extensionThemes().map((theme) => theme.root))];
  return roots.map((root) => vscode.Uri.file(root));
}

/** The scripts of media/themes/, in loading order: the shared kit, then the themes by name. */
function themeFiles(extensionPath) {
  const files = fs.readdirSync(path.join(extensionPath, 'media', 'themes')).filter((f) => f.endsWith('.js') && f !== 'kit.js').sort();
  return ['kit.js', ...files];
}

/** The vector versions of these themes: the scripts of media/themes/vector/, by name. */
function vectorThemeFiles(extensionPath) {
  return fs.readdirSync(path.join(extensionPath, 'media', 'themes', 'vector')).filter((f) => f.endsWith('.js')).sort();
}

/** The texts of the panel's demo (media/demo.js), by interface language. */
const demoTexts = () => Object.fromEntries(i18n.META.demo.map((id) => [id, require(`./media/locales/demo/${id}.json`)]));

function html(context, webview) {
  const nonce = crypto.randomBytes(16).toString('base64');
  const media = (name) => webview.asWebviewUri(vscode.Uri.file(path.join(context.extensionPath, 'media', name)));
  const template = fs.readFileSync(path.join(context.extensionPath, 'media', 'office.html'), 'utf8');
  return template
    .replaceAll('{{csp}}', `default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';`)
    .replaceAll('{{nonce}}', nonce)
    .replaceAll('{{style}}', String(media('office.css')))
    .replaceAll('{{skills}}', String(media('skills')))
    .replaceAll('{{i18n}}', String(media('i18n.js')))
    .replaceAll('{{sprites}}', String(media('sprites.js')))
    // The room themes: one file each in media/themes/, after their shared kit (see themes/README.md).
    .replaceAll('{{themes}}', [
      ...themeFiles(context.extensionPath).map((file) => `  <script nonce="${nonce}" src="${media(`themes/${file}`)}"></script>`),
      // Then the themes of other extensions: S.addTheme files each under « <extension id>/<name> »,
      // so two extensions never replace each other's theme.
      ...extensionThemes().flatMap((theme) => [
        `  <script nonce="${nonce}">window.EGMThemeSource = ${JSON.stringify(theme.source).replace(/</g, '\\u003c')};</script>`,
        `  <script nonce="${nonce}" src="${webview.asWebviewUri(vscode.Uri.file(theme.file))}"></script>`,
      ]),
      `  <script nonce="${nonce}">window.EGMThemeSource = undefined;</script>`,
    ].join('\n'))
    .replaceAll('{{scene}}', String(media('scene.js')))
    .replaceAll('{{vectorSprites}}', String(media('vector-sprites.js')))
    // The vector versions of the room themes: media/themes/vector/, then those that themes of other
    // extensions bring, filed under their id like their pixel rooms (V.addTheme reads EGMThemeSource).
    .replaceAll('{{vectorThemes}}', [
      ...vectorThemeFiles(context.extensionPath).map((file) => `  <script nonce="${nonce}" src="${media(`themes/vector/${file}`)}"></script>`),
      ...extensionThemes().filter((theme) => theme.vector).flatMap((theme) => [
        `  <script nonce="${nonce}">window.EGMThemeSource = ${JSON.stringify(theme.source).replace(/</g, '\\u003c')};</script>`,
        `  <script nonce="${nonce}" src="${webview.asWebviewUri(vscode.Uri.file(theme.vector))}"></script>`,
      ]),
      `  <script nonce="${nonce}">window.EGMThemeSource = undefined;</script>`,
    ].join('\n'))
    .replaceAll('{{vector}}', String(media('vector.js')))
    .replaceAll('{{markdown}}', String(media('markdown.js')))
    .replaceAll('{{recognise}}', String(media('recognise.js')))
    .replaceAll('{{demo}}', String(media('demo.js')))
    .replaceAll('{{panel}}', String(media('panel.js')))
    // Last, and through a function: a text holding « {{…}} » or « $& » stays as it is.
    .replaceAll('{{locales}}', () => JSON.stringify({ meta: i18n.META, ui: i18n.STRINGS, documents: EGMMarkdown.WORDS, demo: demoTexts() }).replace(/</g, '\\u003c'));
}

/**
 * « Change the office theme »: No theme, then Random (preselected), every room, and the themes
 * other extensions bring (the values of the egmOffice.theme setting; an extension's theme sets it to
 * « extension » and egmOffice.extensionTheme to its name). Saved where the setting is already set
 * (workspace, else user), and applied at once to the office, opened to show it. Random picked
 * again draws another room.
 */
async function chooseTheme(context) {
  const t = tr();
  const config = vscode.workspace.getConfiguration('egmOffice');
  const setting = config.get('theme', 'random');
  const current = setting === 'extension' ? config.get('extensionTheme', '') : setting;
  const values = context.extension.packageJSON.contributes.configuration.properties['egmOffice.theme'].enum;
  const own = (id) => ({
    label: t(`theme.${id}`),
    description: id === current ? t('theme.current') : undefined,
    detail: id === 'random' ? t('theme.randomDetail') : id === 'none' ? t('theme.noneDetail') : undefined,
    id,
  });
  const brought = extensionThemes().map((theme) => ({
    label: themeLabel(theme, uiLanguage()),
    description: [theme.extension, theme.id === current ? t('theme.current') : ''].filter(Boolean).join(' · '),
    id: theme.id,
    extension: true,
  }));
  // While the theme pack is not installed, an entry offers to download and install it.
  const pack = vscode.extensions.getExtension(THEME_PACK);
  const more = pack
    ? []
    : [{ label: '', kind: vscode.QuickPickItemKind.Separator }, { label: `$(cloud-download) ${t('theme.more')}`, detail: t('theme.moreDetail'), more: true }];
  const random = own('random');
  const items = [
    own('none'),
    { label: '', kind: vscode.QuickPickItemKind.Separator },
    random,
    ...values.filter((id) => !['random', 'none', 'extension'].includes(id)).map(own),
    ...(brought.length ? [{ label: t('theme.extensions'), kind: vscode.QuickPickItemKind.Separator }, ...brought] : []),
    ...more,
  ];
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = t('theme.title');
  quickPick.placeholder = t('theme.placeholder');
  quickPick.items = items;
  // Not the first entry: Enter at once must not take the room away.
  quickPick.activeItems = [random];
  // The pack installed: its latest release is looked up meanwhile, and a newer one adds an
  // entry at the bottom (offline or GitHub unreachable: nothing is added).
  let open = true;
  if (pack) {
    const installed = pack.packageJSON.version;
    findThemePackUpdate(installed).then((update) => {
      if (!update || !open) return;
      const active = quickPick.activeItems;
      quickPick.items = [...quickPick.items, { label: '', kind: vscode.QuickPickItemKind.Separator }, {
        label: `$(sync) ${t('theme.updatePack', { current: installed, version: update.version })}`,
        detail: t('theme.updatePackDetail'),
        update,
      }];
      quickPick.activeItems = active;
    }, () => {});
  }
  const picked = await new Promise((resolve) => {
    quickPick.onDidAccept(() => { resolve(quickPick.selectedItems[0]); quickPick.hide(); });
    quickPick.onDidHide(() => resolve(undefined));
    quickPick.show();
  });
  open = false;
  quickPick.dispose();
  if (!picked) return;
  if (picked.more || picked.update) {
    // Once installed, the picker opens again with the pack's rooms in it.
    if (await installThemePack(picked.update)) chooseTheme(context);
    return;
  }
  const target = config.inspect('theme')?.workspaceValue !== undefined ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
  if (picked.extension) await config.update('extensionTheme', picked.id, target);
  await config.update('theme', picked.extension ? 'extension' : picked.id, target);
  openPanel(context);
  // Random again: the setting does not change, the office draws another room all the same.
  if (picked.id === 'random' && current === 'random' && panelReady) panel?.webview.postMessage({ ...panelConfig(), reroll: true });
}

/**
 * Downloads the theme pack's VSIX from its latest GitHub release (or the release `found` already
 * names, for an update), checks it against the release's SHA256SUMS, and installs it with VS
 * Code's own command (the pack has no code: VS Code loads it, and the open office reloads to
 * bring its rooms). Resolves true once installed.
 */
async function installThemePack(found) {
  const t = tr();
  // A folder of its own (mkdtemp), as for an update.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'egm-office-themes-'));
  let version;
  try {
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: t('theme.packInstalling') }, async () => {
      const pack = found ?? await findThemePack();
      version = pack.version;
      const file = path.join(dir, path.basename(pack.name));
      fs.writeFileSync(file, await downloadVerified(pack));
      await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(file));
    });
  } catch (error) {
    vscode.window.showErrorMessage(t('theme.packFailed', { error: error.message }));
    return false;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  vscode.window.showInformationMessage(t('theme.packInstalled', { version }));
  return true;
}

/**
 * The engine picker: each CLI says whether it was found on this machine, the current one is
 * marked and selected. Resolves with the engine picked, or undefined (Escape).
 */
async function pickEngine() {
  const t = tr();
  const current = configuredEngine();
  const items = ['copilot', 'claude', 'codex'].map((id) => ({
    label: id === 'copilot' ? 'GitHub Copilot CLI' : ENGINE_LABELS[id],
    description: [id === current ? t('engine.current') : '', t(detectEngine(id) ? 'engine.found' : 'engine.missing')].filter(Boolean).join(' · '),
    detail: t(`engine.${id}`),
    id,
  }));
  const quickPick = vscode.window.createQuickPick();
  Object.assign(quickPick, { title: t('engine.title'), placeholder: t('engine.placeholder'), items });
  quickPick.activeItems = items.filter((item) => item.id === current);
  const picked = await new Promise((resolve) => {
    quickPick.onDidAccept(() => { resolve(quickPick.selectedItems[0]); quickPick.hide(); });
    quickPick.onDidHide(() => resolve(undefined));
    quickPick.show();
  });
  quickPick.dispose();
  return picked?.id;
}

/**
 * Saves egmOffice.engine where it already applies (the workspace's value wins over the user's),
 * else at `fallback`. Picking the same engine again still checks that its CLI is there.
 */
async function saveEngine(engine, fallback = vscode.ConfigurationTarget.Global) {
  const config = vscode.workspace.getConfiguration('egmOffice');
  const inspected = config.inspect('engine');
  const target = inspected?.workspaceFolderValue !== undefined ? vscode.ConfigurationTarget.WorkspaceFolder
    : inspected?.workspaceValue !== undefined ? vscode.ConfigurationTarget.Workspace : fallback;
  const before = configuredEngine();
  await config.update('engine', engine, target);
  if (engine === before) checkEngineAfterChange();
}

/** « Change the engine »: the same picker as when EGM is installed in a project. */
async function chooseEngine() {
  const engine = await pickEngine();
  if (engine) await saveEngine(engine);
}

/** Display settings of the panel (egmOffice.fontSize: base text size, in pixels; interface language). */
function panelHintMessage() {
  return { type: 'panelHint', enabled: vscode.workspace.getConfiguration('egmOffice').get('panelHint', true) };
}

function panelConfig() {
  const config = vscode.workspace.getConfiguration('egmOffice');
  return { type: 'config', fontSize: fontSize(config.get('fontSize', 13)), lang: uiLanguage(), theme: officeTheme(), renderer: config.get('renderer', 'vector') };
}

/** The values package.json allows for a setting that lists them. */
const settingEnum = (context, key) => context.extension.packageJSON.contributes.configuration.properties[`egmOffice.${key}`].enum;

/** The welcome screen's settings (settings.cjs): their current values and their choices. */
function settingsMessage(context) {
  const config = vscode.workspace.getConfiguration('egmOffice');
  const brought = extensionThemes();
  return {
    type: 'settings',
    uiLanguage: config.get('uiLanguage', 'auto'),
    language: config.get('language', 'ask'),
    languages: LANGUAGES.map(({ label, language }) => ({ id: language, label })),
    theme: resolveTheme(config.get('theme', 'random'), config.get('extensionTheme', ''), brought).theme,
    // As « Change the office theme » lists them: No theme, Random, the rooms, the extensions' themes.
    themes: ['none', 'random', ...settingEnum(context, 'theme').filter((id) => !['none', 'random', 'extension'].includes(id))],
    extensionThemes: brought.map((theme) => ({ id: theme.id, label: themeLabel(theme, uiLanguage()), extension: theme.extension })),
    // The theme pack is not installed: offered beside the list.
    moreThemes: !vscode.extensions.getExtension(THEME_PACK),
    renderer: config.get('renderer', 'vector'),
    renderers: settingEnum(context, 'renderer'),
    fontSize: fontSize(config.get('fontSize', 13)),
    notifications: config.get('notifications.system', true),
    // Of the project, not of VS Code; undefined (not offered) outside git.
    share: sharedState(projectShown()),
  };
}

/** The project the office is about: the action's, else the first open one. */
const projectShown = () => shown?.folder ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

/**
 * « Share EGM actions in Git »: changes the ignore rules only (share.cjs), after a confirmation;
 * committing, or taking out of git what is already followed, stays with the person.
 */
async function shareActions(context, on) {
  const t = tr();
  const folder = projectShown();
  const back = () => panel?.webview.postMessage(settingsMessage(context));
  if (typeof on !== 'boolean' || sharedState(folder) === undefined) return back();
  if (on) {
    const yes = t('share.confirm');
    if (await vscode.window.showWarningMessage(t('share.warning', { project: path.basename(folder) }), { modal: true, detail: t('share.warningDetail') }, yes) !== yes) return back();
  }
  try {
    setShared(folder, on);
  } catch (error) {
    vscode.window.showErrorMessage(t('settings.failed', { error: error.message }));
    return back();
  }
  back();
  if (on) {
    const rule = await stillIgnored(folder);
    if (rule) return vscode.window.showWarningMessage(t('share.stillIgnored', { rule }));
    return vscode.window.showInformationMessage(t('share.on'));
  }
  if (!await alreadyTracked(folder)) return vscode.window.showInformationMessage(t('share.off'));
  const command = 'git rm -r --cached .egm-office';
  const copy = t('share.copy');
  if (await vscode.window.showWarningMessage(t('share.tracked', { command }), copy) === copy) await vscode.env.clipboard.writeText(command);
  return undefined;
}

/** A setting changed on the welcome screen: saved where it already applies (workspace), else for the user. */
async function saveSetting(context, key, value) {
  const enums = Object.fromEntries(['uiLanguage', 'language', 'theme', 'renderer'].map((k) => [k, settingEnum(context, k)]));
  const updates = settingUpdates(key, value, { enums, themes: extensionThemes() });
  if (!updates) return;
  const config = vscode.workspace.getConfiguration('egmOffice');
  const target = config.inspect(key)?.workspaceValue !== undefined ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
  try {
    for (const [name, chosen] of updates) await config.update(name, chosen, target);
  } catch (error) {
    // settings.json not writable or not valid JSON: say it, and show the values still in force.
    vscode.window.showErrorMessage(tr()('settings.failed', { error: error.message }));
    panel?.webview.postMessage({ ...settingsMessage(context), force: true });
  }
}

/**
 * The theme the panel draws (egmOffice.theme). With « extension », the theme of another extension
 * that egmOffice.extensionTheme names; once that extension is gone, Random, said once. A room
 * moved to the theme pack: the pack's, or Random until it is installed, said once with a button
 * that installs the pack.
 */
const missingThemes = new Set();
function officeTheme() {
  const config = vscode.workspace.getConfiguration('egmOffice');
  const { theme, missing, moved } = resolveTheme(config.get('theme', 'random'), config.get('extensionTheme', ''), extensionThemes());
  if (moved && !missingThemes.has(moved)) {
    missingThemes.add(moved);
    const t = tr();
    const get = t('theme.getPack');
    vscode.window.showInformationMessage(t('theme.moved', { name: t(`theme.${moved}`) }), get).then((choice) => {
      if (choice === get) installThemePack();
    });
  }
  if (missing && !missingThemes.has(missing)) {
    missingThemes.add(missing);
    vscode.window.showWarningMessage(tr()('theme.missing', { id: missing }));
  }
  return theme;
}

/**
 * Models offered in the dunce's help, for the action's engine: the same lists as the pickers, the
 * Goldfish's model added when typed. Selected: the last one chosen for the help, else the Goldfish's.
 * `opinion`: for a colleague's opinion, with its own last choice.
 */
async function helperModels(context, engine, goldfishModel, opinion = false) {
  const t = tr();
  const models = [];
  const add = (id, label) => { if (id && !models.some((m) => m.id === id)) models.push({ id, label }); };
  if (engine === 'claude') for (const m of CLAUDE_MODELS) add(m.model, `${m.model} — ${t(m.key)}`);
  else add('auto', `auto — ${t(engine === 'codex' ? 'model.codexAuto' : 'model.copilotAuto')}`);
  if (engine === 'copilot') {
    try {
      for (const m of await vscode.lm.selectChatModels({ vendor: 'copilot' })) add(m.id, m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id);
    } catch { /* no language model access: auto and the Goldfish's model remain */ }
  }
  const last = context.globalState.get(`egmOffice.lastModel.${engine}.${opinion ? 'opinion' : 'helper'}`);
  add(goldfishModel, goldfishModel);
  add(last, last);
  const selected = models.some((m) => m.id === last) ? last : goldfishModel || models[0].id;
  return { models, selected, cost: t(opinion ? 'opinion.cost' : { claude: 'help.costClaude', codex: 'help.costCodex' }[engine] ?? 'help.costCopilot') };
}

/** How long Willy may work, for an advice or a document: Codex may run on a slower, local model. */
const willyTimeoutMs = (engine) => (engine === 'codex' ? 20 : 10) * 60_000;

/**
 * The dunce's help during a question of the Elephant (messages `help.*` of the panel). One agent
 * conversation per question, read-only, with the action's engine; `resume` continues the previous
 * one at a new question. Conversations are written in the run's `help/` folder.
 */
async function onHelp(context, message) {
  const live = current && !current.finished ? current : undefined;
  const help = live?.helper;
  const reply = (fields) => post({ type: 'help.reply', id: message.id, ...fields });
  if (message.type === 'help.stop' || message.type === 'help.close') {
    help?.controller?.abort();
    return;
  }
  if (message.type === 'help.open') {
    if (!live) return;
    const o = live.run.options;
    post({ type: 'help.models', ...await helperModels(context, o.engine ?? 'copilot', o.goldfishModel ?? o.model) });
    return;
  }
  if (message.type !== 'help.send') return;
  const t = tr();
  if (!live?.pendingAnswer || !help) return reply({ error: t('help.noQuestion') });
  const text = String(message.text ?? '').trim();
  if (!text) return;
  const mod = await engine(context).catch(() => undefined);
  if (!mod?.askHelper) return reply({ error: t('help.engineError') });
  help.controller?.abort();
  const controller = new AbortController();
  help.controller = controller;
  const o = live.run.options;
  const engineName = o.engine ?? 'copilot';
  const model = String(message.model || o.goldfishModel || o.model || 'auto');
  await context.globalState.update(`egmOffice.lastModel.${engineName}.helper`, model);
  // A new question starts a new conversation, unless the person resumes the previous one.
  const conversation = message.first && !message.resume ? undefined : help.last;
  let result;
  try {
    result = await mod.askHelper({
      engine: engineName, project: o.project, runDir: live.run.runDir, model, language: o.language, message: text,
      // The Goldfish's effort, with their model only: another model may not know that level.
      ...(model === (o.goldfishModel ?? o.model) && o.goldfishEffort ? { effort: o.goldfishEffort } : {}),
      conversation, newQuestion: !!(message.first && message.resume && conversation), readDirs: [o.runtime],
      timeoutMs: willyTimeoutMs(engineName), signal: controller.signal, bin: o.bin, binArgs: o.binArgs,
    });
  } catch (error) {
    if (help.controller === controller) reply({ error: String(error?.message ?? error) });
    return;
  }
  help.last = result.conversation;
  if (!help.all.some((c) => c.file === result.conversation.file)) help.all.push(result.conversation);
  else help.all = help.all.map((c) => (c.file === result.conversation.file ? result.conversation : c));
  // Stopped, or replaced by a newer message: the panel already moved on.
  if (result.stopped || help.controller !== controller) return;
  help.controller = undefined;
  const file = path.relative(o.project, result.conversation.file).split(path.sep).join('/');
  reply(result.error ? { error: result.error, file } : { text: result.text, file });
}

/**
 * A colleague's opinion on the question asked now (messages `opinion.*` of the panel): one agent
 * call writes a document in the run's `opinions/` folder, which the person reads and sends.
 */
async function onOpinion(context, message) {
  const live = current && !current.finished ? current : undefined;
  const state = live?.opinion;
  if (message.type === 'opinion.stop') return state?.controller?.abort();
  if (message.type === 'opinion.copy') {
    // Read again: the person may have changed the document in the editor.
    const target = typeof message.path === 'string' ? allowedFile(message.path) : undefined;
    if (!target) return undefined;
    await vscode.env.clipboard.writeText(fs.readFileSync(target, 'utf8'));
    return post({ type: 'opinion.copied' });
  }
  if (message.type === 'opinion.fill') return writeOpinion(context, message, (text) => EGMMarkdown.fillAnswers(text, message.changes), { filled: true });
  if (message.type === 'opinion.question') {
    return writeOpinion(context, message, (text) => EGMMarkdown.editQuestion(text, { ...message.op, language: shownLanguage() }));
  }
  if (message.type === 'opinion.delete') return deleteOpinion(message);
  if (message.type === 'opinion.new') return newOpinion();
  if (message.type === 'opinion.import') return importOpinion();
  if (!live) return undefined;
  const o = live.run.options;
  const shownFile = (made) => ({ file: path.relative(o.project, made.file).split(path.sep).join('/'), checks: made.checks });
  const mod = await engine(context).catch(() => undefined);
  if (message.type === 'opinion.open') {
    const last = mod?.lastOpinion?.(live.run.runDir, o.project);
    return post({
      type: 'opinion.state', ...await helperModels(context, o.engine ?? 'copilot', o.goldfishModel ?? o.model, true),
      heading: mod?.answerHeading?.(o.language), ...(last ? shownFile(last) : {}),
    });
  }
  if (message.type !== 'opinion.send') return undefined;
  const t = tr();
  const reply = (fields) => post({ type: 'opinion.reply', id: message.id, ...fields });
  if (!live.pendingAnswer) return reply({ error: t('opinion.noQuestion') });
  if (!mod?.askOpinion) return reply({ error: t('help.engineError') });
  state.controller?.abort();
  const controller = new AbortController();
  state.controller = controller;
  const engineName = o.engine ?? 'copilot';
  const model = String(message.model || o.goldfishModel || o.model || 'auto');
  await context.globalState.update(`egmOffice.lastModel.${engineName}.opinion`, model);
  try {
    const made = await mod.askOpinion({
      engine: engineName, project: o.project, runDir: live.run.runDir, model, language: o.language, note: String(message.note ?? ''),
      ...(model === (o.goldfishModel ?? o.model) && o.goldfishEffort ? { effort: o.goldfishEffort } : {}),
      readDirs: [o.runtime], timeoutMs: willyTimeoutMs(engineName), signal: controller.signal, bin: o.bin, binArgs: o.binArgs,
    });
    if (made.stopped || state.controller !== controller) return undefined;
    if (!made.error) postOpinions(o.project, live.run.runDir);
    if (made.error === 'parts') return reply({ error: t('opinion.badParts', { file: path.relative(o.project, made.raw).split(path.sep).join('/') }) });
    return reply(made.error ? { error: made.error } : shownFile(made));
  } catch (error) {
    return state.controller === controller ? reply({ error: String(error?.message ?? error) }) : undefined;
  }
}

/** The file of an opinion document of the action shown (its `opinions/` only), or undefined. */
function opinionFile(file) {
  const target = typeof file === 'string' ? allowedFile(file) : undefined;
  return target && shown?.runDir && path.relative(path.join(shown.runDir, 'opinions'), path.dirname(target)) === '' && /\.md$/i.test(target) ? target : undefined;
}

/** The working language of the action shown: the one its documents are written in. */
function shownLanguage() {
  try { return JSON.parse(fs.readFileSync(path.join(shown.runDir, 'run.json'), 'utf8')).language; } catch { return undefined; }
}

/** Removes a document from the list: to the system's trash, after a confirmation. */
async function deleteOpinion(message) {
  const t = tr();
  const target = opinionFile(message.path);
  const { folder, runDir } = shown ?? {};
  if (!target) return postOpinions(folder, runDir);
  const yes = t('opinion.deleteYes');
  if (await vscode.window.showWarningMessage(t('opinion.deleteAsk', { file: path.basename(target) }), { modal: true, detail: t('opinion.deleteDetail') }, yes) !== yes) return undefined;
  try {
    await vscode.workspace.fs.delete(vscode.Uri.file(target), { useTrash: true });
  } catch (error) {
    return vscode.window.showErrorMessage(t('opinion.deleteFailed', { error: error?.message ?? String(error) }));
  }
  // What is kept beside it stays: the document comes back in the list if it is taken out of the trash.
  if (shown.runDir === runDir) postOpinions(folder, runDir);
  return undefined;
}

/** « New questionnaire… »: an empty document in the action, whose questions are written in the viewer. */
async function newOpinion() {
  if (!shown?.runDir) return undefined;
  const { folder, runDir } = shown;
  const t = tr();
  const title = await vscode.window.showInputBox({ title: t('html.opinionNew'), prompt: t('opinion.newPrompt'), value: t('opinion.newDefault') });
  if (!title?.trim() || shown.runDir !== runDir) return undefined;
  let file;
  try {
    file = addOpinion(runDir, title.trim(), EGMMarkdown.newQuestions(title, shownLanguage()));
  } catch (error) {
    return vscode.window.showErrorMessage(t('ext.opinionUnreadable', { file: title, error: error?.message ?? String(error) }));
  }
  postOpinions(folder, runDir);
  return post({ type: 'opinions.show', path: path.relative(folder, file).split(path.sep).join('/'), created: true });
}

/** Changes a document from the viewer: `change` gives its new text, or why it cannot. */
async function writeOpinion(context, message, change, extra) {
  const target = opinionFile(message.path);
  let notice;
  // Unsaved changes in the editor would fight with what is written here: they are saved first.
  if (target && vscode.workspace.textDocuments.some((doc) => doc.isDirty && path.relative(doc.uri.fsPath, target) === '')) notice = 'unsaved';
  else {
    try {
      if (!target) throw new Error('not an opinion');
      const done = change(fs.readFileSync(target, 'utf8'));
      if (done.error) notice = done.error;
      else fs.writeFileSync(target, done.text, 'utf8');
    } catch {
      notice = 'missing';
    }
  }
  await sendFile(context, message, notice, extra);
  if (!notice) postOpinions(shown.folder, shown.runDir);
  return undefined;
}

/** « Open a reply received… »: a document sent back, picked anywhere, kept in the action and shown. */
async function importOpinion() {
  if (!shown?.runDir) return undefined;
  const { folder, runDir } = shown;
  const t = tr();
  const picked = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: t('ext.opinionOpen'), title: t('html.opinionImport'), filters: { Markdown: ['md', 'markdown', 'txt'] } });
  const file = picked?.[0]?.fsPath;
  if (!file) return undefined;
  let saved;
  try {
    if (fs.statSync(file).size > 1_000_000) throw new Error('too big');
    saved = saveReceivedOpinion(runDir, folder, file);
  } catch (error) {
    return vscode.window.showErrorMessage(t('ext.opinionUnreadable', { file: path.basename(file), error: String(error?.message ?? error) }));
  }
  // Another action may be shown since: the reply stays in the one it was opened from.
  if (shown.runDir !== runDir) return undefined;
  postOpinions(folder, runDir);
  return post({ type: 'opinions.show', path: path.relative(folder, saved).split(path.sep).join('/') });
}

async function onMessage(context, message) {
  if (typeof message?.type === 'string' && message.type.startsWith('opinion.')) return onOpinion(context, message);
  if (typeof message?.type === 'string' && message.type.startsWith('help.')) return onHelp(context, message);
  if (message?.type === 'closePanel') return vscode.commands.executeCommand('workbench.action.closePanel');
  // « Don't offer again »: the setting egmOffice.panelHint, turned back on in the settings.
  if (message?.type === 'panelHint.never') return vscode.workspace.getConfiguration('egmOffice').update('panelHint', false, vscode.ConfigurationTarget.Global);
  if (message?.type === 'ready') {
    panel?.webview.postMessage(panelConfig());
    // The offer to hide VS Code's bottom panel when the office is low (setting egmOffice.panelHint).
    panel?.webview.postMessage(panelHintMessage());
    // The footer: the running version, and an update the last check found.
    panel?.webview.postMessage(versionMessage(context));
    panelReady = true;
    if (!journal.messages.length && !current) journal.load(await lastRun(context));
    if (journal.messages.length) panel?.webview.postMessage({ type: 'restore', messages: journal.messages, running: !!current && !current.finished });
    if (journal.messages.length) postEarlier(shown?.folder, shown?.runDir);
    if (journal.messages.length && journal.activity.length) panel?.webview.postMessage({ type: 'activity', items: journal.activity });
    panel?.webview.postMessage(settingsMessage(context));
    // No action in this project yet: how EGM goes, step by step, and how to start.
    if (!journal.messages.length && !current && !pendingDemo && !pendingAsk) panel?.webview.postMessage({ type: 'welcome' });
    if (pendingDemo) panel?.webview.postMessage({ type: 'demo', name: pendingDemo });
    pendingDemo = undefined;
    if (pendingAsk) panel?.webview.postMessage(pendingAsk.message);
    return undefined;
  }
  if (message?.type === 'asked') {
    if (pendingAsk && message.id === pendingAsk.id) pendingAsk.resolve(message.cancel ? undefined : String(message.text ?? '').trim());
    return undefined;
  }
  if (message?.type === 'pathsNoBox') return vscode.window.showWarningMessage(tr()('ext.addPathNoBox'));
  if (message?.type === 'update') return updateFromPanel(context);
  if (message?.type === 'setting') return saveSetting(context, message.key, message.value);
  if (message?.type === 'settings.share') return shareActions(context, message.value);
  if (message?.type === 'settings.read') return panel?.webview.postMessage(settingsMessage(context));
  if (message?.type === 'settings.themes') return installThemePack();
  if (message?.type === 'settings.all') return vscode.commands.executeCommand('workbench.action.openSettings', `@ext:${context.extension.id}`);
  if (message?.type === 'start') return start(context);
  if (message?.type === 'next.start' && typeof message.workflow === 'string') return start(context, message);
  if (message?.type === 'copy' && typeof message.text === 'string') return vscode.env.clipboard.writeText(message.text);
  // « Resume this action » (What next?): the action shown, completed, without the list.
  if (message?.type === 'resume') return resumeRun(context, message.shown === true ? shown : undefined);
  if (message?.type === 'stop') return stop();
  if (message?.type === 'export') return exportJournal();
  // The demo's questions and end: notified like a real action's, to try the notifications.
  if (message?.type === 'demo.notify' && ['gate', 'question', 'run.end'].includes(message.event?.type)) {
    return notifyEvent(message.event, { label: String(message.label ?? ''), project: '' });
  }
  if (message?.type === 'answer') answerCurrent(String(message.text ?? ''));
  if (message?.type === 'approval' && typeof message.id === 'string') {
    // The person's choice for a command of the Elephant (see OfficeRun.answerApproval).
    current?.run.answerApproval?.(message.id, message.allow === true, typeof message.message === 'string' ? message.message.trim() || undefined : undefined, message.always === true);
  }
  if (message?.type === 'open' && typeof message.path === 'string') {
    const target = allowedFile(message.path) ?? namedFile(message.path);
    if (target) vscode.window.showTextDocument(vscode.Uri.file(target), { preview: true, viewColumn: vscode.ViewColumn.One });
    else vscode.window.showWarningMessage(tr()('ext.fileNotFound', { file: message.path }));
  }
  if (message?.type === 'read' && typeof message.path === 'string') {
    // Remembered for a reopened panel: this envelope stays open until a newer report arrives.
    journal.markSeen(message.path);
    await sendFile(context, message);
  }
  if (message?.type === 'comment' && typeof message.path === 'string') {
    // A comment for the Elephant (<!-- -->) added, changed or removed in the viewer: in one of
    // the documents it wrote only.
    const target = allowedFile(message.path);
    let notice;
    if (!isLeadDocument(message.path)) {
      await sendFile(context, message, 'notLead');
      return undefined;
    }
    try {
      const done = EGMMarkdown.editComment(fs.readFileSync(target, 'utf8'), message);
      if (done.error) notice = done.error;
      else fs.writeFileSync(target, done.text, 'utf8');
    } catch {
      notice = 'missing';
    }
    await sendFile(context, message, notice);
  }
  return undefined;
}

/**
 * « Add the path to EGM Office » (explorer and tab context menus): the paths of the files chosen,
 * put in the office's text box (a drag from VS Code's explorer never reaches the panel).
 */
function addPaths(uri, uris) {
  const paths = (Array.isArray(uris) && uris.length ? uris : [uri]).filter((item) => item instanceof vscode.Uri).map((item) => item.fsPath);
  if (!paths.length) return undefined;
  if (!panel) return vscode.window.showWarningMessage(tr()('ext.addPathNoBox'));
  panel.reveal(undefined, false);
  return panel.webview.postMessage({ type: 'insertPaths', paths });
}

/**
 * « Attach files… » and « Attach folders… » (context menu of the office's text boxes,
 * `data-vscode-context`): the paths of the files, or folders, picked anywhere on the disk, put at
 * the cursor of the box. Two entries: on Windows and Linux one picker cannot offer both.
 */
async function attachFiles(folders = false) {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
  const picked = await vscode.window.showOpenDialog({ canSelectFiles: !folders, canSelectFolders: folders, canSelectMany: true, openLabel: tr()('ext.attachLabel'), defaultUri: folder });
  if (picked?.length) return addPaths(undefined, picked);
  panel?.reveal(undefined, false);
  return undefined;
}

/** A document the Elephant wrote in the action shown (a `deliverable` event the panel was sent). */
function isLeadDocument(file) {
  return journal.messages.some((message) => (message.type === 'event' ? [message.event] : message.type === 'history' ? message.events ?? [] : [])
    .some((event) => event?.type === 'deliverable' && event.path === file));
}

/** The file asked by the viewer, read again (with `notice` when a comment could not be saved). */
async function sendFile(context, message, notice, extra = {}) {
  const target = allowedFile(message.path);
  let text = '';
  try {
    text = target ? fs.readFileSync(target, 'utf8') : '';
  } catch { /* unreadable: shown as missing */ }
  // The file is read from the disk: changes not saved yet in the editor are not in what is shown.
  if (!notice && target && vscode.workspace.textDocuments.some((doc) => doc.isDirty && path.relative(doc.uri.fsPath, target) === '')) notice = 'unsaved';
  const mod = text ? await engine(context).catch(() => undefined) : undefined;
  post({
    type: 'report', path: message.path, title: message.title, summary: mod && text ? mod.summarizeReport(text) : message.summary,
    text: text.length > 300_000 ? `${text.slice(0, 300_000)}

${tr()('ext.truncated')}` : text, found: !!target, notice, ...extra,
  });
}

/**
 * The panel messages of the most recent action of the open projects, read from its files: after
 * VS Code is reopened the panel shows it as it was left (paused, stopped…), journal and files.
 */
async function lastRun(context) {
  let mod;
  try {
    mod = await engine(context);
  } catch {
    enginePromise = undefined;
    return [];
  }
  const latest = (vscode.workspace.workspaceFolders ?? [])
    .flatMap((f) => mod.listRuns(f.uri.fsPath).slice(0, 1).map((run) => ({ run, folder: f.uri.fsPath })))
    .sort((a, b) => b.run.updated.localeCompare(a.run.updated))[0];
  if (!latest) return [];
  const { run, folder } = latest;
  shown = { folder, runDir: run.runDir };
  return restoredTranscript(run, folder);
}

/** What the panel is told to show an earlier action again, with « What next? » when it finished. */
function restoredTranscript(run, folder) {
  const history = readHistory(run.runDir);
  const messages = restoreMessages(run, history, folder, {
    label: labelOf(run.workflow),
    engine: ENGINE_LABELS[run.engine ?? 'copilot'],
  });
  messages.push(flowMessage(run.workflow, run.args, deliverablesOf(history), run.status, folder, run.runDir));
  if (run.status === 'done') messages.push(nextMessage(run.workflow, run.args, history, folder));
  return messages;
}

/**
 * « Export »: the journal of the action shown, written as a Markdown file where the person
 * chooses (by default `journal.md` in the run's folder), then opened.
 */
async function exportJournal() {
  const t = tr();
  const runDir = shown?.runDir;
  let record;
  try {
    record = runDir && JSON.parse(fs.readFileSync(path.join(runDir, 'run.json'), 'utf8'));
  } catch { /* no run file: nothing to export */ }
  if (!record) {
    vscode.window.showInformationMessage(t('ext.exportNone'));
    return;
  }
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(runDir, 'journal.md')),
    filters: { Markdown: ['md'] },
    saveLabel: t('ext.exportSave'),
    title: t('ext.exportSave'),
  });
  if (!uri) return;
  try {
    const text = transcriptMarkdown({
      record, events: readHistory(runDir), folder: shown.folder, target: uri.fsPath, t,
      label: labelOf(record.workflow, t), engine: ENGINE_LABELS[record.engine ?? 'copilot'], help: helpFiles(runDir),
      // The agents' live activity, while VS Code still has it in memory (it is never written to disk).
      activity: journal.activity,
    });
    fs.writeFileSync(uri.fsPath, text, 'utf8');
    await vscode.window.showTextDocument(uri, { preview: true, viewColumn: vscode.ViewColumn.One });
  } catch (error) {
    vscode.window.showErrorMessage(t('ext.exportFailed', { error: error?.message ?? String(error) }));
  }
}

/** The engine's version as it says it itself, or why it could not be asked. */
function engineVersion(engineName) {
  const bin = detectEngine(engineName);
  if (!bin) return Promise.resolve('not found');
  const script = /\.(cmd|bat)$/i.test(bin);
  return new Promise((resolve) => {
    execFile(script ? `"${bin}"` : bin, ['--version'], { timeout: 10_000, windowsHide: true, shell: script }, (error, stdout) => {
      resolve(String(stdout ?? '').trim().slice(0, 200) || `unknown (${error?.code ?? error?.message ?? 'no output'})`);
    });
  });
}

/**
 * « Archive an action for analysis »: one action of the project (the one shown comes first) as a
 * zip, with its documents if wanted. Nothing is sent: the person reads it over and sends it.
 */
async function exportArchive(context) {
  const t = tr();
  const folder = shown?.folder ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const mod = folder && await loadEngine(context);
  const own = (run) => !!shown?.runDir && path.relative(run.runDir, shown.runDir) === '';
  const runs = mod ? mod.listRuns(folder).sort((a, b) => Number(own(b)) - Number(own(a))) : [];
  if (!runs.length) return vscode.window.showInformationMessage(t('ext.exportNone'));
  const items = runs.map((run) => ({
    label: `${labelOf(run.workflow, t)} — ${new Date(run.updated).toLocaleString(t.locale, { dateStyle: 'short', timeStyle: 'short' })}`,
    description: `${statusWord(run.status, t)} · ${ENGINE_LABELS[run.engine ?? 'copilot']}`, detail: run.args || undefined, run,
  }));
  const picked = items.length === 1 ? items[0] : await vscode.window.showQuickPick(items, { title: t('archive.title'), placeHolder: t('archive.which'), matchOnDetail: true });
  if (!picked) return undefined;
  const { run } = picked;
  const events = readHistory(run.runDir);
  const documents = runDocuments(events, folder);
  // Asked every time: this is where the person learns what the archive holds.
  const content = await vscode.window.showQuickPick([
    ...(documents.length ? [{ label: t('archive.withDocuments'), detail: t('archive.withDocumentsDetail', { files: documents.join(', ') }), documents }] : []),
    { label: t('archive.runOnly'), detail: t('archive.runOnlyDetail'), documents: [] },
  ], { title: t('archive.title'), placeHolder: t('archive.warning'), ignoreFocusOut: true });
  if (!content) return undefined;
  const downloads = path.join(os.homedir(), 'Downloads');
  const uri = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(fs.existsSync(downloads) ? downloads : path.join(folder, '.egm-office'), `egm-office-${path.basename(run.runDir)}.zip`)),
    filters: { Zip: ['zip'] }, saveLabel: t('archive.save'), title: t('archive.title'),
  });
  if (!uri) return undefined;
  try {
    const config = vscode.workspace.getConfiguration('egmOffice');
    // Named one by one: the notification settings hold keys and addresses.
    const settings = Object.fromEntries(['engine', 'language', 'uiLanguage', 'maxParallel', 'goldfishTimeoutMinutes', 'elephantCommands', 'theme'].map((key) => [key, config.get(key)]));
    const diagnostics = {
      created: new Date().toISOString(), extension: context.extension.packageJSON.version, vscode: vscode.version,
      system: `${process.platform} ${os.release()} ${process.arch}`, node: process.version, egm: installedVersion(findRuntime(folder)) ?? 'unknown',
      engine: run.engine ?? 'copilot', engineVersion: await engineVersion(run.engine ?? 'copilot'), settings,
    };
    fs.writeFileSync(uri.fsPath, zip(archiveEntries({ runDir: run.runDir, folder, documents: content.documents, diagnostics, activity: own(run) ? journal.activity : [] })));
  } catch (error) {
    return vscode.window.showErrorMessage(t('archive.failed', { error: error?.message ?? String(error) }));
  }
  const reveal = t('archive.reveal');
  if (await vscode.window.showInformationMessage(t('archive.done', { file: path.basename(uri.fsPath) }), reveal) === reveal) {
    await vscode.commands.executeCommand('revealFileInOS', uri);
  }
  return undefined;
}

/** A file the panel may show or open: inside the shown project or run folder only. */
function allowedFile(relativeOrAbsolute) {
  const project = shown?.folder ?? (vscode.workspace.workspaceFolders ?? [])[0]?.uri.fsPath;
  if (!project) return undefined;
  const target = path.resolve(project, relativeOrAbsolute);
  const roots = [project, shown?.runDir].filter(Boolean);
  const inside = roots.some((root) => {
    const rel = path.relative(root, target);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  });
  return inside && fs.existsSync(target) && fs.statSync(target).isFile() ? target : undefined;
}

/** A document the Elephant names without its folder, in a question or the journal, or undefined. */
function namedFile(name) {
  if (!shown?.folder || path.isAbsolute(name)) return undefined;
  for (const file of namedDocuments(name, readHistory(shown.runDir), shown.folder)) {
    const target = allowedFile(file);
    if (target) return target;
  }
  return undefined;
}

function stop() {
  if (!current) return;
  current.run.stop();
  current.helper?.controller?.abort();
  current.opinion?.controller?.abort();
  current.pendingAnswer?.('');
}

/**
 * `preset`: an action suggested by « What next? » ({ workflow, target, report, document, source }):
 * no action to pick, and the documents it names are not asked again. Engine, models and language
 * are still picked: the person sets it up and confirms as for any other action.
 */
async function start(context, preset) {
  if (current && !current.finished) {
    vscode.window.showWarningMessage(tr()('ext.busyStart'));
    openPanel(context);
    return;
  }
  const t = tr();
  const suggested = preset && ACTIONS.find((a) => a.workflow === preset.workflow);
  // The action first: the demo, at the bottom, needs no folder, EGM install nor engine.
  const action = suggested ? actionText(suggested, t) : await vscode.window.showQuickPick([
    // Each skill's icon, from EGM (media/skills/README.md); the demos keep their play icon.
    ...ACTIONS.map((a) => ({ ...actionText(a, t), description: a.workflow, iconPath: actionIcon(context, a.workflow) })),
    { label: t('demo.separator'), kind: vscode.QuickPickItemKind.Separator },
    ...demoItems(t),
  ], { title: t('start.title'), placeHolder: t('start.placeholder') });
  if (!action) return;
  if (action.demo) return playDemo(context, action.demo);
  const project = await projectWithEgm(context);
  if (!project) return;
  const { folder, runtime } = project;
  const engine = configuredEngine();
  if (!engineBinary(engine)) return;
  const model = await pickModel(context, engine, 'lead');
  if (!model) return;
  const effort = await pickEffort(context, engine, 'lead', model);
  if (!effort) return;
  const goldfishModel = await pickModel(context, engine, 'goldfish', model);
  if (!goldfishModel) return;
  const goldfishEffort = await pickEffort(context, engine, 'goldfish', goldfishModel, effort);
  if (!goldfishEffort) return;
  const language = await pickLanguage(context);
  if (!language) return;
  const asked = await askArgs(context, action, folder, engine, suggested ? existing(folder, preset) : {});
  if (asked === undefined) return;
  // A resolve may go on in the session of the action that wrote its document (pickWriterSession).
  const { args, continueSession } = typeof asked === 'object' ? asked : { args: asked };
  const mod = await loadEngine(context);
  if (!mod) return;
  // Another action started or resumed while this one was being chosen.
  if (current && !current.finished) return;
  launch(context, mod, { folder, runtime, engine, workflow: action.workflow, label: action.label, args, model, goldfishModel, effort, goldfishEffort, language, continueSession });
}

/** "model X", or "elephant X · goldfish Y" when they differ. */
function models(lead, goldfish, t = tr()) {
  return lead === goldfish ? t('models.one', { model: lead }) : t('models.both', { lead, goldfish });
}

/** " · effort high", or " · effort high / medium" (Elephant / Goldfish); nothing when left to the tool. */
function efforts(run, t = tr()) {
  const lead = run.effort || 'auto';
  const goldfish = run.goldfishEffort || 'auto';
  if (lead === 'auto' && goldfish === 'auto') return '';
  return ` · ${t('effort.summary', { effort: lead === goldfish ? lead : `${lead} / ${goldfish}` })}`;
}

/** A run status in words ("finished", "stopped"…). */
function statusWord(status, t = tr()) {
  const key = `status.${status}`;
  const word = t(key);
  return word === key ? status : word;
}

async function loadEngine(context) {
  try {
    return await engine(context);
  } catch (error) {
    enginePromise = undefined;
    vscode.window.showErrorMessage(tr()('ext.engineError', { error: error?.message ?? error }));
    return undefined;
  }
}

/** Where the person's approvals are kept: VS Code's storage, out of the project the Elephant writes in. */
function approvalsRoot(context) {
  return path.join(context.globalStorageUri.fsPath, 'approvals');
}

/**
 * Starts a new run, or continues one when `resume` is set (same lead session, same folder, same
 * engine). Returns undefined when the engine's executable cannot be found.
 */
function launch(context, mod, { folder, runtime, engine = configuredEngine(), workflow, label, args, model, goldfishModel = model, effort, goldfishEffort, language, resume, continueSession, history }) {
  const settings = vscode.workspace.getConfiguration('egmOffice');
  const bin = engineBinary(engine);
  if (!bin) return undefined;
  openPanel(context);
  // helper: the dunce's conversations during this action's questions (see onHelp).
  const state = { finished: false, pendingAnswer: undefined, helper: { last: undefined, all: [], controller: undefined }, opinion: { controller: undefined } };
  const run = new mod.OfficeRun({
    project: folder,
    runtime,
    engine,
    workflow,
    args,
    model,
    goldfishModel,
    effort,
    goldfishEffort,
    language,
    resume,
    continueSession,
    maxParallel: settings.get('maxParallel', 8),
    // Claude Code, Copilot CLI and Codex CLI: the Elephant's shell commands, each one allowed or refused in the panel.
    commands: settings.get('elephantCommands', 'ask') === 'never' ? 'never' : 'ask',
    approvalsRoot: approvalsRoot(context),
    leadTimeoutMs: 20 * 60_000,
    goldfishTimeoutMs: goldfishTimeoutMs(settings),
    maxTurns: 60,
    bin,
    answer: () => new Promise((resolve) => { state.pendingAnswer = resolve; }),
  });
  current = Object.assign(state, { run });
  shown = { folder, runDir: run.runDir };
  post({ type: 'reset', action: label, workflow, model, goldfishModel, language, help: true, engine: ENGINE_LABELS[engine], project: path.basename(folder), resumed: !!resume });
  if (history?.length) post({ type: 'history', events: history.map((event) => relativize(event, folder)) });
  // A resumed action keeps its latest conversation with the dunce (read back from help/NN.md):
  // « Resume the previous conversation » still works after VS Code was reloaded.
  const previousHelp = resume ? mod.lastHelperConversation?.(run.runDir) : undefined;
  if (previousHelp) {
    state.helper.last = previousHelp.conversation;
    state.helper.all.push(previousHelp.conversation);
    post({ type: 'help.previous', entries: previousHelp.entries });
  }
  // The frieze of EGM's path, again each time the action writes a document.
  const wrote = deliverablesOf(history ?? []);
  post(flowMessage(workflow, args, wrote, 'running', folder, run.runDir));
  run.on('event', (event) => {
    post({ type: 'event', event: relativize(event, folder) });
    notifyEvent(event, { label, project: path.basename(folder) });
    // The model an alias (or auto) stood for: shown after it in the next choice of model.
    if (event?.type === 'model' && typeof event.requested === 'string' && typeof event.model === 'string') {
      context.globalState.update(`egmOffice.seenModel.${engine}.${event.requested}`, event.model);
    }
    if (event?.type === 'deliverable' && typeof event.path === 'string') {
      wrote.push(event.path);
      post(flowMessage(workflow, args, wrote, 'running', folder, run.runDir));
    }
  });
  run.on('activity', (item) => journal.publishActivity({ ...item, ts: Date.now() }));
  const endHelp = () => {
    state.opinion.controller?.abort();
    state.helper.controller?.abort();
    for (const conversation of state.helper.all) mod.forgetHelper?.(conversation);
  };
  const done = run.start().then((status) => {
    state.finished = true;
    endHelp();
    // « What next? »: the steps EGM suggests after a finished action (not after a stop or a failure).
    post(flowMessage(workflow, args, wrote, status, folder, run.runDir));
    if (status === 'done') post(nextMessage(workflow, args, readHistory(run.runDir), folder));
    const notify = status === 'done' ? vscode.window.showInformationMessage : vscode.window.showWarningMessage;
    const t = tr();
    // A finished action completed (« Complete it »): its end, a stop included, offers to go back.
    // Ended on its own (`done`), the copy goes once that notification is closed without the undo:
    // the action is finished again, nothing more to undo.
    const undo = canUndoResume(run.runDir) ? t('resume.undo') : undefined;
    const stamp = beforeResumeStamp(run.runDir);
    notify(t('ext.ended', { label, status: statusWord(status, t) }) + (status === 'done' ? '' : t('ext.canResume')), ...(undo ? [undo] : []))
      .then((picked) => {
        if (picked && picked === undo) return undoResumeOf(context, run.runDir, folder);
        if (undo && status === 'done') {
          try {
            dropBeforeResume(run.runDir, stamp);
          } catch {
            // Left in place: offered again in « Resume ».
          }
        }
        return undefined;
      });
    return status;
  }, (error) => {
    state.finished = true;
    endHelp();
    post({ type: 'event', event: { type: 'lead.error', turn: 0, detail: String(error?.message ?? error) } });
    vscode.window.showErrorMessage(tr()('ext.failed', { message: error?.message ?? error }));
    return 'failed';
  });
  state.done = done;
  return { run, state, done, folder, label };
}

/** The notification settings (egmOffice.notifications.*). */
function notificationSettings() {
  const c = vscode.workspace.getConfiguration('egmOffice.notifications');
  return {
    system: c.get('system', true),
    onlyWhenUnfocused: c.get('onlyWhenUnfocused', true),
    apprise: {
      enabled: c.get('apprise.enabled', false),
      server: c.get('apprise.server', ''),
      key: c.get('apprise.key', ''),
      urls: c.get('apprise.urls', ''),
      tag: c.get('apprise.tag', ''),
    },
  };
}

/** Channels whose failure was already shown in this session: one warning each, not one per question. */
const notifyWarned = new Set();

/** Notifies a question of the Elephant, a command to approve, or the end of the action. */
function notifyEvent(event, { label, project }, { force = false, only } = {}) {
  const notify = require('./notify.cjs');
  const t = tr();
  const message = notify.messageFor(event, { label, project, t, statusWord });
  if (!message) return Promise.resolve([]);
  const settings = notificationSettings();
  // A test of one channel (a link in its setting): that channel alone, even turned off.
  if (only === 'system') Object.assign(settings, { system: true, apprise: { ...settings.apprise, enabled: false } });
  if (only === 'apprise') Object.assign(settings, { system: false, apprise: { ...settings.apprise, enabled: true } });
  return notify.send(message, settings, { focused: !!vscode.window.state?.focused, force }).then((errors) => {
    for (const { channel, error } of errors) {
      if (!force && notifyWarned.has(channel)) continue;
      notifyWarned.add(channel);
      vscode.window.showWarningMessage(t('notify.failed', { channel: t(`notify.channel.${channel}`), error }));
    }
    return errors;
  });
}

/**
 * « Test the notifications »: sends one on every channel turned on, even with VS Code in front;
 * `only` ('system' or 'apprise', from the link in that setting): that channel alone.
 */
async function testNotifications(only) {
  const t = tr();
  const settings = notificationSettings();
  if (only !== 'system' && only !== 'apprise') only = undefined;
  if (!only && !settings.system && !settings.apprise.enabled) {
    vscode.window.showInformationMessage(t('notify.noneEnabled'));
    return;
  }
  const errors = await notifyEvent({ type: 'question', question: t('notify.testBody') }, { label: t('notify.testLabel'), project: '' }, { force: true, only });
  if (!errors.length) vscode.window.showInformationMessage(t('notify.testSent'));
}

/** Answers the pending gate or question, from the panel. */
function answerCurrent(text, shown) {
  if (!current?.pendingAnswer) return false;
  const resolve = current.pendingAnswer;
  current.pendingAnswer = undefined;
  post({ type: 'answered', text: shown ?? text });
  resolve(String(text ?? ''));
  return true;
}

/**
 * Shows an earlier run as it was left, without running anything: journal, Goldfish, documents,
 * the office asleep (as lastRun does when VS Code is reopened).
 */
function showRun(context, run, folder) {
  shown = { folder, runDir: run.runDir };
  journal.clearActivity(); // another run's
  journal.load(restoredTranscript(run, folder));
  const ready = panelReady;
  openPanel(context);
  // A panel still loading gets the journal on its 'ready'.
  if (ready && panel) panel.webview.postMessage({ type: 'restore', messages: journal.messages, running: false });
  if (ready) postEarlier(folder, run.runDir);
}

/**
 * Lists the project's earlier runs and continues the chosen one on its own lead session. `own`
 * ({ folder, runDir }): that run, to be completed (« Resume this action »), nothing listed; the
 * list all the same when it is gone.
 */
async function resumeRun(context, own) {
  const t = tr();
  if (current && !current.finished) {
    vscode.window.showWarningMessage(t('ext.busyResume'));
    openPanel(context);
    return;
  }
  // A launch being prepared in the panel (a brainstorm's idea asked) gives way to the resume.
  cancelAsk();
  const ownRuntime = own?.folder && own.runDir ? findRuntime(own.folder) : undefined;
  const project = ownRuntime ? { folder: own.folder, runtime: ownRuntime } : await projectWithEgm(context);
  if (!project) return;
  const { folder, runtime } = project;
  const mod = await loadEngine(context);
  if (!mod) return;
  const runs = mod.listRuns(folder);
  if (runs.length === 0) {
    vscode.window.showInformationMessage(t('ext.noRuns'));
    return;
  }
  const date = (iso) => new Date(iso).toLocaleString(t.locale, { dateStyle: 'short', timeStyle: 'short' });
  const items = runs.map((run) => ({
    label: `${labelOf(run.workflow, t)} — ${date(run.updated)}`,
    iconPath: actionIcon(context, run.workflow),
    description: `${statusWord(run.status === 'done' && !isFinished(run, readHistory(run.runDir)) ? 'paused' : run.status, t)} · ${t.n('turns', run.turns)} · ${ENGINE_LABELS[run.engine ?? 'copilot']} · ${models(run.model, run.goldfishModel ?? run.model, t)}${efforts(run, t)} · ${run.language}`,
    detail: run.args || undefined,
    run,
  }));
  const direct = ownRuntime ? items.find((item) => path.relative(item.run.runDir, own.runDir) === '') : undefined;
  const picked = direct ?? await vscode.window.showQuickPick(items, { title: t('resume.title'), placeHolder: t('resume.placeholder'), matchOnDetail: true });
  if (!picked) return;
  // A finished action (not paused): complete it with the Elephant, or only look at it, asleep,
  // its journal and files in reach, as after VS Code is reopened (no request). Asked from the chat
  // too: a message written by the agent does not mean the person wants to go on.
  // Completed from a finished state earlier (« Complete it »): it can go back to that state.
  const undoable = canUndoResume(picked.run.runDir);
  const undoItem = { label: t('resume.undo'), detail: t('resume.undoDetail'), undo: true };
  const finished = isFinished(picked.run, readHistory(picked.run.runDir));
  if (direct) {
    // Asked for by name: completed. « Undo the resume » stays in « Resume » and at its end.
  } else if (finished) {
    const choice = await vscode.window.showQuickPick([
      { label: t('resume.consult'), detail: t('resume.consultDetail'), complete: false },
      { label: t('resume.complete'), detail: t('resume.completeDetail'), complete: true },
      ...(undoable ? [undoItem] : []),
    ], { title: t('resume.finishedTitle', { label: picked.label }), placeHolder: t('resume.finishedPlaceholder'), ignoreFocusOut: true });
    if (!choice) return;
    if (choice.undo) return undoResumeOf(context, picked.run.runDir, folder);
    if (!choice.complete) {
      showRun(context, picked.run, folder);
      return;
    }
  } else if (undoable) {
    const choice = await vscode.window.showQuickPick([
      { label: t('resume.again'), detail: t('resume.againDetail') },
      undoItem,
    ], { title: t('resume.finishedTitle', { label: picked.label }), placeHolder: t('resume.undoPlaceholder'), ignoreFocusOut: true });
    if (!choice) return;
    if (choice.undo) return undoResumeOf(context, picked.run.runDir, folder);
  }
  // Stopped on a question of the Elephant, nothing changed since: the question is asked again as it
  // was, without a lead turn (no request); what the person wants to say goes into their answer.
  const pending = mod.pendingQuestion?.(picked.run.runDir, folder);
  const message = pending ? '' : await vscode.window.showInputBox({
    title: t('resume.messageTitle'),
    prompt: t('resume.messagePrompt'),
    placeHolder: t('resume.messagePlaceholder'),
    ignoreFocusOut: true,
  });
  if (message === undefined) return;
  const { run } = picked;
  // Same models (the lead session belongs to its model), but the efforts may change: for instance
  // after a model refused a level. The action's own come first; Enter keeps them.
  const engine = run.engine ?? 'copilot';
  const effort = await pickEffort(context, engine, 'lead', run.model, 'auto', run.effort || 'auto');
  if (!effort) return;
  const goldfishEffort = await pickEffort(context, engine, 'goldfish', run.goldfishModel ?? run.model, effort, run.goldfishEffort || 'auto');
  if (!goldfishEffort) return;
  // Another action started meanwhile (« Start an action » chosen during these questions).
  if (current && !current.finished) return;
  // « Complete it »: the finished run's folder is kept first, for « Undo the resume ».
  if (finished) {
    try {
      saveBeforeResume(run.runDir);
    } catch {
      // No copy: the resume goes on, without the undo.
    }
  }
  return launch(context, mod, {
    // Same engine as the earlier part: its lead session only exists in that CLI.
    folder, runtime, engine, workflow: run.workflow, args: run.args, model: run.model,
    goldfishModel: run.goldfishModel ?? run.model, effort, goldfishEffort, language: run.language,
    label: labelOf(run.workflow, t),
    resume: { runDir: run.runDir, sessionId: run.sessionId, message, pending },
    history: readHistory(run.runDir),
  });
}

/**
 * « Undo the resume »: the run goes back to what it was before « Complete it » (its journal,
 * state, turns and reports; see restore.cjs). Asked first: the Elephant is stopped if it is still
 * at work, the documents it changed meanwhile stay as they are, and its session keeps the resume.
 */
async function undoResumeOf(context, runDir, folder) {
  const t = tr();
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(path.join(runDir, 'run.json'), 'utf8'));
    } catch {
      return undefined;
    }
  };
  const label = labelOf(read()?.workflow, t);
  const confirm = t('resume.undo');
  if (await vscode.window.showWarningMessage(t('ext.undoConfirm', { label }), { modal: true }, confirm) !== confirm) return;
  const running = current && !current.finished ? current : undefined;
  if (running && path.relative(running.run.runDir, runDir) === '') {
    stop();
    await running.done;
  }
  const mod = await loadEngine(context);
  if (!mod) return;
  try {
    if (!undoResume(runDir)) return;
    // What the resume was allowed to run goes with it: the action asks again.
    mod.forgetApprovals(runDir, approvalsRoot(context));
  } catch (error) {
    vscode.window.showErrorMessage(t('ext.undoFailed', { error: String(error?.message ?? error) }));
    return;
  }
  const record = read();
  // Shown again, asleep, unless another action is at work in the panel.
  if (record && !(current && !current.finished)) showRun(context, { ...record, runDir }, folder);
  vscode.window.showInformationMessage(t('ext.undoDone', { label }));
}

/** The companion, a phone that follows the action (companion/): its code is read only when it is needed. */
let companionWindow;
function companion(context) {
  companionWindow ??= require('./companion/window.cjs').createCompanionWindow({ vscode, context, tr, language: uiLanguage });
  return companionWindow;
}

/** When the companion is on; or off with a link left, turned off while VS Code was closed: it is then removed. */
async function refreshCompanion(context) {
  const enabled = vscode.workspace.getConfiguration('egmOffice').get('companion.enabled', false);
  if (companionWindow || enabled || await context.secrets.get('egmOffice.companion.link')) await companion(context).refresh();
}

function activate(context) {
  // The office never stays a preview tab, however it was opened or moved.
  if (vscode.window.tabGroups?.onDidChangeTabs) {
    context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(() => { if (officePreviewTab()) keepOfficeTab(); }));
  }
  // Visible entry point: the scene only exists in the EGM Office panel, not in Copilot Chat.
  const button = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  button.text = '$(organization) EGM Office';
  const tooltip = () => tr()('ext.statusTooltip', { engine: ENGINE_LABELS[configuredEngine()] });
  button.tooltip = tooltip();
  button.command = 'egmOffice.open';
  button.show();
  // A little after startup: the notification at most once a day; the other times, a silent check
  // that only keeps the latest version for the panel's footer (its « Update to … » link).
  if (vscode.workspace.getConfiguration('egmOffice').get('checkUpdates', true)) {
    const due = Date.now() - context.globalState.get(LAST_UPDATE_CHECK, 0) > 24 * 60 * 60 * 1000;
    const timer = setTimeout(() => {
      if (due) {
        context.globalState.update(LAST_UPDATE_CHECK, Date.now());
        checkForUpdate(context);
      } else {
        findUpdate(context.extension.packageJSON.version).then((update) => rememberLatest(context, update), () => {});
      }
    }, 10000);
    context.subscriptions.push({ dispose: () => clearTimeout(timer) });
  }
  // The window reopened on the folder chosen by openProjectFolder: go on with the EGM install.
  const pending = context.globalState.get(PENDING_INIT);
  if (pending) {
    context.globalState.update(PENDING_INIT, undefined);
    const opened = (vscode.workspace.workspaceFolders ?? []).some((f) => path.relative(f.uri.fsPath, pending) === '');
    if (opened && !findRuntime(pending)) offerEgmInstall(context, pending);
  }
  // EGM older than this extension in an open project: offer to update it.
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    offerEgmUpdate(context, folder.uri.fsPath, findRuntime(folder.uri.fsPath));
  }
  refreshCompanion(context).catch(() => {}); // no secret storage: no companion, and nothing else is concerned
  context.subscriptions.push(
    button,
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('egmOffice.companion')) refreshCompanion(context).catch(() => {});
      if (e.affectsConfiguration('egmOffice.engine') || e.affectsConfiguration('egmOffice.uiLanguage')) button.tooltip = tooltip();
      if (e.affectsConfiguration('egmOffice.engine')) checkEngineAfterChange();
      if (['fontSize', 'uiLanguage', 'theme', 'extensionTheme', 'renderer'].some((key) => e.affectsConfiguration(`egmOffice.${key}`))) panel?.webview.postMessage(panelConfig());
      if (['fontSize', 'uiLanguage', 'language', 'theme', 'extensionTheme', 'renderer', 'notifications.system'].some((key) => e.affectsConfiguration(`egmOffice.${key}`))) panel?.webview.postMessage(settingsMessage(context));
      if (e.affectsConfiguration('egmOffice.panelHint')) panel?.webview.postMessage(panelHintMessage());
    }),
    // An extension bringing room themes installed, removed or updated: the open office reloads
    // to load them (its page gets the journal back on 'ready').
    vscode.extensions.onDidChange(() => {
      // Not while an action runs or a question waits: the reload would drop the box being
      // answered. The new themes then load the next time the office opens.
      if (!panel || themeSignature() === loadedThemes || (current && !current.finished) || pendingAsk) return;
      loadedThemes = themeSignature();
      panel.webview.options = { ...panel.webview.options, localResourceRoots: resourceRoots(context) };
      panelReady = false;
      panel.webview.html = html(context, panel.webview);
    }),
    vscode.commands.registerCommand('egmOffice.open', () => openPanel(context)),
    vscode.commands.registerCommand('egmOffice.start', () => start(context)),
    vscode.commands.registerCommand('egmOffice.init', () => initProject(context)),
    vscode.commands.registerCommand('egmOffice.demo', () => pickDemo(context)),
    vscode.commands.registerCommand('egmOffice.chooseTheme', () => chooseTheme(context)),
    vscode.commands.registerCommand('egmOffice.chooseEngine', () => chooseEngine()),
    vscode.commands.registerCommand('egmOffice.checkUpdate', () => checkForUpdate(context, { manual: true })),
    vscode.commands.registerCommand('egmOffice.resume', () => resumeRun(context)),
    vscode.commands.registerCommand('egmOffice.stop', () => stop()),
    vscode.commands.registerCommand('egmOffice.exportJournal', () => exportJournal()),
    vscode.commands.registerCommand('egmOffice.exportArchive', () => exportArchive(context)),
    vscode.commands.registerCommand('egmOffice.addPath', (uri, uris) => addPaths(uri, uris)),
    vscode.commands.registerCommand('egmOffice.attachFiles', () => attachFiles()),
    vscode.commands.registerCommand('egmOffice.attachFolders', () => attachFiles(true)),
    vscode.commands.registerCommand('egmOffice.testNotifications', (only) => testNotifications(only)),
    vscode.commands.registerCommand('egmOffice.companion.enable', () => companion(context).enable()),
    vscode.commands.registerCommand('egmOffice.companion.disable', () => companion(context).disable()),
  );
}

function deactivate() {
  current?.run.stop();
}

module.exports = { activate, deactivate, html };
