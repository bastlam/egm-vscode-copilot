// EGM Office extension tools for Copilot Chat (they replace the former @egm-office participant):
// start or resume an action, answer the Elephant, follow it, stop it.
'use strict';
const path = require('node:path');

/** Short names accepted for `workflow` (the skill and the agent may use either form). */
const WORKFLOWS = {
  brainstorm: 'egm-brainstorm', draft: 'egm-draft', review: 'egm-review', 'review-loop': 'egm-review-loop',
  resolve: 'egm-resolve', lite: 'egm-lite', 'drift-report': 'egm-drift-report',
};
/** Longest a tool call waits for the next decision before handing back "still running". */
const WAIT_MS = 10 * 60_000;

function workflowOf(name) {
  const key = String(name ?? '').trim().toLowerCase().replace(/^\/+/, '');
  if (Object.values(WORKFLOWS).includes(key)) return key;
  return WORKFLOWS[key.replace(/^egm-/, '')];
}

function counts(summary) {
  if (!summary) return 'no classified findings';
  const parts = [[summary.blocker, 'blocker'], [summary.major, 'major'], [summary.nit, 'nit']]
    .filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}${n > 1 ? 's' : ''}`);
  return parts.length ? parts.join(', ') : 'no classified findings';
}

function leadText(output) {
  // The markers as the engine reads them, typeset variants included ("EGM‑OFFICE : WAIT").
  const text = String(output || '').replace(/```egm-gate[\s\S]*$/, '')
    .replace(/EGM[-‐-―−]OFFICE[ \t  ]*:[ \t  ]*(WAIT|DONE)\s*$/i, '').trim();
  return text.length > 3000 ? `${text.slice(0, 3000)}…` : text;
}

/**
 * Follows one run for the tools: keeps its events, the decision it waits for (gate or open
 * question) and its final status. `digest()` returns what happened since the previous call.
 */
class RunTracker {
  constructor(run, done, { folder, label }) {
    this.folder = folder;
    this.label = label;
    this.events = [];
    this.cursor = 0;
    this.pending = null;
    this.status = null;
    this.waiters = new Set();
    this.onEvent = (event) => {
      this.events.push(event);
      if (event.type === 'gate' || event.type === 'question') this.pending = event;
      else if (event.type === 'answer' || event.type === 'lead.turn.start' || event.type === 'run.end') this.pending = null;
      this.wake();
    };
    run.on('event', this.onEvent);
    done.then((status) => {
      this.status = status;
      this.pending = null;
      run.off?.('event', this.onEvent);
      this.wake();
    });
  }

  wake() {
    // A waiter that is not satisfied yet adds itself back: run a copy, then the new set.
    const waiters = [...this.waiters];
    this.waiters.clear();
    for (const check of waiters) check();
  }

  /** True once the run waits for the person or has ended. */
  get settled() {
    return !!this.pending || !!this.status;
  }

  /** Waits until the run settles, the time is up or `signal` aborts; resolves to `settled`. */
  wait(ms = WAIT_MS, signal) {
    if (this.settled || signal?.aborted) return Promise.resolve(this.settled);
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); signal?.removeEventListener?.('abort', done); this.waiters.delete(check); resolve(this.settled); };
      const check = () => (this.settled ? done() : this.waiters.add(check));
      const timer = setTimeout(done, ms);
      signal?.addEventListener?.('abort', done, { once: true });
      this.waiters.add(check);
    });
  }

  rel(file) {
    if (!file) return '';
    const relative = path.relative(this.folder, file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? file : relative.split(path.sep).join('/');
  }

  /** What happened since the previous digest, then the decision awaited or the final status. */
  digest() {
    const lines = [];
    for (const e of this.events.slice(this.cursor)) {
      if (e.type === 'stage') lines.push(`Stage: ${e.label}`);
      else if (e.type === 'goldfish.end' && e.status === 'completed') {
        lines.push(`Goldfish ${e.key}: ${counts(e.summary)}${e.summary?.excerpt ? ` — "${e.summary.excerpt}"` : ''} (report: ${this.rel(e.report)})`);
      } else if (e.type === 'goldfish.end' && (e.attempt >= 2 || e.attempt === 0)) {
        lines.push(`Goldfish ${e.key}: did not review (not run; never count it as zero findings)`);
      } else if (e.type === 'deliverable') lines.push(`Deliverable written: ${this.rel(e.path)}`);
      else if (e.type === 'answer') lines.push(`Answer given: ${String(e.answer).replace(/^option \d+: /, '')}`);
      else if (e.type === 'lead.turn.end' && e.end !== 'wait') {
        const text = leadText(e.output);
        if (text) lines.push(`Elephant:\n${text}`);
      } else if (e.type === 'lead.session.new') lines.push("The lead's earlier session no longer exists: it continues in a new session, from the run history.");
      else if (e.type === 'lead.error') lines.push(`Lead error: ${String(e.detail || '').slice(-800)}`);
    }
    this.cursor = this.events.length;
    lines.push('', this.state());
    return lines.join('\n');
  }

  /** One paragraph on where the run stands, for the agent to act on. */
  state() {
    if (this.status) {
      return this.status === 'done'
        ? `Action "${this.label}" finished.`
        : `Action "${this.label}" ended: ${this.status}. It can be resumed with egmOffice_resume (or Reprendre in the EGM Office panel).`;
    }
    if (this.pending?.type === 'gate') {
      const { question, options } = this.pending.gate;
      return [
        'WAITING FOR THE PERSON. Ask them this question with these options, word for word, and wait for their choice:',
        `Question: ${question}`,
        ...options.map((option, i) => `${i + 1}. ${option}`),
        'Then call egmOffice_answer with their choice. Never choose for them.',
      ].join('\n');
    }
    if (this.pending?.type === 'question') {
      return [
        'WAITING FOR THE PERSON. Show them this question in full and wait for their answer:',
        this.pending.question,
        'Then call egmOffice_answer with their words. Never answer for them.',
      ].join('\n');
    }
    const working = this.events.filter((e) => e.type === 'goldfish.start').length - this.events.filter((e) => e.type === 'goldfish.end').length;
    return `Action "${this.label}" is still running${working > 0 ? ` (${working} Goldfish at work)` : ''}. Call egmOffice_status to wait for the next step.`;
  }

  /** The pending question was just answered: the next wait is for what follows it. */
  answered() {
    this.pending = null;
  }

  /**
   * The answer as the engine expects it: "option i: text" when it names one of the options, by
   * its number ("3"), its text, or both as listed ("3. text").
   */
  answerFor(text) {
    const answer = String(text ?? '').trim();
    if (this.pending?.type !== 'gate') return answer;
    const options = this.pending.gate.options;
    const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const numbered = /^(\d+)\s*[.)\-:]?\s*(.*)$/s.exec(answer);
    let index = -1;
    if (numbered) {
      const i = Number(numbered[1]) - 1;
      if (i >= 0 && i < options.length && (!numbered[2] || same(numbered[2], options[i]))) index = i;
    }
    if (index < 0) index = options.findIndex((option) => same(option, answer));
    return index >= 0 ? `option ${index}: ${options[index]}` : answer;
  }
}

/** Registers egmOffice_start, egmOffice_resume, egmOffice_answer, egmOffice_status and egmOffice_stop. */
function registerTools(context, api) {
  /** Text of the interface language (English when the extension gives no translator, as in tests). */
  const text = (key, vars) => (api.tr ? api.tr() : require('./media/i18n.js').translator('en'))(key, vars);
  const vscode = require('vscode');
  const result = (text) => new vscode.LanguageModelToolResult([new vscode.LanguageModelTextPart(text)]);
  const tracker = () => api.getTracker();

  /** Waits for the next decision or the end; cancelling the call stops the action, as in the panel. */
  async function follow(token) {
    const abort = new AbortController();
    const cancel = token?.onCancellationRequested?.(() => { abort.abort(); api.stop(); });
    try {
      await tracker().wait(WAIT_MS, abort.signal);
      return result(tracker().digest());
    } finally {
      cancel?.dispose();
    }
  }

  const start = {
    prepareInvocation(options) {
      const workflow = workflowOf(options.input?.workflow) ?? options.input?.workflow;
      return {
        invocationMessage: text('tool.startRunning', { workflow }),
        confirmationMessages: {
          title: text('tool.startTitle'),
          message: new vscode.MarkdownString(text('tool.startMessage', {
            workflow, target: options.input?.args ? text('tool.startTarget', { args: options.input.args }) : '',
          })),
        },
      };
    },
    async invoke(options, token) {
      const input = options.input ?? {};
      const workflow = workflowOf(input.workflow);
      if (!workflow) throw new Error(`Unknown EGM workflow "${input.workflow}". Use one of: ${Object.keys(WORKFLOWS).join(', ')}.`);
      const handle = await api.startTool(context, { workflow, args: String(input.args ?? ''), language: input.language });
      if (typeof handle === 'string') throw new Error(handle);
      return follow(token);
    },
  };

  const resume = {
    prepareInvocation() {
      return {
        invocationMessage: text('tool.resumeRunning'),
        confirmationMessages: {
          title: text('tool.resumeTitle'),
          message: new vscode.MarkdownString(text('tool.resumeMessage')),
        },
      };
    },
    async invoke(options, token) {
      const handle = await api.resumeTool(context, { message: options.input?.message });
      if (typeof handle === 'string') throw new Error(handle);
      return follow(token);
    },
  };

  const answer = {
    prepareInvocation(options) {
      return { invocationMessage: text('tool.answerRunning', { answer: String(options.input?.answer ?? '').slice(0, 60) }) };
    },
    async invoke(options, token) {
      const t = tracker();
      if (!t || t.status) throw new Error('No EGM Office action is running. Start one with egmOffice_start.');
      if (!t.pending) return result(`Nothing is waiting for an answer.\n\n${t.state()}`);
      if (!api.answer(t.answerFor(options.input?.answer))) throw new Error('The question was already answered (in the EGM Office panel?). Call egmOffice_status.');
      // The engine reports the answer a moment later: without this the wait would return at once
      // with the question just answered, and the agent would ask it again.
      t.answered();
      return follow(token);
    },
  };

  const status = {
    prepareInvocation() {
      return { invocationMessage: text('tool.statusRunning') };
    },
    async invoke(options, token) {
      if (!tracker()) return result('No EGM Office action has run in this window yet. Start one with egmOffice_start.');
      return follow(token);
    },
  };

  const stopTool = {
    prepareInvocation() {
      return {
        invocationMessage: text('tool.stopRunning'),
        confirmationMessages: { title: text('tool.stopTitle'), message: text('tool.stopMessage') },
      };
    },
    async invoke() {
      const t = tracker();
      if (!t || t.status) return result('No EGM Office action is running.');
      api.stop();
      await t.wait(15_000);
      return result(t.digest());
    },
  };

  return [
    vscode.lm.registerTool('egmOffice_start', start),
    vscode.lm.registerTool('egmOffice_resume', resume),
    vscode.lm.registerTool('egmOffice_answer', answer),
    vscode.lm.registerTool('egmOffice_status', status),
    vscode.lm.registerTool('egmOffice_stop', stopTool),
  ];
}

module.exports = { registerTools, RunTracker, workflowOf, WORKFLOWS, WAIT_MS };
