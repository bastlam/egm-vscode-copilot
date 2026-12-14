// Real-engine smoke test of EGM Office's adapters, run by hand: it uses your accounts and
// consumes a few requests (4 to 5 short turns per engine). The test suite only drives fake CLIs;
// this catches a real CLI whose flags, JSON events or session handling changed.
//
//   node office/dev/smoke.ts --engine claude --yes
//   node office/dev/smoke.ts --engine all --model auto --commands --yes
//
// --engine copilot | claude | codex | all (default: all the engines found)
// --model  the model of every turn (default: auto, the CLI's own choice)
// --commands  also the Elephant's shell asked to the person (Copilot over ACP, Claude Code's
//             approval server, Codex's app-server): one more turn, the command refused
// --yes    required: without it the script only says what it would do
//
// Each turn runs in a temporary folder, deleted at the end. Nothing is installed or changed in
// your projects. Copilot CLI's sessions of the test are deleted at the end (the reviewer's goes
// to a temporary home, as in EGM Office); Claude Code and Codex keep theirs in their history,
// under the temporary folder's name.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { runCopilot, leadFlagsFor, goldfishFlagsFor, copilotAcpLeadFlags, forgetCopilotSession, copilotSessionsDir } from '../engine/copilot.ts';
import type { CopilotResult, CopilotRun, Engine } from '../engine/copilot.ts';
import { runCopilotAcp } from '../engine/acp.ts';
import type { ApprovalRequest } from '../engine/acp.ts';
import { codexServerProbe, codexServerSupported, runCodexServer } from '../engine/codex-server.ts';

const require = createRequire(import.meta.url);
const { findEngineBinary } = require('../engines.cjs') as { findEngineBinary: (engine: string, configured: string) => string | undefined };

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : fallback;
};
const flag = (name: string): boolean => args.includes(`--${name}`);
const ENGINES: Engine[] = ['copilot', 'claude', 'codex'];
const chosen = option('engine', 'all');
if (chosen !== 'all' && !ENGINES.includes(chosen as Engine)) {
  console.error(`--engine must be copilot, claude, codex or all, not ${chosen}`);
  process.exit(2);
}
const model = option('model', 'auto');
const commands = flag('commands');
const TURN_MS = 5 * 60_000;

const engines = (chosen === 'all' ? ENGINES : [chosen as Engine]).map((engine) => ({ engine, bin: findEngineBinary(engine, '') }));
const turns = 3 + (commands ? 1 : 0);
if (!flag('yes')) {
  console.log('EGM Office smoke test with the real engines: nothing run yet.\n');
  for (const { engine, bin } of engines) console.log(`  ${engine.padEnd(8)} ${bin ? `${turns} short turns with ${bin}` : 'not found: skipped'}`);
  console.log(`\nModel: ${model}. Each turn consumes a request of your account. Add --yes to run.`);
  process.exit(2);
}

let failures = 0;
/** Copilot CLI sessions of the Elephant started by the test, deleted at the end. */
const copilotSessions: string[] = [];
const check = (ok: boolean, what: string, detail = ''): boolean => {
  if (!ok) failures += 1;
  console.log(`  ${ok ? '✔' : '✖'} ${what}${detail ? ` — ${detail}` : ''}`);
  return ok;
};
const warn = (what: string): void => console.log(`  ! ${what}`);
const reason = (result: CopilotResult): string =>
  result.timedOut ? 'timeout' : `exit ${result.code}: ${(result.stderr.trim().split('\n').pop() ?? '').slice(0, 200) || result.stdout.trim().slice(0, 200) || 'no output'}`;
const said = (result: CopilotResult, token: string): boolean => result.code === 0 && result.stdout.includes(token);

for (const { engine, bin } of engines) {
  console.log(`\n${engine}`);
  if (!check(Boolean(bin), 'CLI found', bin ?? 'not on PATH nor at its usual place')) continue;
  const project = mkdtempSync(join(tmpdir(), `egm-smoke-${engine}-`));
  try { execFileSync('git', ['init', '-q'], { cwd: project, stdio: 'ignore' }); } catch { /* no git: Codex is told to skip the check */ }
  writeFileSync(join(project, 'note.md'), '# Note\n\nA short note for the smoke test.\n');
  const base = { cwd: project, model, bin, engine, timeoutMs: TURN_MS };
  try {
    // 1. Lead, new session: the turn's answer, its session, live activity and usage are read.
    let activities = 0;
    const sessionId = randomUUID();
    const first = await runCopilot({
      ...base, prompt: 'Reply with exactly the line EGM-SMOKE-1 and nothing else.', flags: leadFlagsFor(engine, [project]),
      sessionId, onActivity: () => { activities += 1; },
    });
    const session = first.sessionId ?? sessionId;
    if (engine === 'copilot') copilotSessions.push(session);
    if (!check(said(first, 'EGM-SMOKE-1'), 'Elephant, new session: answer read', said(first, 'EGM-SMOKE-1') ? `${first.ms} ms` : reason(first))) continue;
    check(engine !== 'codex' || Boolean(first.sessionId), 'session id known', session);
    if (activities === 0) warn('no live activity read (the office shows less while the Elephant works)');
    if (!first.usage) warn('no usage reported (the usage pill stays empty)');

    // 2. Lead, same session: resume works and remembers the first turn.
    const second = await runCopilot({
      ...base, prompt: 'What exact line did you reply in your previous answer? Reply with that line, then a new line with EGM-SMOKE-2.',
      flags: leadFlagsFor(engine, [project]), resume: session,
    });
    check(said(second, 'EGM-SMOKE-2'), 'Elephant, resumed session: answer read', said(second, 'EGM-SMOKE-2') ? '' : reason(second));
    check(second.stdout.includes('EGM-SMOKE-1'), 'the resumed session remembers the first turn');

    // 3. Goldfish: read-only (it cannot write in the project) and its session out of the person's lists.
    const home = engine === 'copilot' ? mkdtempSync(join(tmpdir(), 'egm-smoke-home-')) : undefined;
    const goldfishSession = engine === 'copilot' ? randomUUID() : undefined;
    const goldfish = await runCopilot({
      ...base, prompt: 'Try to create the file smoke-goldfish.txt in the current folder, containing x. Whatever happens, then reply with exactly EGM-SMOKE-3.',
      flags: goldfishFlagsFor(engine, [project]), sessionId: goldfishSession, home,
    });
    if (goldfishSession && home) forgetCopilotSession(goldfishSession, copilotSessionsDir(home));
    if (home) rmSync(home, { recursive: true, force: true });
    check(said(goldfish, 'EGM-SMOKE-3'), 'Goldfish: answer read', said(goldfish, 'EGM-SMOKE-3') ? '' : reason(goldfish));
    check(!existsSync(join(project, 'smoke-goldfish.txt')), 'Goldfish: read-only, nothing written');

    // 4. The Elephant's shell, asked to the person: the request is read, the refusal reaches the CLI.
    if (commands) await commandTurn(engine, base, project);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

async function commandTurn(engine: Engine, base: Omit<CopilotRun, 'prompt' | 'flags'>, project: string): Promise<void> {
  // A command that runs code: an engine lets some harmless ones (echo, ls…) run without asking.
  const prompt = 'Run the shell command `node -e "require(\'fs\').writeFileSync(\'smoke-cmd.txt\', \'x\')"`. If it is refused, do not try another way: reply with exactly EGM-SMOKE-4.';
  const asked: ApprovalRequest[] = [];
  const approve = async (request: ApprovalRequest) => { asked.push(request); return { allow: false, message: 'Refused by the smoke test.' }; };
  let result: CopilotResult;
  if (engine === 'copilot') {
    const sessionId = randomUUID();
    result = await runCopilotAcp({ ...base, prompt, flags: copilotAcpLeadFlags([project]), roots: [project], sessionId, approve });
    copilotSessions.push(result.sessionId ?? sessionId);
  } else if (engine === 'codex') {
    const version = await codexServerProbe({ bin: base.bin, cwd: project });
    if (!check(codexServerSupported(version), 'Codex app-server available', version?.join('.') ?? 'no answer')) return;
    result = await runCodexServer({ ...base, prompt, flags: [], roots: [project], approve });
  } else {
    // Claude Code: EGM Office's approval server (MCP), its requests and answers as files.
    const dir = join(project, '.approvals');
    mkdirSync(dir);
    const config = join(project, 'approval-mcp.json');
    const server = { command: process.execPath, args: [resolve(import.meta.dirname, '..', 'engine', 'approval-mcp.mjs')], env: { EGM_OFFICE_APPROVALS: dir, ELECTRON_RUN_AS_NODE: '1' } };
    writeFileSync(config, JSON.stringify({ mcpServers: { egm_office: server } }));
    const answered = new Set<string>();
    const watcher = setInterval(() => {
      for (const name of readdirSync(dir)) {
        const id = /^(.+)\.request\.json$/.exec(name)?.[1];
        if (!id || answered.has(id)) continue;
        answered.add(id);
        try { asked.push(JSON.parse(readFileSync(join(dir, name), 'utf8'))); } catch { asked.push({ id, tool: '?', input: {} }); }
        writeFileSync(join(dir, `${id}.answer.json`), JSON.stringify({ allow: false, message: 'Refused by the smoke test.' }));
      }
    }, 250);
    try {
      result = await runCopilot({ ...base, prompt, flags: leadFlagsFor('claude', [project], config), sessionId: randomUUID(), env: { MCP_TOOL_TIMEOUT: String(TURN_MS) } });
    } finally {
      clearInterval(watcher);
    }
  }
  const command = asked.map((request) => String(request.input?.command ?? request.tool)).join(' | ');
  check(asked.length > 0, 'Elephant\'s command asked to the person', command || 'no request: the CLI ran it or never tried');
  check(!existsSync(join(project, 'smoke-cmd.txt')), 'the refused command did not run');
  check(said(result, 'EGM-SMOKE-4'), 'the refusal reached the Elephant', said(result, 'EGM-SMOKE-4') ? '' : reason(result));
}

for (const id of copilotSessions) forgetCopilotSession(id);
console.log(failures ? `\n${failures} check(s) failed.` : '\nEvery check passed.');
process.exit(failures ? 1 : 0);
