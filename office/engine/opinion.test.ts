// A colleague's opinion (opinion.ts): the question word for word, excerpts and sources checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { opinionPrompt, opinionDocument, notShared, askOpinion, lastOpinion, answerHeading, answerWords } from './opinion.ts';
import type { HelperContext } from './helper.ts';

const OPTIONS = ['SQLite : simple', 'PostgreSQL : un service de plus', 'Autre solution'];
const CTX: HelperContext = { workflow: 'egm-draft', args: 'brief.md', question: 'Quelle base retenir ?', options: OPTIONS, leadText: 'Je précise la persistance.', reports: [], deliverables: ['design.md'] };
const RAW = `Je lis.
[[PROJECT]]
Un jeu de piste. [source: design.md | Aperçu]
[[FACTS]]
- **Serveurs** : un seul est prévu [source: decision]. La limite pèse moins.
- **Charge** : inconnue [source: design.md | Section inventée] [source: absent.md | X].
[[OPTION 1]]
- Un volume à sauvegarder.
[[OPTION 2]]
- Un service à exploiter.
[[CHANGE]]
Migrer les données.
[[EXCERPTS]]
> Le service sera en **C#**,
> dans l’unique serveur.
[source: design.md | Architecture (plan)]

> Le service sera en Java.
[source: design.md | Architecture (plan)]
[[UNKNOWN]]
- Le nombre de créateurs.`;

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'egm-opinion-'));
  writeFileSync(join(dir, 'design.md'), "# Jeu\r\n\r\n## Aperçu\r\n\r\nTexte.\r\n\r\n## Architecture (plan)\r\n\r\nLe service sera en **C#**,\r\ndans l'unique serveur.\r\n");
  return dir;
}

test('the question and the options are the Elephant\'s, word for word, whatever the agent wrote', () => {
  const made = opinionDocument(RAW, CTX, { project: project(), language: 'French' })!;
  assert.match(made.text, /^# Votre avis sur une question\n/);
  assert.match(made.text, /## La question, mot pour mot\n\n> Quelle base retenir \?\n\n1\. SQLite : simple\n2\. PostgreSQL : un service de plus\n3\. Autre solution\n/);
  assert.match(made.text, /### Option 1\n\n> SQLite : simple\n\n- Un volume/);
  assert.doesNotMatch(made.text, /### Option 3|\[\[|\[source|Je lis/);
  assert.ok(made.text.includes(`## ${answerHeading('French')}\n\n- **Votre choix** : `));
});

test('an excerpt that is not in its file is removed, a source that cannot be found is reported', () => {
  const made = opinionDocument(RAW, CTX, { project: project(), language: 'French' })!;
  assert.match(made.text, /> Le service sera en \*\*C#\*\*,\n> dans l’unique serveur\.\n\nSource : design\.md, Architecture \(plan\)/);
  assert.doesNotMatch(made.text, /Java/);
  assert.equal(made.checks.removed, 1);
  assert.deepEqual(made.checks.missing, ['design.md, Section inventée', 'absent.md, X']);
  assert.match(made.text, /un seul est prévu\. La limite/, 'a decision needs no source');
  assert.match(made.text, /Un jeu de piste\. \(design\.md, Aperçu\)/);
});

test('a source outside the project is not read', () => {
  const dir = project();
  writeFileSync(join(dir, '..', `${basename(dir)}-secret.md`), 'Un secret.');
  const raw = `[[PROJECT]]\nA\n[[FACTS]]\n- b\n[[EXCERPTS]]\n> Un secret.\n[source: ../${basename(dir)}-secret.md]\n`;
  const made = opinionDocument(raw, CTX, { project: dir, language: 'English' })!;
  assert.doesNotMatch(made.text, /secret/);
  assert.equal(made.checks.removed, 1);
});

test('an answer without the parts asked for gives no document; an open question has no options', () => {
  assert.equal(opinionDocument('Voici mon avis : SQLite.', CTX, { project: project(), language: 'French' }), undefined);
  const open: HelperContext = { ...CTX, options: undefined, question: 'Que faire ?', leadText: 'Deux constats restent.\n\nQue faire ?' };
  const made = opinionDocument('[[PROJECT]]\nA\n[[FACTS]]\n- b', open, { project: project(), language: 'German' })!;
  assert.match(made.text, /## Die Frage im Wortlaut\n\n> Deux constats restent\.\n>\n> Que faire \?\n\n## Was man/);
  assert.doesNotMatch(opinionPrompt(open, { language: 'German' }), /\[\[OPTION/);
});

test('the prompt asks for what bears on the choice, without a recommendation', () => {
  const prompt = opinionPrompt(CTX, { note: 'Pour l’architecte', language: 'French', decided: '- Question: a\n  Answer: b', local: ['design.md'], egmRoot: 'C:\\egm' });
  for (const part of [/Read-only/, /Do not recommend/, /Pour l’architecte/, /Answer: b/, /CANNOT open these[^\n]*\n- design\.md/, /\[\[OPTION 3\]\]/, /Write in French/, /C:\/egm\/skills\/egm-draft\/SKILL\.md/, /Never copy a password/]) assert.match(prompt, part);
});

test('points to settle are stated one by one, each with its own decision to fill in', () => {
  const step: HelperContext = { ...CTX, question: 'Étape 6 terminée. Comment poursuivre ?', options: ['Étape 7', 'Pause'] };
  const raw = `[[PROJECT]]\nUn jeu.\n[[SUBJECT]]\nDeux points majeurs.\n[[POINT 1]]\n**1. Le langage n'est pas justifié**\n- **Problème** : rien ne l'explique [source: design.md | Aperçu]\n\n> Le service sera en **C#**,\n[source: design.md | Architecture (plan)]\n[[POINT 2]]\nUn seul serveur\n- **Problème** : panne.\n\n> Deux serveurs.\n[source: design.md | Aperçu]\n[[OTHERS]]\n[[UNKNOWN]]\n- Le SDK .NET 11 [source: decision] .`;
  const made = opinionDocument(raw, step, { project: project(), language: 'French' })!;
  assert.match(made.text, /### 1\. Le langage n'est pas justifié\n\n- \*\*Problème\*\* : rien ne l'explique \(design\.md, Aperçu\)\n\n> Le service sera en \*\*C#\*\*,\n\nSource : design\.md, Architecture \(plan\)\n\n### 2\. Un seul serveur/);
  assert.equal(made.checks.removed, 1);
  assert.doesNotMatch(made.text, /Deux serveurs|Étape 7|Autres points/, 'neither a false quote, nor the options of the step, nor an empty part');
  assert.match(made.text, /- Le SDK \.NET 11\.\n/, 'the space before a name that starts with a dot stays');
  assert.match(opinionDocument(raw.replace('[[OTHERS]]', '[[OTHERS]]\nUn plan long.\n- Une liste.'), step, { project: project(), language: 'French' })!.text, /## Autres points encore ouverts\n\n- Un plan long\.\n- Une liste\./);
  const answer = made.text.slice(made.text.lastIndexOf(`## ${answerHeading('French')}`));
  assert.equal(answer.match(/\*\*Votre décision\*\*/g)?.length, 2);
  assert.match(answer, /### 2\. Un seul serveur/);
  assert.ok(made.text.indexOf('Étape 6 terminée') > made.text.indexOf('### 2.'), 'the points come before the step');
  assert.match(opinionPrompt(step, { note: 'Points majeurs', language: 'French' }), /Points majeurs[\s\S]*comes before the question[\s\S]*\[\[POINT 1\]\]/);
});

test('documents missing from the shared repository are told apart', () => {
  const dir = project();
  assert.deepEqual(notShared(dir, ['design.md']), [], 'outside git: nothing to say');
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('add', '.');
  git('commit', '-q', '-m', 'a');
  assert.deepEqual(notShared(dir, ['design.md']), ['design.md'], 'no shared repository');
  const remote = mkdtempSync(join(tmpdir(), 'egm-remote-'));
  execFileSync('git', ['init', '-q', '--bare', remote]);
  git('remote', 'add', 'origin', remote);
  git('push', '-q', '-u', 'origin', 'main');
  writeFileSync(join(dir, 'new.md'), 'x');
  assert.deepEqual(notShared(dir, ['design.md', 'new.md']), ['new.md']);
  appendFileSync(join(dir, 'design.md'), 'more');
  assert.deepEqual(notShared(dir, ['design.md']), ['design.md'], 'changed since');
});

test('the document is written in the run, and found again for the same question', async () => {
  const dir = project();
  const runDir = join(dir, '.egm-office', 'runs', 'egm-draft-1');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ workflow: 'egm-draft', args: 'design.md' }));
  writeFileSync(join(runDir, 'events.jsonl'), `${JSON.stringify({ type: 'gate', gate: { question: CTX.question, options: OPTIONS } })}\n`);
  const ask = (note: string) => askOpinion({
    project: dir, runDir, model: 'fake', language: 'French', note, timeoutMs: 20_000,
    bin: process.execPath, binArgs: [resolve(import.meta.dirname, 'fake-copilot.mjs')],
  });
  assert.equal(lastOpinion(runDir, dir), undefined);
  const made = await ask('Pour l’architecte');
  assert.equal(made.error, undefined);
  assert.equal(basename(made.file!), '01-quelle-base-retenir.md');
  assert.match(readFileSync(made.file!, 'utf8'), /Note : Pour l’architecte/);
  assert.equal(lastOpinion(runDir, dir)?.file, made.file);
  assert.match((await ask('FAIL')).error!, /opinion crashed/);
  assert.match((await ask('NOTHING')).error!, /parts asked for/);
  appendFileSync(join(runDir, 'events.jsonl'), `${JSON.stringify({ type: 'gate', gate: { question: 'Une autre ?', options: ['a'] } })}\n`);
  assert.equal(lastOpinion(runDir, dir), undefined, 'another question');
});

test('the viewer reads the answer part of a document, in every language', () => {
  const { readAnswers, newQuestions, editQuestion } = createRequire(import.meta.url)('../media/markdown.js');
  assert.equal(answerWords.length, 6);
  // What the viewer writes is in the same words, language by language.
  for (const [i, language] of ['English', 'French', 'Spanish', 'German', 'Italian', 'Portuguese'].entries()) {
    const { text } = editQuestion(newQuestions('T', language), { action: 'add', title: 'Q' });
    const { heading, labels } = answerWords[i];
    assert.equal(heading, answerHeading(language));
    assert.deepEqual([...text.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1]), [labels[4], labels[1], labels[3]]);
    assert.ok(text.includes(`## ${heading}`));
  }
  for (const { heading, labels } of answerWords) {
    const form = readAnswers(`## ${heading}\n\n${labels.map((label) => `- **${label}** : x`).join('\n')}\n`);
    assert.deepEqual(form?.fields.map((f: any) => f.kind), ['answer', 'why', 'check', 'name', 'answer'], heading);
  }
});
