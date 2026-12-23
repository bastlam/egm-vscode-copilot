// The zip of an action (archive.cjs), read back by another program.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { zip, archiveEntries, runDocuments } = createRequire(import.meta.url)('../archive.cjs');

test('an action is archived with its documents, and the zip opens elsewhere', () => {
  const folder = mkdtempSync(join(tmpdir(), 'egm-archive-'));
  const runDir = join(folder, '.egm-office', 'runs', 'r');
  mkdirSync(join(runDir, 'results'), { recursive: true });
  mkdirSync(join(folder, 'docs'));
  writeFileSync(join(runDir, 'events.jsonl'), '{}\n');
  writeFileSync(join(runDir, 'results', 'été.md'), 'é'.repeat(5000));
  writeFileSync(join(folder, 'docs', 'a.md'), '# A');
  const events = [
    { type: 'deliverable', path: join(folder, 'docs', 'a.md') }, { type: 'deliverable', path: 'docs/a.md' },
    { type: 'source', path: 'docs/removed.md' }, { type: 'deliverable', path: '../outside.md' }, { type: 'gate' },
  ];
  const documents = runDocuments(events, folder);
  assert.deepEqual(documents, ['docs/a.md']);
  const file = join(folder, 'out.zip');
  writeFileSync(file, zip(archiveEntries({ runDir, folder, documents, diagnostics: { extension: '1' }, activity: [{ kind: 'x' }] })));
  const code = 'import json,sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps({n:len(z.read(n).decode("utf-8")) for n in z.namelist()}))';
  const read = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', code, file], { encoding: 'utf8' }));
  assert.deepEqual(Object.keys(read).sort(), ['activity.json', 'diagnostics.json', 'documents/docs/a.md', 'run/events.jsonl', 'run/results/été.md']);
  assert.equal(read['run/results/été.md'], 5000);
  assert.ok(!archiveEntries({ runDir, folder, diagnostics: {} }).some((e: { name: string }) => /documents|activity/.test(e.name)));
});
