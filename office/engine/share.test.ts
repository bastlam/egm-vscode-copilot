// An action shared in git (share.cjs) and followed on another machine (history.cjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { OfficeRun, listRuns } from './engine.ts';
import { helperContext } from './helper.ts';

const require = createRequire(import.meta.url);
const { sharedState, setShared, stillIgnored, alreadyTracked, SHARED } = require('../share.cjs');
const { mover, readEvents, projectOf } = require('../history.cjs');
const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' });

test('paths of another machine are moved to this one, the text around them left alone', () => {
  const toUnix = mover('d:\\wks\\Labo\\app', '/home/lea/app', '/');
  assert.deepEqual(toUnix({ type: 'deliverable', path: 'D:\\wks\\Labo\\app\\docs\\mon plan.md' }), { type: 'deliverable', path: '/home/lea/app/docs/mon plan.md' });
  assert.equal(toUnix('Écrit dans `d:/wks/labo/app/docs/a.md`, pas dans d:\\wks\\Labo\\app-2\\b.md.'), 'Écrit dans `/home/lea/app/docs/a.md`, pas dans d:\\wks\\Labo\\app-2\\b.md.');
  assert.deepEqual(toUnix({ docs: { 'd:\\wks\\Labo\\app\\a b.md': 'x' }, options: ['non\\oui'] }), { docs: { '/home/lea/app/a b.md': 'x' }, options: ['non\\oui'] });
  const toWindows = mover('/home/lea/app', 'C:\\src\\app', '\\');
  assert.equal(toWindows({ report: '/home/lea/app/.egm-office/runs/r/results/01.md' }).report, 'C:\\src\\app\\.egm-office\\runs\\r\\results\\01.md');
  assert.equal(toWindows('/home/lea/apps et /home/Lea/app'), '/home/lea/apps et /home/Lea/app');
  const short = mover('/app', 'D:\\wks\\p', '\\');
  assert.equal(short('src/app/main.ts, https://h.io/app/login et ~/app'), 'src/app/main.ts, https://h.io/app/login et ~/app', 'the end of another path');
  assert.equal(short('(/app/src/a.ts) "/app"'), '(D:\\wks\\p\\src\\a.ts) "D:\\wks\\p"');
  assert.equal(mover('d:\\wks\\app', 'D:\\wks\\app'), undefined, 'same folder, another case of the drive');
  assert.equal(projectOf('/home/lea/app/.egm-office/runs/r'), '/home/lea/app');
  assert.equal(projectOf('/home/lea/app'), undefined);
});

test('sharing changes the ignore rules only, keeps approvals out, and can be taken back', async () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-share-'));
  assert.equal(sharedState(project), undefined, 'not offered outside git');
  git(project, 'init', '-q');
  assert.equal(sharedState(project), false);
  const ignore = 'node_modules/\r\n\r\n# >>> EGM (egm-copilot): installed files\r\n/.egm-office/\r\n/.github/egm-copilot/\r\n# <<< EGM (egm-copilot)\r\ndist/\r\n';
  writeFileSync(join(project, '.gitignore'), ignore);
  const run = join(project, '.egm-office', 'runs', 'r');
  mkdirSync(join(run, 'approvals'), { recursive: true });
  for (const file of ['run.json', 'approval-mcp.json', 'run.json.tmp', 'approvals/allow-all']) writeFileSync(join(run, file), 'x');
  setShared(project, true);
  assert.equal(sharedState(project), true);
  assert.equal(readFileSync(join(project, '.gitignore'), 'utf8'), ignore.replace('/.egm-office/\r\n', ''));
  assert.equal(await stillIgnored(project), undefined);
  assert.equal(await alreadyTracked(project), false);
  git(project, 'add', '-A');
  assert.deepEqual(git(project, 'ls-files', '.egm-office').trim().split('\n'), ['.egm-office/.gitignore', '.egm-office/runs/r/run.json']);
  assert.equal(await alreadyTracked(project), true);
  setShared(project, false);
  assert.equal(sharedState(project), false);
  assert.equal(readFileSync(join(project, '.gitignore'), 'utf8'), ignore);
  assert.match((await stillIgnored(project))!, /gitignore/);
  // A rule of the person's own still leaves the folder out: said, not removed.
  writeFileSync(join(project, '.gitignore'), '.egm-office\n');
  setShared(project, true);
  assert.match((await stillIgnored(project))!, /^\.gitignore:1:\.egm-office$/);
  assert.equal(readFileSync(join(project, '.gitignore'), 'utf8'), '.egm-office\n');
  assert.ok(readFileSync(join(project, '.egm-office', '.gitignore'), 'utf8').startsWith(SHARED));
});

test('an action played elsewhere goes on here: its files found, a new session given its history', async () => {
  const base = mkdtempSync(join(tmpdir(), 'egm-moved-'));
  const [there, here] = [join(base, 'machine-a', 'app'), join(base, 'b', 'app')];
  mkdirSync(there, { recursive: true });
  mkdirSync(join(base, 'b'));
  const options = (project: string, extra: object) => ({
    project, runtime: join(project, 'runtime'), workflow: 'egm-review', args: `${join(project, 'a.md')} vite`, model: 'test-model',
    language: 'French', maxParallel: 8, leadTimeoutMs: 20_000, goldfishTimeoutMs: 20_000, maxTurns: 6,
    answer: async ({ gate }: any) => gate?.options[0] ?? 'ok', bin: process.execPath, binArgs: [resolve(import.meta.dirname, 'fake-copilot.mjs')], ...extra,
  }) as any;
  const first = new OfficeRun(options(there, {}));
  assert.equal(await first.start(), 'done');
  renameSync(there, here);
  const [record] = listRuns(here);
  assert.equal(record.runDir, join(here, '.egm-office', 'runs', first.runId));
  assert.equal(record.args, `${join(here, 'a.md')} vite`);
  const paths = readEvents(record.runDir).flatMap((e: any) => [e.path, e.report]).filter(Boolean);
  assert.ok(paths.length > 2 && paths.every((file: string) => file.startsWith(here + sep)), paths.join('\n'));
  for (const name of ['01-style.md', 'synthesis_report.md']) assert.ok(existsSync(paths.find((file: string) => file.endsWith(name))), name);
  assert.deepEqual(helperContext(record.runDir, here).deliverables, ['synthesis_report.md']);
  const previous = process.env.EGM_FAKE_LOST;
  process.env.EGM_FAKE_LOST = record.sessionId; // the session stayed on the first machine
  try {
    const events: any[] = [];
    const resumed = new OfficeRun(options(here, { args: record.args, resume: { runDir: record.runDir, sessionId: record.sessionId, message: 'Continue.' } }));
    resumed.on('event', (event: any) => events.push(event));
    assert.equal(await resumed.start(), 'done');
    assert.ok(events.some((e) => e.type === 'lead.session.new'));
    assert.ok(!events.some((e) => e.type === 'goldfish.start'), 'what was done is not done again');
    assert.ok(!JSON.stringify(readEvents(record.runDir)).includes('machine-a'), 'both parts read as played here');
  } finally {
    if (previous === undefined) delete process.env.EGM_FAKE_LOST; else process.env.EGM_FAKE_LOST = previous;
    rmSync(base, { recursive: true, force: true });
  }
});

test('a .gitignore in another encoding keeps its accents', () => {
  const project = mkdtempSync(join(tmpdir(), 'egm-latin-'));
  const file = join(project, '.gitignore');
  const before = Buffer.from('donn\u00e9es/\n# >>> EGM (egm-copilot): installed files\n/.egm-office/\n# <<< EGM (egm-copilot)\n', 'latin1');
  writeFileSync(file, before);
  setShared(project, true);
  assert.equal(readFileSync(file, 'latin1'), before.toString('latin1').replace('/.egm-office/\n', ''));
  setShared(project, false);
  assert.deepEqual(readFileSync(file), before);
});
