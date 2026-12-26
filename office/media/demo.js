// EGM Office demo: a scripted brainstorm and a scripted review, played by the panel itself. No
// engine, no model, no token: the same events as a real action, with made-up reports.
(function () {
  'use strict';
  const LENSES7 = ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'implementation_readiness', 'codebase_details'];

  /**
   * Texts of the demo, by interface language: locales/demo/, brought by the page (extension.cjs,
   * html). A language without a file gets English.
   */
  const TEXT = window.EGMLocales.demo;
  const textsOf = (lang) => TEXT[String(lang || '').slice(0, 2)] || TEXT.en;
  /** `{name}` filled from `vars`, in one pass: what is filled in is not read again. */
  const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? vars[name] : all));
  /** The documents are lists of lines in the files. */
  const documentText = (lines) => lines.join('\n');

  const COUNTS = {
    zoom_out: [0, 1, 2], inventive_catalyst: [0, 2, 1], design_critic: [2, 3, 1], structural: [1, 2, 3],
    comprehension: [0, 1, 1], implementation_readiness: [0, 2, 1], codebase_details: [0, 1, 2], style: [0, 4, 3],
  };

  /** A made-up report whose findings match the counts shown in the panel (the first one is the excerpt). */
  function reportText(x, key, [blocker, major, nit]) {
    const levels = [...Array(blocker).fill('blocker'), ...Array(major).fill('major'), ...Array(nit).fill('nit')];
    const items = levels.map((level, i) => `${i + 1}. **${x.severity[level]}** — ${i === 0 ? x.excerpts[key] : x.more[(i - 1) % x.more.length]}`);
    return `# ${filled(x.reportTitle, { lens: x.lenses[key] })}

> ${x.reportNote}

## ${x.findings}

${items.join('\n')}

## ${x.holds}

- ${x.holdsItem}
`;
  }

  /**
   * The demo `name` (brainstorm | review) in the language `lang`: the reset message, the steps
   * ([ms after the previous one, event], { waitAnswer: true } after each question, and for a
   * brainstorm { ask: idea } first, its idea filled in the office's text box), and
   * the made-up files the panel may read (path -> markdown).
   */
  function demo(name, lang) {
    const x = textsOf(lang);
    const review = name === 'review';
    const workflow = review ? 'egm-review' : 'egm-brainstorm';
    const lenses = review ? ['design_critic', 'structural', 'style'] : LENSES7;
    const files = {};
    const ends = lenses.map((key, i) => {
      const report = `.egm-office/demo/${name}/${key}.md`;
      const [blocker, major, nit] = COUNTS[key];
      files[report] = reportText(x, key, [blocker, major, nit]);
      return [i === 0 ? (review ? 6500 : 8500) : 900, {
        type: 'goldfish.end', id: `01-${key}`, key, status: 'completed', attempt: 1, ms: 14000 + i * 1300, report,
        summary: { blocker, major, nit, excerpt: x.excerpts[key] },
      }];
    });
    const deliverable = review ? 'docs/critic_report.md' : 'docs/brief-export.md';
    files[deliverable] = documentText(review ? x.critic : x.brief);
    // The document a review reads: first among the Elephant's files, as in a real review.
    const target = 'docs/design-export.md';
    if (review) files[target] = documentText(x.design);
    // A brainstorm starts like a real one: its idea, typed in the office (here, filled in already).
    const steps = [
      ...(review ? [] : [{ ask: x.bIdea }]),
      [0, { type: 'run.start', model: x.model, workflow }],
      [100, { type: 'stage', stage: review ? '7' : 'brainstorm', label: '' }],
      ...(review ? [[100, { type: 'source', path: target, role: 'target' }]] : []),
      [100, { type: 'lead.turn.start', turn: 1 }],
      // The Elephant's turns last long enough to see what it does (activity below: reading, the
      // web, writing…), each posture held a few seconds as in a real action.
      [turnMs(name, 1), { type: 'lead.turn.end', turn: 1, ms: turnMs(name, 1), end: 'wait', output: review ? x.rTurn1 : x.bTurn1 }],
      ...lenses.map((key, i) => [i === 0 ? 200 : 350, { type: 'goldfish.start', id: `01-${key}`, key, title: key, attempt: 1, ...(review ? {} : { mode: 'brainstorm' }) }]),
      ...ends,
      [1500, { type: 'lead.turn.start', turn: 2 }],
      [turnMs(name, 2), { type: 'lead.turn.end', turn: 2, ms: turnMs(name, 2), end: 'gate', output: review ? x.rTurn2 : x.bTurn2 }],
      [100, { type: 'deliverable', path: deliverable, turn: 2 }],
      [100, { type: 'gate', gate: { question: review ? x.rGate : x.bGate, options: review ? x.rOptions : x.bOptions } }],
      { waitAnswer: true },
      [300, { type: 'lead.turn.start', turn: 3 }],
      // A second question, so that « Resume the previous conversation » of the dunce's help shows.
      [turnMs(name, 3), { type: 'lead.turn.end', turn: 3, ms: turnMs(name, 3), end: 'gate', output: review ? x.rTurn3 : x.bTurn3 }],
      [100, { type: 'gate', gate: { question: review ? x.rGate2 : x.bGate2, options: review ? x.rOptions2 : x.bOptions2 } }],
      { waitAnswer: true },
      [300, { type: 'lead.turn.start', turn: 4 }],
      [turnMs(name, 4), { type: 'lead.turn.end', turn: 4, ms: turnMs(name, 4), end: 'done', output: review ? x.rTurn4 : x.bTurn4 }],
      [200, { type: 'run.end', status: 'done', turns: 4 }],
    ];
    return {
      reset: { type: 'reset', action: review ? x.review : x.brainstorm, workflow, model: x.model, project: x.project },
      steps,
      files,
      // The frieze of EGM's path as the extension would work it out (flow.cjs): a review of a
      // design written elsewhere, or a brainstorm; then, once it ends, the next step to start.
      flow: { type: 'flow', workflow, steps: review
        ? [{ key: 'brainstorm', state: 'skipped' }, { key: 'draft', state: 'skipped', doc: target }, { key: 'review', state: 'current' }, { key: 'resolve', state: 'todo' }]
        : [{ key: 'brainstorm', state: 'current' }, { key: 'draft', state: 'todo' }, { key: 'review', state: 'todo' }, { key: 'resolve', state: 'todo' }] },
      flowEnd: { type: 'flow', workflow, steps: review
        ? [{ key: 'brainstorm', state: 'skipped' }, { key: 'draft', state: 'skipped', doc: target }, { key: 'review', state: 'done', doc: deliverable }, { key: 'resolve', state: 'next' }]
        : [{ key: 'brainstorm', state: 'done', doc: deliverable }, { key: 'draft', state: 'next' }, { key: 'review', state: 'todo' }, { key: 'resolve', state: 'todo' }] },
      // « What next? » as the extension would work it out (next.cjs): read, then the usual next action.
      next: { type: 'next', workflow, steps: [
        { kind: 'read', path: deliverable },
        review ? { kind: 'action', workflow: 'egm-resolve', report: deliverable } : { kind: 'action', workflow: 'egm-draft', source: deliverable },
      ] },
    };
  }

  /**
   * The dunce's help in the demo (it plays the extension's part, see panel.js demoAnswers):
   * `question` counts the demo's questions from 0, `first` is the conversation's first message,
   * `resumed` the first message of a resumed conversation. Written in advance: no model reads.
   */
  function helpReply(name, lang, { question = 0, first = true, resumed = false } = {}) {
    const x = textsOf(lang);
    const own = x.help[name]?.[question];
    if (resumed) return x.helpIntro + x.helpResumed + (own || x.helpMore);
    return x.helpIntro + (first && own ? own : x.helpMore);
  }

  /** The document of « Ask someone's opinion » in the demo, about the question shown. */
  function opinion(lang, question, options) {
    const x = textsOf(lang).opinion;
    return { heading: x.heading, file: '.egm-office/runs/demo/opinions/01.md', text: filled(documentText(x.text), { question, options: (options || []).map((o, i) => `${i + 1}. ${o}`).join('\n') }) };
  }

  /** The model list and cost the demo shows in the help. */
  function helpModels(lang) {
    const x = textsOf(lang);
    return { models: [{ id: 'demo', label: x.helpModel }], selected: 'demo', cost: x.helpCost };
  }

  /**
   * What the Elephant (a turn) or a Goldfish (a review) does in the demo's live activity: made-up
   * thoughts, tools and results, played one by one by panel.js. Written in advance: no model runs.
   */
  function activity(event, lang, name = 'review', answer = '') {
    const a = textsOf(lang).activity;
    if (event.type === 'lead.turn.start') return leadActivity(a, event.turn, name, answer);
    if (event.type === 'goldfish.start') {
      // Spaced out as the Elephant's are, so that each posture shows at its desk (scene.js).
      return [
        { wait: 300, kind: 'thought', text: a.fishThought },
        { wait: 1000, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' },
        { wait: 300, kind: 'output', text: a.excerpt },
        { wait: 2200, kind: 'tool', tool: 'WebFetch', text: 'https://www.rfc-editor.org/rfc/rfc4180' },
        { wait: 2000, kind: 'tool', tool: 'Glob', text: 'src/**/*.ts' },
        { wait: 300, kind: 'output', text: 'src/export/csv.ts\nsrc/orders/order.ts' },
        { wait: 1000, kind: 'tool', tool: 'Read', text: 'src/export/pdf.ts' },
        { wait: 300, kind: 'output', text: a.missing, error: true },
        { wait: 1500, kind: 'thought', text: a.fishThought2 },
      ];
    }
    return [];
  }

  /**
   * The Elephant's made-up activity in turn `turn` of the demo `name`: { wait } is the time before
   * each line (ms), long enough between postures (reading, writing, a command, the web, thinking)
   * for the office to show each one (scene.js holds a posture 3.5 s at least). Turns 3 and 4 follow
   * the answer to the question before them (`option N: …`): each option shows another posture.
   */
  function leadActivity(a, turn, name, answer = '') {
    const review = name === 'review';
    const deliverable = review ? 'docs/critic_report.md' : 'docs/brief-export.md';
    const write = (file) => [{ wait: 3800, kind: 'tool', tool: 'Edit', text: file }, { wait: 500, kind: 'output', text: a.written }];
    if (turn === 1) {
      return [
        { wait: 300, kind: 'thought', text: a.leadThought },
        { wait: 3800, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' },
        { wait: 600, kind: 'output', text: a.excerpt },
        { wait: 1200, kind: 'tool', tool: 'Grep', text: 'export  (src)' },
        { wait: 400, kind: 'output', text: 'src/export/csv.ts:12: export function exportCsv(rows)\nsrc/orders/order.ts:4: export interface Order' },
        { wait: 1500, kind: 'tool', tool: 'Write', text: '.egm-office/runs/demo/dispatch/01-design_critic.json' },
        { wait: 400, kind: 'output', text: a.written },
        { wait: 1200, kind: 'text', text: a.leadMessage },
      ];
    }
    if (turn === 2) {
      return [
        { wait: 300, kind: 'thought', text: a.synthThought },
        { wait: 3800, kind: 'tool', tool: 'Read', text: `.egm-office/demo/${name}/design_critic.md` },
        { wait: 3700, kind: 'tool', tool: 'Write', text: deliverable },
        { wait: 400, kind: 'output', text: a.written },
      ];
    }
    const option = Number(/^option (\d+)/.exec(String(answer))?.[1] ?? -1);
    const think = (text) => [{ wait: 300, kind: 'thought', text }];
    let doing;
    if (turn === 3) {
      // First question: go on (reading), rework with the agent (writing), pause (thinking).
      doing = option === 0 ? [{ wait: 3800, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' }, { wait: 600, kind: 'output', text: a.excerpt }]
        : option === 1 ? write(review ? 'docs/design-export.md' : deliverable)
          : think(a.pauseThought);
    } else if (review) {
      // Keep the blockers open (a command: the report kept in git), or mark them accepted (writing).
      doing = option === 0
        ? [{ wait: 3800, kind: 'tool', tool: 'Bash', text: 'git log --oneline -3 -- docs/critic_report.md' }, { wait: 600, kind: 'output', text: a.history }]
        : write(deliverable);
    } else {
      // Refunded orders: look for them in the code (reading), on the web, or note them in the brief.
      doing = option === 0 ? [{ wait: 3800, kind: 'tool', tool: 'Grep', text: 'refund  (src)' }, { wait: 600, kind: 'output', text: a.refunds }]
        : option === 1 ? [{ wait: 3800, kind: 'tool', tool: 'WebSearch', text: a.webQuery }, { wait: 600, kind: 'output', text: a.webFound }]
          : write(deliverable);
    }
    return [...think(a.lastThought), ...doing];
  }

  /**
   * How long the Elephant's turn `turn` lasts in the demo `name` (ms): its longest activity (turns
   * 3 and 4 depend on the answer), and a little more.
   */
  function turnMs(name, turn) {
    const length = (answer) => leadActivity(TEXT.en.activity, turn, name, answer).reduce((sum, line) => sum + line.wait, 0);
    return Math.max(...['', 'option 0', 'option 1', 'option 2'].map(length)) + 1500;
  }

  /** « Open a reply received » in the demo: the same document, filled in by a colleague. */
  function opinionReply(lang, text, fill, read) {
    const { reply } = textsOf(lang).opinion;
    const changes = read(text).fields.map((field, index) => ({ index, was: field.value, value: reply[index] ?? '' }));
    return { file: '.egm-office/runs/demo/opinions/02-reply-01.md', text: fill(text, changes).text, name: reply[3] };
  }

  window.EGMDemo = { demo, activity, helpReply, helpModels, opinion, opinionReply, names: ['brainstorm', 'review'] };
}());
