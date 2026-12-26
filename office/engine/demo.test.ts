// The panel's demo (media/demo.js): a scripted action, consistent with what it shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

type Step = [number, Record<string, any>] | { waitAnswer: true } | { ask: string };
type Demo = { reset: Record<string, string>; steps: Step[]; files: Record<string, string> };
type Help = { models: { id: string; label: string }[]; selected: string; cost: string };
const require = createRequire(import.meta.url);
/** Its texts, as the page brings them (extension.cjs, html). */
const texts = Object.fromEntries(require('../media/locales/_meta.json').demo.map((id: string) => [id, require(`../media/locales/demo/${id}.json`)]));
const window: { EGMLocales: { demo: typeof texts }; EGMDemo?: {
  demo(name: string, lang: string): Demo;
  helpReply(name: string, lang: string, o?: { question?: number; first?: boolean; resumed?: boolean }): string;
  helpModels(lang: string): Help;
  activity(event: Record<string, unknown>, lang: string, name?: string, answer?: string): { wait?: number; kind: string; tool?: string }[];
  opinion(lang: string, question: string, options?: string[]): { heading: string; text: string };
  names: string[];
} } = { EGMLocales: { demo: texts } };
vm.runInNewContext(readFileSync(resolve(import.meta.dirname, '..', 'media', 'demo.js'), 'utf8'), { window });
const { demo, helpReply, helpModels, activity, opinion, names } = window.EGMDemo!;

for (const name of names) {
  for (const lang of ['fr', 'en', 'de']) {
    test(`demo ${name} (${lang}): a whole action, its reports readable, the totals right`, () => {
      const d: Demo = JSON.parse(JSON.stringify(demo(name, lang))); // out of the vm's realm
      assert.equal(d.reset.type, 'reset');
      const events = d.steps.filter((s): s is [number, Record<string, any>] => Array.isArray(s)).map((s) => s[1]);
      assert.equal(events[0].type, 'run.start');
      assert.equal(events.at(-1)!.type, 'run.end');
      const asks = d.steps.filter((s) => !Array.isArray(s) && 'ask' in s);
      if (name === 'brainstorm') {
        assert.ok('ask' in d.steps[0] && d.steps[0].ask.length > 20, 'a brainstorm starts with its idea filled in');
        assert.equal(asks.length, 1);
      } else assert.equal(asks.length, 0);
      assert.equal(events.filter((e) => e.type === 'gate').length, 2, 'two questions, to show the help resumed');
      const turns = events.filter((e) => e.type === 'lead.turn.start' || e.type === 'goldfish.start').map((e) => e.type);
      assert.equal(turns[0], 'lead.turn.start', 'the elephant thinks before it calls the goldfish');
      d.steps.forEach((s, i) => {
        if (Array.isArray(s) && s[1].type === 'gate') assert.ok(!Array.isArray(d.steps[i + 1]), 'the demo waits for the answer right after each question');
      });
      const started = events.filter((e) => e.type === 'goldfish.start').map((e) => e.id);
      const ended = events.filter((e) => e.type === 'goldfish.end');
      assert.deepEqual(ended.map((e) => e.id).sort(), [...started].sort());
      const totals = [0, 0, 0];
      for (const e of ended) {
        const report = d.files[e.report];
        assert.ok(report, e.report);
        const { blocker, major, nit } = e.summary;
        totals[0] += blocker; totals[1] += major; totals[2] += nit;
        assert.equal((report.match(/^\d+\. \*\*/gm) ?? []).length, blocker + major + nit, `${e.key}: one line per finding`);
        assert.ok(report.includes(e.summary.excerpt));
      }
      const question = events.find((e) => e.type === 'gate')!.gate.question;
      for (const n of totals) assert.match(question, new RegExp(`\\b${n}\\b`));
      for (const e of events.filter((e) => e.type === 'deliverable')) assert.ok(d.files[e.path], e.path);
      // A review names the document it reads (shown first among the Elephant's files), readable too.
      const targets = events.filter((e) => e.type === 'source' && e.role === 'target');
      assert.equal(targets.length, name === 'review' ? 1 : 0);
      for (const e of targets) assert.ok(d.files[e.path], e.path);
    });
  }
}

for (const name of names) {
  for (const lang of ['fr', 'en', 'de']) {
    test(`demo ${name} (${lang}): the dunce's canned help, one reply per question`, () => {
      const d: Demo = JSON.parse(JSON.stringify(demo(name, lang)));
      const gates = d.steps.filter((s) => Array.isArray(s) && s[1].type === 'gate').length;
      const replies = new Set<string>();
      for (let question = 0; question < gates; question++) {
        const first = helpReply(name, lang, { question, first: true });
        assert.ok(first.length > 40);
        replies.add(first);
        assert.notEqual(helpReply(name, lang, { question, first: false }), first, 'a follow-up gets the generic answer');
        assert.notEqual(helpReply(name, lang, { question, resumed: true }), first, 'a resumed conversation says so');
      }
      assert.equal(replies.size, gates, 'each question has its own reply');
      const models = JSON.parse(JSON.stringify(helpModels(lang)));
      assert.equal(models.models.length, 1);
      assert.equal(models.selected, models.models[0].id);
      assert.ok(models.cost);
    });
  }
}

test('the demo shows each posture of the Elephant: its first turns, then one per answer to its questions', () => {
  const tools = (name: string, turn: number, answer = '') =>
    JSON.parse(JSON.stringify(activity({ type: 'lead.turn.start', turn }, 'fr', name, answer))).filter((l: { kind: string }) => l.kind === 'tool').map((l: { tool: string }) => l.tool);
  for (const name of names) {
    assert.deepEqual(tools(name, 1), ['Read', 'Grep', 'Write'], `${name}: reads, then writes the dispatch`);
    assert.deepEqual(tools(name, 2), ['Read', 'Write'], `${name}: reads the reports, writes the synthesis`);
    assert.deepEqual([0, 1, 2].map((i) => tools(name, 3, `option ${i}: x`)), [['Read'], ['Edit'], []], `${name}: go on, rework, pause`);
  }
  assert.deepEqual([0, 1].map((i) => tools('review', 4, `option ${i}: x`)), [['Bash'], ['Edit']], 'review: a command, or writing');
  assert.deepEqual([0, 1, 2].map((i) => tools('brainstorm', 4, `option ${i}: x`)), [['Grep'], ['WebSearch'], ['Edit']], 'brainstorm: the code, the web, the brief');
  assert.deepEqual(tools('review', 4, 'a free answer'), ['Edit'], 'a free answer: still something to see');
});

test('the demo\'s opinion quotes the question and its options as they are; other languages get English', () => {
  const odd = 'Which {options}, $& or {lens}?';
  const { text, heading } = opinion('fr', odd, ['{question}', "$' two"]);
  assert.ok(text.includes(odd) && text.includes("1. {question}\n2. $' two"));
  assert.ok(text.includes(`## ${heading}\n`));
  assert.equal(opinion('es', 'Q', []).text, opinion('en', 'Q', []).text);
  assert.notEqual(opinion('fr-CA', 'Q', []).text, opinion('en', 'Q', []).text);
});
