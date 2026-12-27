// The Codex CLI Elephant whose commands the person approves: `codex app-server` (codex-server.ts),
// with the Goldfish still on `codex exec`, and the fallback to `codex exec` without app-server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { OfficeRun, approvalsFolder, listRuns } from './engine.ts';
import type { OfficeEvent, RunOptions } from './engine.ts';
import {
  codexServerActivity, codexServerArgs, codexServerProbe, codexServerSupported, codexServerVersion, codexThreadSettings, freeCommand, freeWindowsRead, shownCommand,
} from './codex-server.ts';
import { commandsChangedNote, officeGuide } from './protocol.ts';

const fake = resolve(import.meta.dirname, 'fake-codex.mjs');

function options(project: string, extra: Partial<RunOptions>): RunOptions {
  return {
    project, runtime: join(project, 'runtime'), engine: 'codex', workflow: 'egm-review', args: '', model: 'gpt-oss',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }) => gate?.options[0] ?? 'ok', commands: 'ask', approvalsRoot: join(project, '..', 'private'),
    bin: process.execPath, binArgs: [fake], ...extra,
  };
}

function withProject(body: (project: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-codex-server-'));
  const project = join(dir, 'project');
  mkdirSync(project);
  return body(project).finally(() => rmSync(dir, { recursive: true, force: true }));
}

/** Runs `body` with the fake app-server in a given state (missing, old). */
async function withServer(state: string | undefined, body: () => Promise<void>): Promise<void> {
  const previous = process.env.EGM_FAKE_CODEX_SERVER;
  if (state === undefined) delete process.env.EGM_FAKE_CODEX_SERVER; else process.env.EGM_FAKE_CODEX_SERVER = state;
  try { await body(); } finally {
    if (previous === undefined) delete process.env.EGM_FAKE_CODEX_SERVER; else process.env.EGM_FAKE_CODEX_SERVER = previous;
  }
}

test('the app-server version comes from its user agent; 0.175.0 and later are supported', () => {
  assert.deepEqual(codexServerVersion('egm-office/0.175.0 (Windows 10.0.26300; x86_64) xterm'), [0, 175, 0]);
  assert.equal(codexServerVersion('codex'), undefined);
  assert.ok(codexServerSupported([0, 175, 0]) && codexServerSupported([0, 176, 0]) && codexServerSupported([1, 0, 0]));
  assert.ok(!codexServerSupported([0, 174, 9]) && !codexServerSupported(undefined));
});

test('the app-server lead asks its commands to the person, in the workspace sandbox, without Codex features', () => {
  const args = codexServerArgs('win32');
  assert.equal(args[0], 'app-server');
  assert.ok(args.includes('windows.sandbox="unelevated"'));
  assert.ok(!codexServerArgs('linux').includes('windows.sandbox="unelevated"'));
  const disabled = args.filter((_, i) => args[i - 1] === '--disable');
  for (const feature of ['multi_agent', 'multi_agent_v2', 'plugins', 'hooks', 'apps']) assert.ok(disabled.includes(feature), feature);
  assert.deepEqual(codexThreadSettings({ cwd: '/p', model: 'auto' }), { cwd: '/p', approvalPolicy: 'untrusted', approvalsReviewer: 'user', sandbox: 'workspace-write' });
  assert.equal(codexThreadSettings({ cwd: '/p', model: 'gpt-5.5' }).model, 'gpt-5.5');
});

test('plain reads inside the project need no person, whatever Codex says of the others', () => {
  const project = '/work/project';
  const roots = [project, '/egm'];
  const free = (command: string, type = 'read', cwd = project) => freeCommand([{ type, path: 'a.md' }], `/bin/bash -lc '${command}'`, cwd, roots, 'linux');
  assert.ok(free('cat a.md docs/b.md') && free('ls -la', 'listFiles') && free('rg -n TODO "docs/a b.md"', 'search'));
  assert.ok(free('cat /egm/skills/x.md'));
  assert.ok(!free('cat /etc/passwd') && !free('ls', 'listFiles', '/elsewhere'));
  assert.ok(!free('cat a.md', 'unknown'));
  assert.ok(!freeCommand([], 'cat a.md', project, roots, 'linux') && !freeCommand(undefined, 'cat a.md', project, roots, 'linux'));
  // Codex classes these as a listing, a search or a read, with a path shortened for display.
  for (const command of ['find . -delete', 'rg TODO /etc/ssh', 'ls ~/.ssh', 'cat .?/secret', 'cat .\\./secret', 'cat a.md | awk "BEGIN{system(0)}"', 'fd -x rm', 'rg --pre evil x', 'cat $HOME/x', 'grep --file=/etc/passwd x']) {
    assert.ok(!free(command, 'listFiles'), command);
  }
  for (const command of ['rg -n needle *', 'rg -n needle docs/*.md', 'cat file?.md']) {
    assert.ok(!free(command, 'search'), command);
  }
  assert.ok(free('rg -n needle "*.md"', 'search'));
});

test('read operands and command action paths cannot escape through symlinks', { skip: process.platform === 'win32' }, () =>
  withProject(async (project) => {
    const external = join(project, '..', 'external');
    mkdirSync(external);
    writeFileSync(join(external, 'secret.md'), 'x');
    symlinkSync(external, join(project, 'outside'));
    assert.ok(!freeCommand(
      [{ type: 'read', path: 'outside/secret.md' }],
      `/bin/bash -lc 'cat outside/secret.md'`,
      project, [project], 'linux',
    ));
    assert.ok(!freeCommand(
      [{ type: 'read', path: join(external, 'secret.md') }],
      `/bin/bash -lc 'cat ${join(external, 'secret.md')}'`,
      project, [project], 'linux',
    ));
  }));

test('the command shown to the person drops the shell Codex wraps it in', () => {
  const elsewhere = '"C:\\\\Users\\\\x\\\\WindowsApps\\\\pwsh.exe" -Command npm test';
  assert.equal(shownCommand(elsewhere, [], 'win32'), elsewhere, 'not where Windows keeps it: shown');
  assert.equal(shownCommand('"C:\\WINDOWS\\system32\\cmd.exe" /c dir', [], 'win32'), 'dir');
  assert.equal(shownCommand("/bin/bash -lc 'git status --short'", [], 'linux'), 'git status --short');
  assert.equal(shownCommand("/bin/bash -lc 'git status --short'", [], 'win32'), "/bin/bash -lc 'git status --short'");
  assert.equal(shownCommand('./bash -c "ls"'), './bash -c "ls"', 'a file of the project is not a shell: shown');
  assert.equal(shownCommand("bash -lc 'echo '\\''x'\\'''"), "'echo '\\''x'\\'''", 'quotes inside: shown as Codex runs it');
  assert.equal(shownCommand('python dump.py'), 'python dump.py');
  // Seen with Codex 0.175 on Windows: cmd.exe, a quoted script, and cmd /c again inside.
  assert.equal(shownCommand('"C:\\WINDOWS\\system32\\cmd.exe" /c \'rg -n Bonjour notes.txt\'', [], 'win32'), 'rg -n Bonjour notes.txt');
  const nested = '"C:\\WINDOWS\\system32\\cmd.exe" /c "cmd /c \\"type .github\\\\x\\\\SKILL.md\\""';
  assert.equal(shownCommand(nested, [], 'win32'), 'type .github\\x\\SKILL.md');
});

// The shells of Codex on Windows, as its app-server sends them: words joined as in a POSIX shell,
// so a path with `\\` is between double quotes, each `\\` doubled.
const WINDOWS_SHELLS = [
  'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
  'C:\\Program Files\\PowerShell\\7\\pwsh.exe',
  'C:\\Users\\x\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe',
  'C:\\WINDOWS\\system32\\cmd.exe',
];
const word = (text: string) => (/['\\]/.test(text) ? `"${text.replace(/(["$`\\])/g, '\\$1')}"` : `'${text}'`);
const sent = (shell: string, script: string) => `${word(shell)} ${shell.endsWith('cmd.exe') ? '/c' : '-Command'} ${word(script)}`;

test('on Windows, the real shells of Codex are unwrapped: reads are free, the rest is asked and shown bare', () => {
  const project = 'C:\\work\\project';
  const free = (command: string, roots = [project]) => freeWindowsRead(command, project, roots, 'win32');
  assert.equal(sent(WINDOWS_SHELLS[0], 'cat a.md'), '"C:\\\\WINDOWS\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe" -Command \'cat a.md\'');
  for (const shell of WINDOWS_SHELLS) {
    for (const script of ['cat .github/egm-copilot/runtime/skills/egm-review/SKILL.md', 'type docs\\a.md', 'rg -n TODO "docs\\a b.md"', 'cmd /c type "docs\\a.md"', 'cmd /c "type docs\\a.md"']) {
      assert.ok(free(sent(shell, script)), `${shell} ${script}`);
    }
    assert.equal(shownCommand(sent(shell, 'npm test'), [project], 'win32', project), 'npm test');
    assert.equal(shownCommand(sent(shell, 'cmd /c "type docs\\a.md"'), [project], 'win32', project), 'type docs\\a.md');
    for (const script of ['npm test', 'type C:\\Users\\x\\secret.txt', 'type ..\\secret.txt', 'cat a.md | Set-Content b.md', 'cmd /c "type a.md & del a.md"', 'cmd /c "type a.md" "x"', 'rg -fsecret .', 'rg -nL x .', 'rg --follow x .', 'dir (Remove-Item a.md)', 'cat "$(whoami)"']) {
      assert.ok(!free(sent(shell, script)), `${shell} ${script}`);
    }
    // The same shell inside a folder the Elephant writes in is a program of the project.
    const inside = sent(shell, 'cat a.md');
    assert.ok(!free(inside, [project, 'C:\\']));
    assert.equal(shownCommand(inside, ['C:\\'], 'win32'), inside);
  }
  for (const shell of ['C:\\Program Files\\PowerShell\\7\\x\\pwsh.exe', 'C:\\Temp\\WindowsPowerShell\\v1.0\\powershell.exe', 'C:\\Windows\\System32\\..\\cmd.exe', 'C:\\Users\\x\\y\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe']) {
    const command = sent(shell, 'cat a.md');
    assert.ok(!free(command), shell);
    assert.equal(shownCommand(command, [project], 'win32'), command);
  }
});

test('the empty pattern of rg (every line of a file) needs no person; an empty word elsewhere is asked', () => {
  const project = 'C:\\work\\project';
  const windows = (script: string) => freeWindowsRead(sent(WINDOWS_SHELLS[0], script), project, [project], 'win32');
  const linux = (script: string) => freeCommand([{ type: 'search', path: null }], `/bin/bash -lc '${script}'`, '/work/project', ['/work/project'], 'linux');
  // Seen in real actions, with Windows PowerShell.
  for (const script of ['rg -n "" .github/egm-copilot/runtime/skills/egm-review/SKILL.md', 'rg -n -c "" "egm_lite_checklist.md"', 'rg -c "" "docs\\a.md"', 'cmd /c rg -n "" a.md']) assert.ok(windows(script), script);
  assert.ok(linux('rg -n "" docs/a.md'));
  for (const script of ['rg -n "" C:\\Users\\x\\secret.txt', 'rg "" ..\\secret.txt', 'rg "" --pre evil', 'rg "" -fsecret', 'rg "" a.md | Set-Content b.md', 'rg ""--pre evil', 'cat ""', 'dir "" /b', '"" a.md']) assert.ok(!windows(script), script);
  assert.ok(!linux('rg "" /etc') && !linux('cat ""'));
});

test('a listing or a search Codex gives no path for (absent or null) is judged on the command', () => {
  const free = (action: object, script: string) => freeCommand([action], `/bin/bash -lc '${script}'`, '/work/project', ['/work/project'], 'linux');
  assert.ok(free({ type: 'listFiles' }, 'ls -la') && free({ type: 'listFiles', path: null }, 'ls -la'));
  assert.ok(free({ type: 'search', query: 'x', path: null }, 'rg -n x'));
  assert.ok(!free({ type: 'listFiles', path: null }, 'ls /etc') && !free({ type: 'listFiles', path: null }, 'find . -delete'));
  assert.ok(!free({ type: 'listFiles', path: '' }, 'ls') && !free({ type: 'listFiles', path: 3 }, 'ls'));
});

test('untrusted absolute shell executables remain visible in approval and activity', () => {
  for (const [command, root, platform] of [
    ['/work/project/bash -c "ls"', '/work/project', 'linux'],
    ['/egm/sh -c "ls"', '/egm', 'linux'],
    ['C:\\work\\project\\pwsh.exe -Command ls', 'C:\\work\\project', 'win32'],
    ['/bin/bash -c "ls"', '/', 'linux'],
  ]) {
    assert.equal(shownCommand(command, [root], platform), command);
    assert.ok(!freeCommand([{ type: 'listFiles' }], command, root, [root], platform));
  }
  const command = '/work/project/bash -c "ls"';
  assert.equal(codexServerActivity({ method: 'item/started', params: { item: { type: 'commandExecution', command } } }, ['/work/project'])[0].text, command);
});

test('shell paths containing expansions or ambiguous quoting stay visible and need approval', () => {
  const project = '/work/project';
  for (const command of [
    '"/bin/$(touch /work/project/marker)/bash" -c "ls"',
    '"/bin/`touch marker`/bash" -c "ls"',
    '/bin/*/bash -c "ls"',
    '"C:\\%SHELL_DIR%\\cmd.exe" /c dir',
    '"C:\\!SHELL_DIR!\\cmd.exe" /c dir',
    '"/bin/bash -c "ls"',
  ]) {
    assert.equal(shownCommand(command), command);
    assert.ok(!freeCommand([{ type: 'listFiles' }], command, project, [project], 'linux'), command);
    assert.ok(!freeWindowsRead(command, 'C:\\work\\project', ['C:\\work\\project'], 'win32'), command);
  }
  const nested = `bash -c '"/bin/$(touch /work/project/marker)/bash" -c "ls"'`;
  assert.equal(shownCommand(nested), '"/bin/$(touch /work/project/marker)/bash" -c "ls"');
  assert.ok(!freeCommand([{ type: 'listFiles' }], nested, project, [project], 'linux'));
});

test('on Windows, simple reads through cmd.exe (which Codex cannot read) need no person', () => {
  const project = 'C:\\work\\project';
  const roots = [project, 'C:\\egm'];
  const free = (command: string, cwd = project) => freeWindowsRead(command, cwd, roots, 'win32');
  const cmd = (script: string) => `"C:\\WINDOWS\\system32\\cmd.exe" /c '${script}'`;
  assert.ok(free(cmd('rg -n Bonjour notes.txt')));
  assert.ok(free(cmd('type docs\\a.md')));
  assert.ok(free(cmd('dir /b')));
  assert.ok(free(cmd('dir *.md')));
  assert.ok(free('ls "C:\\egm\\agents"'), 'a PowerShell listing');
  // Seen in VS Code with gpt-oss-20b: a PowerShell read of the EGM skill.
  assert.ok(free('Get-Content .github/egm-copilot/runtime/skills/egm-review/SKILL.md'));
  assert.ok(!free('Get-Content a.md | Set-Content b.md'));
  assert.ok(free(cmd('type "C:\\egm\\skills\\x.md"')));
  assert.ok(!free(cmd('type ..\\secret.txt')), 'outside the project');
  assert.ok(!free(cmd('type C:\\Users\\x\\secret.txt')));
  assert.ok(!free(cmd('type a.md > b.md')), 'a redirection writes');
  assert.ok(!free(cmd('dir & del a.md')));
  assert.ok(!free(cmd('rg --pre ./run.bat x')), 'rg --pre runs a program');
  assert.ok(!free(cmd('type %USERPROFILE%\\x')));
  assert.ok(!free(cmd('python dump.py')));
  assert.ok(!freeWindowsRead('ls docs', project, roots, 'linux'), 'the rule is for Windows only');
  assert.ok(!free('dir /b', 'C:\\Users\\x'), 'a listing of another folder');
});

test('on Windows, a read that hides something else is asked', () => {
  const project = 'C:\\work\\project';
  for (const command of [
    'dir (Remove-Item a.md)', 'gc (iex foo)', 'cat @(whoami)', 'cat a.md,C:\\secret', "gc 'C:\\secret'", 'gc “C:\\secret”',
    'cat ~/.ssh/id_rsa', 'cat Env:GITHUB_TOKEN', 'cat HKCU:\\Software', 'type C:secret', 'type a.md:stream', 'type \\\\server\\share\\x', 'type docs\\..\\..\\x',
    'findstr /f:C:\\list x', 'rg --hostname-bin evil x', 'rg -z x', 'rg -f/etc/x y', 'rg "docs\\" " --pre evil"', 'rg --file=C:\\x y',
    './bash -c "ls"', 'bash -c "cat .\\./secret"', 'C:\\work\\project\\pwsh.exe -Command ls', '.\\rg.exe x',
  ]) assert.ok(!freeWindowsRead(command, project, [project], 'win32'), command);
});

test('a program of the working directory, which cmd.exe would run first, is asked', () => withProject(async (project) => {
  // On another system than Windows, the path of the project is not a Windows one: only its files matter.
  const free = (command: string) => freeWindowsRead(command, project, [project], 'win32');
  writeFileSync(join(project, 'rg.md'), 'x');
  assert.ok(free('cmd.exe /c dir /b') && !free('cmd.exe /c rg x'));
  writeFileSync(join(project, 'rg x.bat'), 'x');
  assert.ok(!free('"rg x"'));
  assert.ok(!free('cmd.exe /c "rg x"'));
  // Whatever the quotes were: cmd.exe gets `rg x` as one word.
  rmSync(join(project, 'rg.md'));
  for (const command of [`cmd.exe /c 'rg x'`, sent(WINDOWS_SHELLS[3], 'rg x'), sent(WINDOWS_SHELLS[0], 'cmd /c "rg x"')]) {
    assert.ok(!free(command), command);
    assert.match(shownCommand(command, [project], 'win32', project), /cmd(\.exe)?"? \/c ["']rg x["']$/, 'the quotes stay on the card');
  }
  assert.ok(free(sent(WINDOWS_SHELLS[3], 'rg y')));
  writeFileSync(join(project, 'CMD.bat'), 'x');
  assert.ok(!free('cmd.exe /c dir /b'));
}));

test('the activity of the app-server: thoughts, commands, their output, edits and messages', () => {
  const item = (method: string, value: object) => codexServerActivity({ method, params: { item: value } });
  assert.deepEqual(item('item/completed', { type: 'reasoning', summary: [], content: ['Je lis.'] }), [{ kind: 'thought', text: 'Je lis.' }]);
  const command = process.platform === 'win32' ? '"C:\\WINDOWS\\system32\\cmd.exe" /c \'npm test\'' : "/bin/bash -lc 'npm test'";
  assert.deepEqual(item('item/started', { type: 'commandExecution', command }), [{ kind: 'tool', tool: 'shell', text: 'npm test' }]);
  assert.deepEqual(item('item/completed', { type: 'commandExecution', aggregatedOutput: 'boom\n', exitCode: 1 }), [{ kind: 'output', text: 'boom', error: true }]);
  assert.deepEqual(item('item/completed', { type: 'commandExecution', status: 'declined', aggregatedOutput: null }), [{ kind: 'output', text: '', error: true }]);
  assert.deepEqual(item('item/completed', { type: 'fileChange', changes: [{ path: 'a.md', kind: { type: 'update' } }] }), [{ kind: 'tool', tool: 'edit', text: 'update a.md' }]);
  assert.deepEqual(item('item/completed', { type: 'agentMessage', text: 'Fini.' }), [{ kind: 'text', text: 'Fini.' }]);
  assert.deepEqual(codexServerActivity({ method: 'item/agentMessage/delta', params: { delta: 'x' } }), []);
});

test('the guide of the Codex Elephant: its shell reads freely and asks for the rest', () => {
  const asked = officeGuide('/egm', '/p/.egm-office/runs/r', 'French', 'codex', true);
  assert.match(asked, /^# Codex note/);
  assert.match(asked, /any other command is first shown to the person/);
  assert.match(asked, /## Commands\n\nYou have a shell, but every command you run is first shown to the person/);
  assert.doesNotMatch(asked, /only to read|Commands you cannot run/);
  const never = officeGuide('/egm', '/p/.egm-office/runs/r', 'French', 'codex');
  assert.match(never, /only to read/);
  assert.match(never, /## Commands you cannot run/);
  assert.match(commandsChangedNote('codex', false), /^EGM Office changed what your shell may do[\s\S]*only reads files[\s\S]*## Commands you cannot run/);
  assert.match(commandsChangedNote('claude', true), /You now have a shell[\s\S]*## Commands\n/);
});

test('the probe reads the app-server version without sending anything to a model', () =>
  withProject(async (project) => {
    await withServer(undefined, async () => assert.deepEqual(await codexServerProbe({ bin: process.execPath, binArgs: [fake], cwd: project }), [0, 175, 0]));
    await withServer('missing', async () => assert.equal(await codexServerProbe({ bin: process.execPath, binArgs: [fake], cwd: project }), undefined));
    assert.equal(await codexServerProbe({ bin: join(project, 'no-codex'), cwd: project }), undefined, 'no Codex CLI at all');
  }));

for (const allow of [true, false]) {
  test(`a command of the Codex Elephant runs only once the person allows it (${allow ? 'allowed' : 'refused'})`, () =>
    withServer(undefined, () => withProject(async (project) => {
      const events: OfficeEvent[] = [];
      const activity: { who: string; kind: string; text: string }[] = [];
      const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND' }));
      run.on('activity', (a) => activity.push(a));
      run.on('event', (event: OfficeEvent) => {
        events.push(event);
        if (event.type === 'approval') setTimeout(() => run.answerApproval(event.id, allow, allow ? undefined : 'pas de tests'), 50);
      });
      assert.equal(await run.start(), 'done');
      const asked = events.filter((e) => e.type === 'approval');
      assert.equal(asked.length, 1, 'the read inside the project was not asked');
      assert.ok(asked[0].type === 'approval');
      assert.equal(asked[0].tool, 'shell');
      assert.deepEqual(asked[0].input, { command: 'npm test', description: 'Lancer les tests' });
      assert.ok(events.some((e) => e.type === 'approval.done' && e.allow === allow && !e.stopped));
      const end = events.find((e) => e.type === 'lead.turn.end');
      assert.ok(end && end.type === 'lead.turn.end');
      if (allow) assert.equal(String(end.output), 'Commande : accept\nEGM-OFFICE: DONE');
      else assert.equal(String(end.output), 'Commande : decline (The person refused this command in EGM Office and says: pas de tests)\nEGM-OFFICE: DONE', 'the reason joins the turn');
      assert.ok(activity.some((a) => a.who === 'lead' && a.kind === 'tool' && a.text === 'npm test'), 'live activity');
      assert.ok(activity.some((a) => a.kind === 'thought' && a.text === 'Je réfléchis.'));
      const usage = events.find((e) => e.type === 'usage' && e.who === 'lead');
      assert.ok(usage && usage.type === 'usage' && usage.usage);
      assert.deepEqual(usage.usage, { inputTokens: 500, outputTokens: 20, cachedTokens: 300 }, 'only this turn, not the thread so far');
      assert.equal(listRuns(project)[0].commands, 'ask');
      assert.match(listRuns(project)[0].sessionId, /^codex-/, 'the thread Codex chose');
    })));
}

test('when Codex can only cancel, a refusal ends its turn and the Elephant is told why in a new one', () =>
  withServer(undefined, () => withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-CANCEL' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval') setTimeout(() => run.answerApproval(event.id, false, 'non'), 50);
    });
    assert.equal(await run.start(), 'done');
    const end = events.find((e) => e.type === 'lead.turn.end');
    assert.match(end && end.type === 'lead.turn.end' ? String(end.output) : '', /^Après refus : The person refused this command in EGM Office and says: non/);
    const usage = events.find((e) => e.type === 'usage' && e.who === 'lead');
    assert.ok(usage && usage.type === 'usage');
    assert.equal(usage.usage?.outputTokens, 20, 'the cancelled turn made no model call here; the second one did');
  })));

test('« Always allow for this action » lets the next commands of the Codex Elephant run without asking', () =>
  withServer(undefined, () => withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-TWO-COMMANDS' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval' && !event.auto) setTimeout(() => run.answerApproval(event.id, true, undefined, true), 50);
    });
    assert.equal(await run.start(), 'done');
    const asked = events.filter((e) => e.type === 'approval');
    assert.deepEqual(asked.map((e) => (e.type === 'approval' ? [e.id, !!e.auto] : [])), [['call_1', false], ['call_2', true]]);
    const end = events.find((e) => e.type === 'lead.turn.end');
    assert.equal(end && end.type === 'lead.turn.end' ? end.output : '', 'Commandes : accept accept\nEGM-OFFICE: DONE');
    assert.ok(existsSync(join(approvalsFolder(run.runDir, join(project, '..', 'private')), 'allow-all')));
  })));

test('a command of the Codex Elephant still waiting when the action stops is refused, never run', () =>
  withServer(undefined, () => withProject(async (project) => {
    const events: OfficeEvent[] = [];
    const run = new OfficeRun(options(project, { args: 'FAKE-COMMAND' }));
    run.on('event', (event: OfficeEvent) => {
      events.push(event);
      if (event.type === 'approval') setTimeout(() => run.stop(), 50);
    });
    assert.equal(await run.start(), 'stopped');
    assert.ok(events.some((e) => e.type === 'approval.done' && !e.allow && e.stopped));
    assert.ok(!events.some((e) => e.type === 'lead.turn.end'));
  })));

test('through the app-server, a whole run keeps its thread from turn to turn; the Goldfish stay on codex exec', () =>
  withServer(undefined, () => withProject(async (project) => {
    const log = join(project, 'argv.log');
    process.env.EGM_FAKE_CODEX_LOG = log;
    try {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, {}));
      run.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await run.start(), 'done');
      const outputs = events.flatMap((e) => (e.type === 'lead.turn.end' ? [String(e.output)] : []));
      assert.deepEqual(outputs.map((o) => o.split('\n')[0]), ['Relecteurs lancés.', 'Synthèse écrite.', 'Réponse reçue : The person answered: Passer à l’étape 8'], 'each turn\'s last message');
      assert.ok(events.some((e) => e.type === 'goldfish.end' && e.key === 'style' && e.status === 'completed'));
      const execs = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as string[]);
      assert.ok(execs.length > 0 && execs.every((argv) => argv[0] === 'exec' && argv.includes('sandbox_mode="read-only"')), 'only the Goldfish use codex exec');
      assert.equal(listRuns(project)[0].sessionId, run.sessionId);
    } finally {
      delete process.env.EGM_FAKE_CODEX_LOG;
    }
  })));

for (const state of ['missing', 'old']) {
  test(`without a usable app-server (${state}), the Codex Elephant stays on codex exec with a read-only shell`, () =>
    withServer(state, () => withProject(async (project) => {
      const events: OfficeEvent[] = [];
      const run = new OfficeRun(options(project, {}));
      run.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await run.start(), 'done');
      assert.ok(!events.some((e) => e.type === 'approval'));
      assert.equal(listRuns(project)[0].commands, 'never');
    })));
}

test('a Codex action started with codex exec resumes through the app-server, told that its commands are now asked', () =>
  withServer(undefined, () => withProject(async (project) => {
    const first = new OfficeRun(options(project, { commands: 'never' }));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    assert.equal(record.commands, 'never');
    const events: OfficeEvent[] = [];
    const resumed = new OfficeRun(options(project, { resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Lance les tests.' } }));
    resumed.on('event', (event: OfficeEvent) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    const end = events.find((e) => e.type === 'lead.turn.end');
    assert.match(end && end.type === 'lead.turn.end' ? String(end.output) : '', /^Changement noté : EGM Office changed what your shell may do/);
    assert.equal(listRuns(project)[0].sessionId, record.sessionId, 'the same thread');
    assert.equal(listRuns(project)[0].commands, 'ask');
  })));

test('through the app-server, a lost thread is started again with the run history', () =>
  withServer(undefined, () => withProject(async (project) => {
    const first = new OfficeRun(options(project, {}));
    assert.equal(await first.start(), 'done');
    const [record] = listRuns(project);
    process.env.EGM_FAKE_LOST = record.sessionId;
    try {
      const events: OfficeEvent[] = [];
      const resumed = new OfficeRun(options(project, { resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Suite.' } }));
      resumed.on('event', (event: OfficeEvent) => events.push(event));
      assert.equal(await resumed.start(), 'done');
      assert.ok(events.some((e) => e.type === 'lead.session.new' && e.lost === record.sessionId));
      assert.notEqual(resumed.sessionId, record.sessionId);
    } finally {
      delete process.env.EGM_FAKE_LOST;
    }
  })));
