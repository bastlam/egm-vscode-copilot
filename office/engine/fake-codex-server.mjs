// Fake `codex app-server` for engine tests (see fake-codex.mjs): plays the Codex Elephant whose
// commands the person approves, over JSON-RPC on stdio, as Codex CLI 0.175 does.
//   EGM_FAKE_CODEX_SERVER=missing: no app-server (an older Codex CLI); =old: version 0.100.0.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const fail = (message, code = 2) => { process.stderr.write(message); process.exit(code); };

export async function serve(argv) {
  if (process.env.EGM_FAKE_CODEX_SERVER === 'missing') fail("error: unrecognized subcommand 'app-server'\n");
  const version = process.env.EGM_FAKE_CODEX_SERVER === 'old' ? '0.100.0' : '0.175.0';
  const disabled = argv.flatMap((arg, i) => (argv[i - 1] === '--disable' ? [arg] : []));
  for (const feature of ['multi_agent', 'multi_agent_v2', 'plugins', 'hooks']) if (!disabled.includes(feature)) fail(`${feature} must be off`);
  if (process.platform === 'win32' && !argv.includes('windows.sandbox="unelevated"')) fail('the Windows sandbox needs its mode');

  const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
  const notify = (method, params) => send({ method, params });
  let nextRequest = 0;
  const replies = new Map();
  /** Sends a server request and waits for the client's answer. */
  const request = (method, params) => new Promise((settle) => {
    const id = nextRequest++;
    replies.set(id, settle);
    send({ id, method, params });
  });
  let thread;
  let resumed = false;
  let settings = {};
  let totals = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  let steered = [];
  let steerWaiter;
  let turnNumber = 0;

  const usage = () => notify('thread/tokenUsage/updated', { threadId: thread, turnId: 't', tokenUsage: { total: { ...totals, totalTokens: 0, reasoningOutputTokens: 0 }, last: {} } });
  /** One model call of the turn. */
  const spend = () => {
    totals = { inputTokens: totals.inputTokens + 500, cachedInputTokens: totals.cachedInputTokens + 300, outputTokens: totals.outputTokens + 20 };
    usage();
  };
  const item = (method, value, turnId) => notify(method, { threadId: thread, turnId, item: value });
  const command = async (turnId, n, command, actions, decisions = ['accept', 'decline', 'cancel'], reason) => {
    const itemId = `call_${n}`;
    item('item/started', { type: 'commandExecution', id: itemId, command, commandActions: actions, status: 'inProgress' }, turnId);
    const reply = await request('item/commandExecution/requestApproval', {
      threadId: thread, turnId, itemId, startedAtMs: Date.now(), command, cwd: settings.cwd, commandActions: actions,
      availableDecisions: decisions, ...(reason ? { reason } : {}),
    });
    const decision = reply.result?.decision;
    if (!decisions.includes(decision)) fail(`decision not offered: ${JSON.stringify(reply)}`);
    item('item/completed', {
      type: 'commandExecution', id: itemId, command, commandActions: actions,
      status: decision === 'accept' ? 'completed' : 'declined', aggregatedOutput: decision === 'accept' ? 'ok' : '', exitCode: decision === 'accept' ? 0 : null,
    }, turnId);
    return decision;
  };
  const say = (turnId, text) => {
    spend();
    item('item/completed', { type: 'agentMessage', id: `msg_${randomUUID()}`, text }, turnId);
  };
  const end = (turnId, status = 'completed') => notify('turn/completed', { threadId: thread, turn: { id: turnId, items: [], status, error: null } });

  /** The Elephant's turn: what it does depends on the prompt, as in fake-codex.mjs. */
  async function play(prompt, turnId) {
    notify('turn/started', { threadId: thread, turn: { id: turnId, items: [], status: 'inProgress' } });
    item('item/completed', { type: 'reasoning', id: 'rs_1', summary: [], content: ['Je réfléchis.'] }, turnId);
    const args = /Workflow arguments from the person: (.*)/.exec(prompt)?.[1] ?? '';
    const wrapped = (script) => (process.platform === 'win32' ? `"C:\\WINDOWS\\system32\\cmd.exe" /c '${script}'` : `/bin/bash -lc '${script}'`);
    if (prompt.includes('Run the EGM workflow') && args.startsWith('FAKE-')) {
      if (!prompt.startsWith('# Codex note')) fail('the Codex lead misses its note');
      if (!prompt.includes('any other command is first shown to the person') || !prompt.includes('## Commands\n\nYou have a shell')) fail('the guide does not say commands are asked');
      // A read inside the project: allowed without the person.
      if (await command(turnId, 0, wrapped('rg -n TODO README.md'), [{ type: 'search', command: 'rg -n TODO README.md', query: 'TODO', path: 'README.md' }]) !== 'accept') fail('a read was not allowed');
      if (args === 'FAKE-REQUESTS') {
        // Approval requests as the test wrote them: [{ item?, method, params }], decisions told back.
        const decisions = [];
        for (const asked of JSON.parse(process.env.EGM_FAKE_CODEX_REQUESTS ?? '[]')) {
          if (asked.item) item('item/started', asked.item, turnId);
          const reply = await request(asked.method, { threadId: thread, turnId, cwd: settings.cwd, ...asked.params });
          decisions.push(reply.result?.decision ?? JSON.stringify(reply.result ?? reply.error));
        }
        say(turnId, `Décisions : ${decisions.join(' ')}\nEGM-OFFICE: DONE`);
        return end(turnId);
      }
      if (args === 'FAKE-TWO-COMMANDS') {
        const first = await command(turnId, 1, wrapped('npm test'), [{ type: 'unknown', command: 'npm test' }]);
        const second = await command(turnId, 2, wrapped('npm run lint'), [{ type: 'unknown', command: 'npm run lint' }]);
        say(turnId, `Commandes : ${first} ${second}\nEGM-OFFICE: DONE`);
        return end(turnId);
      }
      if (args === 'FAKE-CANCEL') {
        // Codex 0.175 under `untrusted` may offer only accept or cancel (cancel ends the turn).
        const decision = await command(turnId, 1, wrapped('npm test'), [{ type: 'unknown', command: 'npm test' }], ['accept', 'cancel']);
        if (decision === 'cancel') return end(turnId, 'interrupted');
        say(turnId, `Commande : ${decision}\nEGM-OFFICE: DONE`);
        return end(turnId);
      }
      const decision = await command(turnId, 1, wrapped('npm test'), [{ type: 'unknown', command: 'npm test' }], undefined, 'Lancer les tests');
      if (decision === 'decline' && args === 'FAKE-COMMAND') {
        // The person's words come as a steer of the same turn.
        if (steered.length === 0) await new Promise((settle) => { steerWaiter = settle; setTimeout(settle, 3000); });
      }
      const why = steered.length > 0 ? ` (${steered[0].split('\n')[0]})` : '';
      say(turnId, `Commande : ${decision}${why}\nEGM-OFFICE: DONE`);
      return end(turnId);
    }
    if (prompt.startsWith('The person refused this command in EGM Office')) {
      say(turnId, `Après refus : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE`);
      return end(turnId);
    }
    if (prompt.includes('Continue the EGM workflow')) {
      if (resumed) fail('a recovered lead must start a new thread');
      say(turnId, 'Repris sans session.\n\n```egm-gate\n{"question": "Nouvelle session", "options": ["Continuer"]}\n```');
      return end(turnId);
    }
    if (prompt.includes('Run the EGM workflow')) {
      if (resumed) fail('first lead turn must start a thread');
      if (!prompt.startsWith('# Codex note')) fail('the Codex lead misses its note');
      const runDir = /into (.+?)[\\/]dispatch[\\/]/.exec(prompt)?.[1];
      if (!runDir) fail('no dispatch directory in the guide');
      mkdirSync(join(runDir, 'dispatch'), { recursive: true });
      writeFileSync(join(runDir, 'dispatch', '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: 'Relire.' }));
      say(turnId, 'Je lis le skill.');
      say(turnId, 'Relecteurs lancés.\nEGM-OFFICE: WAIT');
      return end(turnId);
    }
    if (!resumed && turnNumber === 1) fail('later lead turns must resume the thread');
    if (prompt.startsWith('Goldfish results')) {
      say(turnId, 'Synthèse écrite.\n\n```egm-gate\n{"question": "Étape 7 terminée. Suite ?", "options": ["Passer à l’étape 8", "Arrêter"]}\n```');
      return end(turnId);
    }
    if (prompt.startsWith('EGM Office changed what your shell may do')) {
      say(turnId, `Changement noté : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE`);
      return end(turnId);
    }
    if (prompt.startsWith('The person resumes')) {
      const message = /Their message: (.*)/.exec(prompt)?.[1] ?? '';
      say(turnId, `Reprise.\n\n\`\`\`egm-gate\n{"question": "Reprise : ${message}", "options": ["Continuer"]}\n\`\`\``);
      return end(turnId);
    }
    if (prompt.startsWith('The person answered:')) {
      say(turnId, `Réponse reçue : ${prompt.split('\n')[0]}\nEGM-OFFICE: DONE`);
      return end(turnId);
    }
    fail(`unexpected prompt: ${prompt}`);
  }

  let rest = '';
  for await (const chunk of process.stdin) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const message = JSON.parse(line);
      if (message.method === undefined) {
        replies.get(message.id)?.(message);
        replies.delete(message.id);
        continue;
      }
      const reply = (result) => send({ id: message.id, result });
      const p = message.params ?? {};
      switch (message.method) {
        case 'initialize': reply({ userAgent: `egm-office/${version} (fake)`, codexHome: '/codex', platformFamily: 'unix', platformOs: 'linux' }); break;
        case 'initialized': break;
        case 'thread/start':
        case 'thread/resume': {
          if (p.approvalPolicy !== 'untrusted' || p.approvalsReviewer !== 'user' || p.sandbox !== 'workspace-write') fail(`commands are not asked to the person: ${JSON.stringify(p)}`);
          if (message.method === 'thread/resume') {
            if (p.threadId === process.env.EGM_FAKE_LOST) {
              send({ id: message.id, error: { code: -32600, message: `no rollout found for thread id ${p.threadId}` } });
              break;
            }
            if (!String(p.threadId).startsWith('codex-')) fail(`resumed a thread codex never started: ${p.threadId}`);
            resumed = true;
            totals = { inputTokens: 1000, cachedInputTokens: 600, outputTokens: 40 };
          }
          settings = p;
          thread = p.threadId ?? `codex-${randomUUID()}`;
          reply({ thread: { id: thread }, model: p.model ?? 'default' });
          break;
        }
        case 'turn/start': {
          if (p.threadId !== thread) fail('turn on another thread');
          turnNumber += 1;
          const turnId = `turn-${turnNumber}`;
          steered = [];
          reply({ turn: { id: turnId, items: [], status: 'inProgress' } });
          // The thread's totals so far come first, before the turn starts.
          usage();
          void play(p.input?.[0]?.text ?? '', turnId);
          break;
        }
        case 'turn/steer':
          steered.push(p.input?.[0]?.text ?? '');
          reply({ turnId: p.expectedTurnId });
          steerWaiter?.();
          break;
        default: send({ id: message.id, error: { code: -32600, message: `unknown method ${message.method}` } });
      }
    }
  }
}
