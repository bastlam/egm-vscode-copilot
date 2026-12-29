'use strict';
// What the companion shows in VS Code: its entry in the status bar, the page of the QR code and its
// messages. Loaded by extension.cjs only when the companion is on, or to remove a link left behind.

const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { createCompanion } = require('./companion.cjs');
const { createLinkStore, SECRET } = require('./link.cjs');
const { pairingHtml } = require('./page.cjs');
const { qrSvg } = require('./qr.cjs');

/** `tr()`: translator of the interface language; `language()`: that language. */
function createCompanionWindow({ vscode, context, tr, language }) {
  const { window, workspace } = vscode;
  const setting = (key, fallback) => workspace.getConfiguration('egmOffice').get(`companion.${key}`, fallback);
  let item;
  let shown;

  /** What a link is for: the workspace file, or the only folder open. */
  function project() {
    const folders = workspace.workspaceFolders ?? [];
    const uri = workspace.workspaceFile ?? (folders.length === 1 ? folders[0].uri : undefined);
    if (!uri) return undefined;
    const name = workspace.workspaceFile ? workspace.name ?? path.posix.basename(uri.path) : folders[0].name;
    return { uri: uri.toString(), name };
  }

  function status(now) {
    shown = now;
    if (!now) { item?.hide(); return; }
    if (!item) {
      item = window.createStatusBarItem(vscode.StatusBarAlignment.Left, 49);
      item.command = 'egmOffice.companion.disable';
      context.subscriptions.push(item);
    }
    const t = tr();
    const vars = { project: now.project ?? '' };
    item.text = `$(device-mobile) ${now.project ?? 'EGM Office'}${now.state === 'connected' ? ' $(check)' : ''}`;
    item.tooltip = `${t(`companion.status.${now.state}`, vars)}\n${t('companion.status.click')}`;
    item.accessibilityInformation = { label: item.tooltip };
    item.backgroundColor = ['address', 'damaged'].includes(now.state) ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined;
    item.show();
  }

  async function tell(key, vars) {
    const t = tr();
    const settings = ['disabled', 'noServer'].includes(key) ? [t('companion.openSettings')] : [];
    const say = ['unused', 'endedByPhone'].includes(key) ? 'showInformationMessage' : 'showWarningMessage';
    const chosen = await window[say](t(`companion.tell.${key}`, vars), ...settings);
    if (chosen && chosen === settings[0]) vscode.commands.executeCommand('workbench.action.openSettings', 'egmOffice.companion');
  }

  /** The page of the QR code. Closing it before the end cancels everything. */
  function pairing(onClose) {
    const t = tr();
    const panel = window.createWebviewPanel('egmCompanion', t('companion.page.title'), vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [], retainContextWhenHidden: true });
    let ready = false;
    let last;
    let address;
    let answer;
    const post = (message) => { last = message; if (ready) panel.webview.postMessage(message); };
    const settle = (yes) => { answer?.(yes); answer = undefined; };
    const end = (text) => { address = undefined; settle(false); post({ type: 'end', text }); };
    panel.webview.onDidReceiveMessage(async (message) => {
      if (message?.type === 'ready') { ready = true; if (last) panel.webview.postMessage(last); }
      if (message?.type === 'copy' && address) {
        await vscode.env.clipboard.writeText(address);
        window.setStatusBarMessage(t('companion.page.copied'), 4000);
      }
      if (message?.type === 'yes') settle(true);
      if (message?.type === 'no') settle(false);
    });
    panel.onDidDispose(() => { ready = false; address = undefined; settle(false); onClose(); });
    panel.webview.html = pairingHtml({ t, lang: language(), nonce: randomBytes(16).toString('hex') });
    return {
      show(link, until) { address = link; post({ type: 'scan', svg: qrSvg(link), until, left: t('companion.page.left', { time: '{time}' }) }); },
      confirm({ name, code, previous }) {
        address = undefined;
        panel.reveal();
        post({ type: 'compare', code, question: t('companion.page.question', { name }), previous: previous && t('companion.page.previous', { project: previous }) });
        return new Promise((next) => { answer = next; });
      },
      done: (name) => end(t('companion.page.done', { project: name })),
      fail: (key) => end(t(`companion.page.fail.${key}`)),
      focus: () => panel.reveal(),
    };
  }

  const store = createLinkStore({ secrets: context.secrets, folder: path.join(context.globalStorageUri.fsPath, 'companion') });
  const companion = createCompanion({
    store, project, ui: { status, tell, pairing },
    settings: () => ({ enabled: setting('enabled', false) === true, serverUrl: setting('serverUrl', '') }),
  });
  const refresh = () => companion.refresh().catch(() => tell('notErased'));
  context.subscriptions.push(
    companion,
    // Another window created or ended the link.
    context.secrets.onDidChange((e) => { if (e.key === SECRET) refresh(); }),
    workspace.onDidChangeWorkspaceFolders(refresh),
  );

  return {
    refresh,
    enable: () => companion.enable(),
    async disable() {
      const t = tr();
      if (!shown) {
        // Nothing to ask: a page of the QR code to close, or a link the window has not seen yet.
        if (!(await companion.disable().catch(() => { tell('notErased'); return true; }))) window.showInformationMessage(t('companion.tell.none'));
        return;
      }
      const vars = { project: shown.project ?? 'EGM Office' };
      const [yes, here] = [t('companion.disable.yes'), t('companion.disable.here')];
      const chosen = await window.showWarningMessage(t('companion.disable.ask', vars), { modal: true, detail: `${t(`companion.status.${shown.state}`, vars)}\n\n${t('companion.disable.detail')}` }, yes, ...(shown.state === 'elsewhere' ? [here] : []));
      if (chosen === here) await companion.takeOver();
      if (chosen === yes) await companion.disable().catch(() => tell('notErased'));
    },
  };
}

module.exports = { createCompanionWindow };
