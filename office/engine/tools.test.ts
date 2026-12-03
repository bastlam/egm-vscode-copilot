// Tests the EGM Office chat tools' run tracker (office/tools.cjs) without VS Code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { RunTracker, workflowOf } = require('../tools.cjs');

function fakeRun() {
  const run = new EventEmitter();
  let finish: (status: string) => void = () => {};
  const done = new Promise<string>((resolve) => { finish = resolve; });
  return { run, done, finish };
}

const folder = join('/', 'projet');

test('workflow names are accepted with or without the egm- prefix', () => {
  assert.equal(workflowOf('review'), 'egm-review');
  assert.equal(workflowOf('egm-drift-report'), 'egm-drift-report');
  assert.equal(workflowOf('/Brainstorm'), 'egm-brainstorm');
  assert.equal(workflowOf('deploy'), undefined);
});

test('the tracker waits for a gate, then digests what happened and the question to ask', async () => {
  const { run, done } = fakeRun();
  const tracker = new RunTracker(run, done, { folder, label: 'Revue' });
  const waiting = tracker.wait(5_000);
  run.emit('event', { type: 'stage', label: 'Étape 7 — Revue critique' });
  run.emit('event', { type: 'goldfish.start', key: 'style' });
  run.emit('event', { type: 'goldfish.end', key: 'style', status: 'completed', attempt: 1, report: join(folder, '.egm-office', 'r.md'),
    summary: { blocker: 1, major: 2, nit: 0, excerpt: 'Section absente.' } });
  run.emit('event', { type: 'goldfish.end', key: 'zoom_out', status: 'failed', attempt: 2 });
  run.emit('event', { type: 'deliverable', path: join(folder, 'critic_report.md') });
  run.emit('event', { type: 'lead.turn.end', end: 'gate', output: 'Synthèse écrite.\n```egm-gate\n{}\n```' });
  assert.equal(tracker.settled, false);
  run.emit('event', { type: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Pause'] } });
  assert.equal(await waiting, true);
  const text = tracker.digest();
  assert.match(text, /Stage: Étape 7 — Revue critique/);
  assert.match(text, /Goldfish style: 1 blocker, 2 majors — "Section absente\." \(report: \.egm-office\/r\.md\)/);
  assert.match(text, /Goldfish zoom_out: did not review/);
  assert.match(text, /Deliverable written: critic_report\.md/);
  assert.match(text, /Elephant:\nSynthèse écrite\./);
  assert.doesNotMatch(text, /egm-gate/);
  assert.match(text, /WAITING FOR THE PERSON[\s\S]*Question: Suite \?\n1\. Étape 8\n2\. Pause/);
  // The next digest only has what is new.
  assert.doesNotMatch(tracker.digest(), /Goldfish style/);
});

test('answers naming an option become "option i: text"; other answers are passed as given', () => {
  const { run, done } = fakeRun();
  const tracker = new RunTracker(run, done, { folder, label: 'Revue' });
  run.emit('event', { type: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Pause'] } });
  assert.equal(tracker.answerFor('2'), 'option 1: Pause');
  assert.equal(tracker.answerFor(' étape 8 '), 'option 0: Étape 8');
  assert.equal(tracker.answerFor('2. Pause'), 'option 1: Pause', 'number and text, as listed');
  assert.equal(tracker.answerFor('2) pause'), 'option 1: Pause');
  assert.equal(tracker.answerFor('1. Pause'), '1. Pause', 'number and text that disagree are passed as given');
  assert.equal(tracker.answerFor('Autre chose'), 'Autre chose');
  run.emit('event', { type: 'answer', answer: 'option 1: Pause' });
  assert.equal(tracker.pending, null);
  run.emit('event', { type: 'question', question: 'Quel public ?' });
  assert.equal(tracker.answerFor('1'), '1', 'an open question takes the words as they are');
});

test('the tracker returns at the end of the run, and after its time limit while still running', async () => {
  const { run, done, finish } = fakeRun();
  const tracker = new RunTracker(run, done, { folder, label: 'Brainstorm' });
  run.emit('event', { type: 'goldfish.start', key: 'style' });
  assert.equal(await tracker.wait(30), false, 'time is up, nothing to decide yet');
  assert.match(tracker.digest(), /still running \(1 Goldfish at work\)\. Call egmOffice_status/);
  const waiting = tracker.wait(5_000);
  finish('stopped');
  assert.equal(await waiting, true);
  assert.match(tracker.digest(), /ended: stopped\. It can be resumed with egmOffice_resume/);
});

test('an aborted wait returns at once', async () => {
  const { run, done } = fakeRun();
  const tracker = new RunTracker(run, done, { folder, label: 'Revue' });
  const abort = new AbortController();
  const waiting = tracker.wait(60_000, abort.signal);
  abort.abort();
  assert.equal(await waiting, false);
});

test('the tools start an action, hand back the gate, pass the answer on and follow it to the end', async () => {
  const Module = require('node:module');
  const original = Module._load;
  const registered = new Map<string, { invoke: (o: unknown, t?: unknown) => Promise<{ parts: Array<{ value: string }> }> }>();
  const vscodeStub = {
    LanguageModelToolResult: class { parts: unknown[]; constructor(parts: unknown[]) { this.parts = parts; } },
    LanguageModelTextPart: class { value: string; constructor(value: string) { this.value = value; } },
    MarkdownString: class { value: string; constructor(value: string) { this.value = value; } },
    lm: { registerTool: (name: string, tool: never) => { registered.set(name, tool); return { dispose() {} }; } },
  };
  Module._load = (request: string, ...rest: unknown[]) => (request === 'vscode' ? vscodeStub : original(request, ...rest));
  try {
    const { registerTools } = require('../tools.cjs');
    let tracker: InstanceType<typeof RunTracker> | undefined;
    const { run, done, finish } = fakeRun();
    const answers: string[] = [];
    const resumed: Array<string | undefined> = [];
    registerTools({}, {
      startTool: async (_c: unknown, input: { workflow: string; args: string }) => {
        assert.deepEqual([input.workflow, input.args], ['egm-review', 'docs/spec.md']);
        tracker = new RunTracker(run, done, { folder, label: 'Revue' });
        setTimeout(() => run.emit('event', { type: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Pause'] } }), 10);
        return { run };
      },
      answer: (text: string) => {
        answers.push(text);
        // Like the engine: the answer event comes a moment after the answer is handed over.
        setTimeout(() => run.emit('event', { type: 'answer', answer: text }), 20);
        setTimeout(() => finish('done'), 40);
        return true;
      },
      resumeTool: async (_c: unknown, input: { message?: string }) => {
        resumed.push(input.message);
        if (input.message === 'rien') return 'No action was resumed: there was none to resume in this project.';
        const again = fakeRun();
        tracker = new RunTracker(again.run, again.done, { folder, label: 'Revue' });
        setTimeout(() => again.run.emit('event', { type: 'question', question: 'Document relu ?' }), 10);
        return { run: again.run };
      },
      stop: () => finish('stopped'),
      getTracker: () => tracker,
    });
    assert.deepEqual([...registered.keys()], ['egmOffice_start', 'egmOffice_resume', 'egmOffice_answer', 'egmOffice_status', 'egmOffice_stop']);
    const started = await registered.get('egmOffice_start')!.invoke({ input: { workflow: 'review', args: 'docs/spec.md' } });
    assert.match(started.parts[0].value, /Question: Suite \?\n1\. Étape 8\n2\. Pause/);
    const answered = await registered.get('egmOffice_answer')!.invoke({ input: { answer: 'Pause' } });
    assert.deepEqual(answers, ['option 1: Pause']);
    assert.match(answered.parts[0].value, /Answer given: Pause[\s\S]*Action "Revue" finished\./);
    assert.doesNotMatch(answered.parts[0].value, /WAITING FOR THE PERSON/, 'the question just answered is not handed back');
    await assert.rejects(registered.get('egmOffice_answer')!.invoke({ input: { answer: 'x' } }), /No EGM Office action is running/);
    await assert.rejects(registered.get('egmOffice_start')!.invoke({ input: { workflow: 'deploy' } }), /Unknown EGM workflow/);
    // Resuming from the chat: the note goes to the Elephant, then the action is followed as usual.
    const back = await registered.get('egmOffice_resume')!.invoke({ input: { message: 'Les modifications sont faites.' } });
    assert.match(back.parts[0].value, /WAITING FOR THE PERSON[\s\S]*Document relu \?/);
    await assert.rejects(registered.get('egmOffice_resume')!.invoke({ input: { message: 'rien' } }), /No action was resumed/);
    assert.deepEqual(resumed, ['Les modifications sont faites.', 'rien']);
  } finally {
    Module._load = original;
  }
});
