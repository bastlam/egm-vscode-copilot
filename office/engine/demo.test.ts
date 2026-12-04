// The panel's demo (media/demo.js): a scripted action, consistent with what it shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

type Step = [number, Record<string, any>] | { waitAnswer: true };
type Demo = { reset: Record<string, string>; steps: Step[]; files: Record<string, string> };
const window: { EGMDemo?: { demo(name: string, lang: string): Demo; names: string[] } } = {};
vm.runInNewContext(readFileSync(resolve(import.meta.dirname, '..', 'media', 'demo.js'), 'utf8'), { window });
const { demo, names } = window.EGMDemo!;

for (const name of names) {
  for (const lang of ['fr', 'en', 'de']) {
    test(`demo ${name} (${lang}): a whole action, its reports readable, the totals right`, () => {
      const d: Demo = JSON.parse(JSON.stringify(demo(name, lang))); // out of the vm's realm
      assert.equal(d.reset.type, 'reset');
      const events = d.steps.filter((s): s is [number, Record<string, any>] => Array.isArray(s)).map((s) => s[1]);
      assert.equal(events[0].type, 'run.start');
      assert.equal(events.at(-1)!.type, 'run.end');
      const gate = d.steps.findIndex((s) => Array.isArray(s) && s[1].type === 'gate');
      assert.ok(!Array.isArray(d.steps[gate + 1]), 'the demo waits for the answer right after its question');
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
    });
  }
}
