import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { createRelay } from '../../companion/server/relay.mjs';
import { fake } from './fake-office-run.mjs';

// extension.cjs run whole, with a stand-in for VS Code and for the engine: what the panel's
// messages do, and what the panel is told. No CLI, no model, no window. EGM_EXTENSION: another
// file beside extension.cjs, to check that a scenario fails when what it protects is broken.
const require = createRequire(import.meta.url);
const office = join(import.meta.dirname, '..');
const file = join(office, process.env.EGM_EXTENSION ?? 'extension.cjs');
const manifest = JSON.parse(readFileSync(join(office, 'package.json'), 'utf8'));

type Message = Record<string, any>;

/** Waits until `ready` is true: the extension answers messages without saying when it is done. */
async function until(ready: () => unknown, what: string): Promise<void> {
  for (const end = Date.now() + 5000; !ready();) {
    if (Date.now() > end) assert.fail(`never happened: ${what}`);
    await new Promise((next) => setTimeout(next, 5));
  }
}

/** The companion's files that were loaded. */
const companionFiles = () => Object.keys(require.cache).filter((name) => name.includes(`${sep}office${sep}companion${sep}`));

/** Long enough for something that must not happen to have happened. */
const pause = () => new Promise((next) => setTimeout(next, 50));

/**
 * The extension activated on a new project, its first panel not opened yet. `earlier`: on the
 * project of that one, as when VS Code is closed and reopened.
 */
function boot(t: TestContext, earlier?: { root: string }, { secrets = {}, set = {} }: { secrets?: Record<string, string>; set?: Record<string, unknown> } = {}) {
  if (!earlier) fake.reset();
  const root = earlier?.root ?? realpathSync(mkdtempSync(join(tmpdir(), 'egm-extension-')));
  const project = join(root, 'project');
  const extensionPath = join(root, 'extension');
  if (!earlier) {
    mkdirSync(join(project, '.github', 'egm-copilot', 'runtime', 'skills'), { recursive: true });
    writeFileSync(join(project, 'doc.md'), '# Doc');
    writeFileSync(join(root, 'secret.txt'), 'secret');
    // The real media, and the stand-in where the extension looks for its engine.
    mkdirSync(join(extensionPath, 'engine'), { recursive: true });
    symlinkSync(join(office, 'media'), join(extensionPath, 'media'), 'junction');
    writeFileSync(join(extensionPath, 'engine', 'engine.ts'), `export * from ${JSON.stringify(import.meta.resolve('./fake-office-run.mjs'))};\n`);
    t.after(() => {
      // The link first: the real media must never be reached by the removal.
      unlinkSync(join(extensionPath, 'media'));
      rmSync(root, { recursive: true, force: true });
    });
  }

  const settings: Record<string, unknown> = {
    engine: 'claude', claudePath: 'never-started', language: 'French', uiLanguage: 'en',
    checkUpdates: false, 'notifications.system': false, maxParallel: 3, ...set,
  };
  for (const loaded of companionFiles()) delete require.cache[loaded];
  const commands: Record<string, (...args: unknown[]) => unknown> = {};
  const bar: Message[] = [];
  const clipboard: string[] = [];
  const changes: ((e: Message) => void)[] = [];
  const panels: { sent: Message[]; close: () => void; receive: (message: Message) => unknown }[] = [];
  const nothing = { dispose() {} };
  const on = () => nothing;
  const closed = async () => undefined;
  class Uri {
    fsPath: string;
    constructor(fsPath: string) { this.fsPath = fsPath; }
    static file(fsPath: string) { return new Uri(fsPath); }
    toString() { return `file:${this.fsPath}`; }
  }
  const vscode = {
    Uri, RelativePattern: class {}, TabInputWebview: class {}, version: 'test', env: { language: 'en', clipboard: { writeText: async (text: string) => { clipboard.push(text); } } }, lm: {},
    ViewColumn: { Active: -1, One: 1, Beside: -2 }, ThemeColor: class {}, StatusBarAlignment: { Left: 1 }, QuickPickItemKind: { Separator: -1 },
    ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
    extensions: { all: [], getExtension: () => undefined, onDidChange: on },
    commands: {
      registerCommand: (id: string, run: (...args: unknown[]) => unknown) => { commands[id] = run; return nothing; },
      executeCommand: closed,
    },
    workspace: {
      workspaceFolders: [{ uri: Uri.file(project), name: 'project' }], textDocuments: [],
      findFiles: async () => [], onDidChangeWorkspaceFolders: on,
      onDidChangeConfiguration: (run: (e: Message) => void) => { changes.push(run); return nothing; },
      getConfiguration: (section: string) => ({
        get: (key: string, fallback: unknown) => settings[`${section}.${key}`.replace(/^egmOffice\./, '')] ?? fallback,
        inspect: () => ({}), update: closed,
      }),
    },
    window: {
      state: { focused: true }, tabGroups: { all: [], onDidChangeTabs: on },
      setStatusBarMessage: on,
      createStatusBarItem: () => {
        const item: Message = { visible: false, show() { item.visible = true; }, hide() { item.visible = false; }, dispose() {} };
        bar.push(item);
        return item;
      },
      showInformationMessage: closed, showWarningMessage: closed, showErrorMessage: closed,
      // The first choice of each list, and a message for a resumed action.
      showQuickPick: async (items: Message[]) => items.find((item) => item.kind !== -1),
      showInputBox: async () => 'go on',
      createWebviewPanel: () => {
        const panel: Message = { sent: [] };
        panels.push(panel as (typeof panels)[number]);
        return {
          reveal() {}, active: true, onDidChangeViewState: on,
          onDidDispose: (run: () => void) => { panel.close = run; },
          webview: {
            cspSource: 'csp', options: {}, asWebviewUri: (uri: Uri) => uri.fsPath,
            postMessage: async (message: Message) => { panel.sent.push(structuredClone(message)); return true; },
            onDidReceiveMessage: (run: (message: Message) => unknown) => { panel.receive = run; },
            set html(text: string) { panel.html = text; },
          },
        };
      },
    },
  };
  const loader = Module as unknown as { _load: (name: string, ...rest: unknown[]) => unknown };
  const load = loader._load;
  loader._load = (name, ...rest) => (name === 'vscode' ? vscode : load(name, ...rest));
  delete require.cache[file]; // its state (the action, the panel) starts afresh
  let extension: { activate: (context: unknown) => void };
  try { extension = require(file); } finally { loader._load = load; }
  const memory = new Map<string, unknown>();
  const store = { get: (key: string, fallback: unknown) => memory.get(key) ?? fallback, update: async (key: string, value: unknown) => { memory.set(key, value); } };
  const subscriptions: { dispose: () => void }[] = [];
  t.after(() => { for (const one of subscriptions) one?.dispose(); });
  extension.activate({
    subscriptions, secrets: { get: async (key: string) => secrets[key], store: async (key: string, value: string) => { secrets[key] = value; }, delete: async (key: string) => { delete secrets[key]; }, onDidChange: on }, extensionPath, globalStorageUri: Uri.file(join(root, 'storage')), globalState: store, workspaceState: store,
    extension: { id: 'egm-office', packageJSON: manifest },
  });

  const app = {
    root, project, commands, bar, clipboard, secrets,
    /** A setting changed by the person. */
    set(key: string, value: unknown) {
      settings[key] = value;
      for (const run of changes) run({ affectsConfiguration: (section: string) => `egmOffice.${key}`.startsWith(section) });
    },
    get panel() { return panels.at(-1)!; },
    /** What the panel was told, of one type. */
    sent: (type: string) => app.panel.sent.filter((message) => message.type === type),
    send: (message: Message) => app.panel.receive(message),
    /** Opens the office and starts a review of doc.md, as « What next? » does. */
    async review() {
      const count = fake.runs.length;
      await commands['egmOffice.open']();
      await app.send({ type: 'ready' });
      await app.send({ type: 'next.start', workflow: 'egm-review', target: 'doc.md' });
      await until(() => fake.runs.length > count, 'the action starts');
      return fake.runs.at(-1)!;
    },
  };
  return app;
}

test('every command of package.json is registered, and no other', (t) => {
  const declared = manifest.contributes.commands.map((c: { command: string }) => c.command);
  assert.deepEqual(Object.keys(boot(t).commands).sort(), declared.sort());
});

test('an action gets the project, the choices and the settings', async (t) => {
  const app = boot(t);
  const { options } = await app.review();
  const { project, engine, workflow, args, language, commands, maxParallel, maxTurns, leadTimeoutMs } = options;
  assert.deepEqual({ project, engine, workflow, args, language, commands, maxParallel, maxTurns, leadTimeoutMs }, {
    project: app.project, engine: 'claude', workflow: 'egm-review', args: 'doc.md', language: 'French',
    commands: 'ask', maxParallel: 3, maxTurns: 60, leadTimeoutMs: 20 * 60_000,
  });
  assert.ok(options.model && options.goldfishModel);
  assert.ok(!options.approvalsRoot.startsWith(app.project), 'the approvals are kept out of the project');
  const types = app.panel.sent.map((message) => message.type);
  assert.ok(types.includes('reset') && types.indexOf('reset') < types.indexOf('event'), 'the panel is emptied first');
});

test('one action at a time', async (t) => {
  const app = boot(t);
  await app.review();
  await app.send({ type: 'start' });
  await app.send({ type: 'next.start', workflow: 'egm-review', target: 'doc.md' });
  await app.send({ type: 'resume' });
  await pause();
  assert.equal(fake.runs.length, 1);
});

test('an answer goes to the question, once', async (t) => {
  const app = boot(t);
  const run = await app.review();
  const answer = run.ask('Proceed?');
  await app.send({ type: 'answer', text: 'yes' });
  assert.equal(await answer, 'yes');
  await app.send({ type: 'answer', text: 'again' });
  assert.deepEqual(app.sent('answered').map((message) => message.text), ['yes']);
});

test('a command is allowed only by a plain yes', async (t) => {
  const app = boot(t);
  const run = await app.review();
  await app.send({ type: 'approval', id: 'a', allow: true });
  await app.send({ type: 'approval', id: 'b', allow: false, message: ' not now ' });
  await app.send({ type: 'approval', id: 'c', allow: 'true' });
  await app.send({ type: 'approval', id: 'd', allow: true, always: true });
  assert.deepEqual(run.approvals, [
    ['a', true, undefined, false], ['b', false, 'not now', false], ['c', false, undefined, false], ['d', true, undefined, true],
  ]);
});

test('stop ends the action, the question and Willy', async (t) => {
  const app = boot(t);
  const run = await app.review();
  const answer = run.ask('Proceed?');
  app.send({ type: 'help.send', id: 1, text: 'What is it?', first: true });
  await until(() => fake.helps.length, 'Willy is asked');
  await app.send({ type: 'stop' });
  assert.equal(run.stops, 1);
  assert.equal(await answer, '');
  assert.ok(fake.helps[0].options.signal.aborted);
});

test('a panel closed during the action gets everything back, in order', async (t) => {
  const app = boot(t);
  const run = await app.review();
  app.panel.close();
  run.event({ type: 'stage', stage: '5', label: 'Stage 5' });
  run.emit('activity', { who: 'lead', kind: 'text', text: 'reading' });
  run.ask('Proceed?');
  await app.commands['egmOffice.open']();
  assert.deepEqual(app.panel.sent, [], 'nothing before the page is ready');
  await app.send({ type: 'ready' });
  const [restore] = app.sent('restore');
  assert.equal(restore.running, true);
  assert.deepEqual(restore.messages.filter((m: Message) => m.type === 'event').map((m: Message) => m.event.type), ['run.start', 'stage', 'question']);
  assert.deepEqual(app.sent('activity').flatMap((m) => m.items.map((item: Message) => item.text)), ['reading']);
});

test('the activity is sent in batches', async (t) => {
  const app = boot(t);
  const run = await app.review();
  for (const text of ['1', '2', '3']) run.emit('activity', { who: 'lead', kind: 'text', text });
  await until(() => app.sent('activity').length, 'the activity is sent');
  assert.deepEqual(app.sent('activity').map((m) => m.items.map((item: Message) => item.text)), [['1', '2', '3']]);
});

test('a finished action offers what comes next, and lets another start', async (t) => {
  const app = boot(t);
  const run = await app.review();
  run.end('done');
  await until(() => app.sent('next').length, '« What next? » is shown');
  await app.review();
  assert.equal(fake.runs.length, 2);
});

test('a stopped action offers nothing next', async (t) => {
  const app = boot(t);
  const run = await app.review();
  const flows = app.sent('flow').length;
  run.end('stopped');
  await until(() => app.sent('flow').length > flows, 'the end is shown');
  assert.deepEqual(app.sent('next'), []);
});

test('the panel reads the files of the project only', async (t) => {
  const app = boot(t);
  await app.review();
  await app.send({ type: 'read', path: '../secret.txt' });
  await app.send({ type: 'read', path: 'doc.md' });
  assert.deepEqual(app.sent('report').map(({ text, found }) => ({ text, found })), [{ text: '', found: false }, { text: '# Doc', found: true }]);
});

test('a resumed action keeps its folder, session, models and question', async (t) => {
  const app = boot(t);
  const first = await app.review();
  first.end('stopped');
  await until(() => app.sent('event').some((m) => m.event.type === 'run.end'), 'the action ends');
  await pause();
  await app.send({ type: 'resume', shown: true });
  await until(() => fake.runs.length === 2, 'the action resumes');
  const { options } = fake.runs[1];
  assert.equal(options.resume.runDir, first.runDir);
  assert.equal(options.resume.sessionId, 'session-1');
  assert.deepEqual(options.resume.pending, { question: 'Asked again?' });
  assert.deepEqual([options.model, options.goldfishModel], [first.options.model, first.options.goldfishModel]);
});

test('Willy answers the last message only', async (t) => {
  const app = boot(t);
  const run = await app.review();
  run.ask('Proceed?');
  app.send({ type: 'help.send', id: 1, text: 'first', first: true });
  await until(() => fake.helps.length === 1, 'Willy is asked');
  app.send({ type: 'help.send', id: 2, text: 'second' });
  await until(() => fake.helps.length === 2, 'Willy is asked again');
  const conversation = { file: join(run.runDir, 'help', '01.md') };
  fake.helps[0].reply({ conversation, text: 'late' });
  fake.helps[1].reply({ conversation, text: 'right' });
  await until(() => app.sent('help.reply').length, 'the reply is shown');
  await pause();
  assert.deepEqual(app.sent('help.reply').map(({ id, text }) => ({ id, text })), [{ id: 2, text: 'right' }]);
});

/** What a reopened panel is given: the kept messages, and the activity. */
async function reopen(app: ReturnType<typeof boot>) {
  app.panel.close();
  await app.commands['egmOffice.open']();
  await app.send({ type: 'ready' });
  return { restore: app.sent('restore')[0], activity: app.sent('activity').flatMap((m) => m.items) };
}

test('a reopened panel knows the time of each event and what was read, not the passing messages', async (t) => {
  const app = boot(t);
  await app.review();
  assert.ok(app.sent('event').every((m) => m.event.ts === undefined), 'the open panel gets the event as it is');
  await app.send({ type: 'read', path: 'doc.md' });
  const { restore } = await reopen(app);
  assert.ok(restore.messages.filter((m: Message) => m.type === 'event').every((m: Message) => typeof m.event.ts === 'number'));
  assert.deepEqual(restore.messages.at(-1), { type: 'seen', path: 'doc.md' });
  assert.ok(!restore.messages.some((m: Message) => m.type === 'report'));
});

test('a new action starts from an empty journal, then gets the earlier documents', async (t) => {
  const app = boot(t);
  const first = await app.review();
  first.emit('activity', { who: 'lead', kind: 'text', text: 'old' });
  first.end('done');
  await until(() => app.sent('next').length, 'the first action ends');
  const second = await app.review();
  const types = app.panel.sent.map((message) => message.type);
  await until(() => app.panel.sent.slice(types.lastIndexOf('reset')).some((m) => m.type === 'earlier'), 'the earlier documents are listed');
  const { restore, activity } = await reopen(app);
  assert.equal(restore.messages[0].type, 'reset');
  assert.deepEqual(restore.messages.filter((m: Message) => m.event?.type === 'run.start').map((m: Message) => m.event.runId), [second.runId]);
  assert.deepEqual(activity, []);
});

test('an earlier action is looked at asleep, without the activity of another', async (t) => {
  const app = boot(t);
  const run = await app.review();
  run.emit('activity', { who: 'lead', kind: 'text', text: 'old' });
  run.end('done');
  await until(() => app.sent('next').length, 'the action ends');
  const before = app.sent('restore').length;
  await app.commands['egmOffice.resume'](); // the first choices: this action, only look at it
  assert.equal(fake.runs.length, 1, 'nothing runs');
  assert.equal(app.sent('restore').length, before + 1);
  assert.equal(app.sent('restore').at(-1)!.running, false);
  const { restore, activity } = await reopen(app);
  assert.equal(restore.running, false);
  assert.ok(restore.messages.length);
  assert.deepEqual(activity, []);
});

test('VS Code reopened: the last action is shown again', async (t) => {
  const before = boot(t);
  const run = await before.review();
  run.end('stopped');
  await until(() => before.sent('event').some((m) => m.event.type === 'run.end'), 'the action ends');
  const app = boot(t, before);
  await app.commands['egmOffice.open']();
  await app.send({ type: 'ready' });
  const [restore] = app.sent('restore');
  assert.equal(restore.running, false);
  assert.ok(JSON.stringify(restore.messages).includes(run.runId));
  assert.deepEqual(app.sent('welcome'), []);
});

// --- The companion (office/companion/, whose own scenarios are in companion.test.ts) ---

test('companion off: none of its code is loaded, nothing is opened nor shown', async (t) => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => { calls += 1; throw new Error('no network'); }) as typeof fetch;
  t.after(() => { globalThis.fetch = real; });
  const app = boot(t);
  const run = await app.review();
  run.emit('event', { type: 'stage', stage: '5', label: 'x' });
  app.set('companion.serverUrl', 'https://a.example');
  await pause();
  assert.deepEqual(companionFiles(), []);
  assert.equal(calls, 0);
  assert.equal(app.bar.length, 1, 'the office only');
});

test('companion turned off while VS Code was closed: the link left is removed', async (t) => {
  const app = boot(t, undefined, { secrets: { 'egmOffice.companion.link': 'whatever' } });
  await until(() => !('egmOffice.companion.link' in app.secrets), 'the secret is erased');
});

test('companion on: its state in the status bar, and the page of the QR code', async (t) => {
  const relay = createRelay();
  await new Promise<void>((ready) => relay.listen(0, '127.0.0.1', ready));
  t.after(() => { relay.closeAllConnections(); relay.close(); });
  const serverUrl = `http://127.0.0.1:${(relay.address() as { port: number }).port}`;
  const app = boot(t, undefined, { set: { 'companion.enabled': true, 'companion.serverUrl': serverUrl } });
  await pause();
  assert.equal(app.bar.length, 1, 'no link: nothing to show');
  await app.commands['egmOffice.companion.enable']();
  const page = app.panel as Message;
  assert.match(page.html, /Content-Security-Policy" content="default-src 'none'; style-src 'nonce-[0-9a-f]{32}'; script-src 'nonce-[0-9a-f]{32}'"/);
  await page.receive({ type: 'ready' });
  await until(() => page.sent.at(-1)?.type === 'scan', 'the QR code');
  const { svg, ...rest } = page.sent.at(-1);
  assert.match(svg, /^<svg /);
  await page.receive({ type: 'copy' });
  assert.match(app.clipboard[0], /^http:\/\/127\.0\.0\.1:\d+\/#p=1\./);
  assert.ok(!JSON.stringify(rest).includes('#p='), 'the link is only drawn');
  // Turned off meanwhile: the page says so.
  app.set('companion.enabled', false);
  await until(() => page.sent.at(-1)?.type === 'end', 'cancelled');
  await page.receive({ type: 'copy' });
  assert.equal(app.clipboard.length, 1, 'a cancelled link is no longer copied');
  await until(() => relay.counts().links === 0, 'the relay forgets it');

  // A link of another window.
  app.secrets['egmOffice.companion.link'] = 'x';
  app.set('companion.enabled', true);
  await until(() => app.bar.length === 2 && app.bar[1].visible, 'shown');
  assert.match(app.bar[1].tooltip, /cannot be read/);
  app.set('companion.enabled', false);
  await until(() => !app.bar[1].visible && !('egmOffice.companion.link' in app.secrets), 'removed');
});
