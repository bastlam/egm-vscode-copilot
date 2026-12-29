// A stand-in for engine.ts in extension.test.ts: no CLI, no model. The test plays the Elephant
// (`fake.runs`, their `event` and `ask`) and Willy (`fake.helps`, answered with `reply`).
import { EventEmitter } from 'node:events';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

/** What the extension did with the engine since the last reset(). */
export const fake = {
  runs: [],
  helps: [],
  reset() { this.runs = []; this.helps = []; },
};

export class OfficeRun extends EventEmitter {
  approvals = [];
  stops = 0;

  constructor(options) {
    super();
    this.options = options;
    this.runDir = options.resume?.runDir ?? join(options.project, '.egm-office', 'runs', `${options.workflow}-${fake.runs.length + 1}`);
    this.runId = basename(this.runDir);
    mkdirSync(this.runDir, { recursive: true });
    fake.runs.push(this);
  }

  start() {
    const { workflow, model, goldfishModel, resume } = this.options;
    this.save('running');
    this.event({ type: 'run.start', runId: this.runId, runDir: this.runDir, workflow, model, goldfishModel, resumed: !!resume });
    return new Promise((resolve) => {
      this.end = (status) => {
        this.save(status);
        this.event({ type: 'run.end', status, turns: 1 });
        resolve(status);
      };
    });
  }

  /** The Elephant's question: resolves with the person's answer. */
  async ask(question) {
    this.event({ type: 'question', question });
    const answer = await this.options.answer({ question });
    this.event({ type: 'answer', answer });
    return answer;
  }

  event(event) {
    appendFileSync(join(this.runDir, 'events.jsonl'), `${JSON.stringify({ ts: Date.now(), ...event })}\n`);
    this.emit('event', event);
  }

  save(status) {
    const { engine, workflow, args, model, goldfishModel, language } = this.options;
    const date = '2026-01-01T00:00:00.000Z';
    writeFileSync(join(this.runDir, 'run.json'), JSON.stringify({
      runId: this.runId, runDir: this.runDir, sessionId: 'session-1', engine, workflow, args, model, goldfishModel, language,
      status, turns: 1, created: date, updated: date,
    }));
  }

  stop() { this.stops += 1; }

  answerApproval(...args) { this.approvals.push(args); }
}

export function listRuns(project) {
  const root = join(project, '.egm-office', 'runs');
  if (!existsSync(root)) return [];
  return readdirSync(root).map((name) => ({ ...JSON.parse(readFileSync(join(root, name, 'run.json'), 'utf8')), runDir: join(root, name) }));
}

export const askHelper = (options) => new Promise((reply) => { fake.helps.push({ options, reply }); });
export const pendingQuestion = () => ({ question: 'Asked again?' });
export const summarizeReport = () => ({});
export const lastHelperConversation = () => undefined;
export const forgetHelper = () => {};
export const forgetApprovals = () => {};
