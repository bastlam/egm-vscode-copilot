// Runs the trial inside VS Code, where the companion will live: its fetch follows VS Code's proxy settings
// and the system's certificates, which a plain Node script does not.
'use strict';

const vscode = require('vscode');
const { LABELS, report, runTrial, serverUrl } = require('./channel.cjs');

async function trial() {
  const url = await vscode.window.showInputBox({
    title: 'Essai du canal (1/3)', prompt: 'Adresse du serveur d\'essai', placeHolder: 'https://essai.example.org', ignoreFocusOut: true,
    validateInput: (text) => { try { serverUrl(text); return null; } catch (e) { return e.message; } },
  });
  if (!url) return;
  const token = await vscode.window.showInputBox({ title: 'Essai du canal (2/3)', prompt: 'Jeton du serveur (TRIAL_TOKEN)', password: true, ignoreFocusOut: true });
  if (!token) return;
  const minutes = await vscode.window.showQuickPick([
    { label: '10 minutes', description: 'suffit pour un premier avis', minutes: 10 },
    { label: '60 minutes', description: 'montre les coupures des connexions longues', minutes: 60 },
  ], { title: 'Essai du canal (3/3)', placeHolder: 'Durée de surveillance du flux', ignoreFocusOut: true });
  if (!minutes) return;
  const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Essai du canal', cancellable: true }, (progress, cancel) => {
    const stop = new AbortController();
    cancel.onCancellationRequested(() => stop.abort());
    return runTrial({ url, token: token.trim(), minutes: minutes.minutes, signal: stop.signal,
      onStep: (x) => progress.report({ message: `${x.name} : ${LABELS[x.status]}` }) });
  });
  const proxy = vscode.workspace.getConfiguration('http').get('proxy') || process.env.HTTPS_PROXY || process.env.https_proxy;
  const where = `VS Code ${vscode.version}, Node ${process.versions.node}, proxy déclaré : ${proxy ? 'oui' : 'non'}`;
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ language: 'markdown', content: report(result, where) }));
}

exports.activate = (context) => {
  context.subscriptions.push(vscode.commands.registerCommand('egmTrial.channel', () => trial().catch((e) => vscode.window.showErrorMessage(`Essai du canal : ${e.message}`))));
};
