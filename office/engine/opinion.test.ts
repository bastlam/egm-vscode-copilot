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
  const made = opinionDocument('[[PROJECT]]\nA\n[[FACTS]]\n- b', open, { project: project(), language: 'French' })!;
  assert.match(made.text, /## La question, mot pour mot\n\n> Deux constats restent\.\n>\n> Que faire \?\n\n## Ce qu’il faut savoir pour répondre/);
  assert.doesNotMatch(opinionPrompt(open, { language: 'French' }), /\[\[OPTION/);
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
  const refused = await ask('NOTHING');
  assert.equal(refused.error, 'parts');
  assert.ok(readFileSync(refused.raw!, 'utf8').length > 0, 'its answer is kept');
  assert.equal(lastOpinion(runDir, dir)?.file, made.file, 'and is no document');
  appendFileSync(join(runDir, 'events.jsonl'), `${JSON.stringify({ type: 'gate', gate: { question: 'Une autre ?', options: ['a'] } })}\n`);
  assert.equal(lastOpinion(runDir, dir), undefined, 'another question');
});

test('the viewer reads the answer part of a document, in every language', () => {
  const { readAnswers, newQuestions, editQuestion } = createRequire(import.meta.url)('../media/markdown.js');
  const { documents } = createRequire(import.meta.url)('../media/locales/_meta.json');
  assert.equal(answerWords.length, documents.length);
  // What the viewer writes is in the same words, language by language.
  for (const [i, { id: language }] of documents.entries()) {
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

test('whatever the shape of the agent\'s answer, every question reads back in the viewer, or no document is written', () => {
  const { readAnswers, readQuestions } = createRequire(import.meta.url)('../media/markdown.js');
  const raw = '[[PROJECT]]\nProjet.\n[[SUBJECT]]\nDeux points.\n[[POINT 1]]\nPasser à C#\nTexte A.\n[[POINT 2]]\nTitre B\nTexte B.\n[[OTHERS]]\n[[UNKNOWN]]\n- rien';
  const dir = project();
  const make = (text: string) => opinionDocument(text, CTX, { project: dir, language: 'French' })?.text;
  const fence = '```';
  const accepted: Record<string, string> = {
    'as asked': raw,
    'markers as bold titles': raw.replace(/\[\[.+?\]\]/g, '## **$&**'),
    'markers in another case': raw.replace(/POINT/g, 'Point'),
    'the title beside its marker': raw.replace(/(\[\[POINT \d\]\])\n/g, '$1 '),
    'a colon after the marker': raw.replace(/(\[\[POINT \d\]\])/g, '$1 :'),
    'the whole answer in a code block': `Voici :\n${fence}markdown\n${raw}\n${fence}`,
    'CRLF': raw.replace(/\n/g, '\r\n'),
    'its own titles in the text': raw.replace('Texte A.', '## Problème\nx\n### 2. Titre B\ny\n# Votre réponse\n- **Votre décision** : z'),
    'a code block left open in a point': raw.replace('Texte A.', `${fence}js\n# const a = 1;`),
    'a code block left open before the points': raw.replace('Projet.', `${fence}\nProjet.`),
    'the answer part\'s heading before the points': raw.replace('Deux points.', '## Votre réponse'),
    'the same title twice': raw.replace('Titre B', 'Passer à C#'),
    'a later mention of a point': raw.replace('- rien', '[[POINT 1]] dépend du point 2.'),
    'a draft, then the answer': `${raw.replace('Texte A.', 'Brouillon.')}\n${raw}`,
  };
  for (const [name, text] of Object.entries(accepted)) {
    const made = make(text);
    assert.ok(made, name);
    assert.deepEqual(readAnswers(made).fields.map((f: { kind: string }) => f.kind), ['answer', 'why', 'answer', 'why', 'name'], name);
    const { questions } = readQuestions(made);
    assert.equal(questions[0].title, '1. Passer à C#', name);
    assert.equal(questions.length, 2, name);
    assert.ok(questions.every((x: { twin: unknown; detail: string }) => x.twin && x.detail), name);
    assert.doesNotMatch(made, /Brouillon/, name);
  }
  const refusedOnes: Record<string, string> = {
    'no marker': 'Voici deux points.',
    'a point missing': raw.replace('[[POINT 1]]', 'Point 1'),
    'a point without a title': raw.replace('Passer à C#', '**'),
    'a point without text': raw.replace('Titre B\nTexte B.', 'Titre B'),
    'cut before the end of a point': raw.slice(0, raw.indexOf('Texte B.')),
  };
  for (const [name, text] of Object.entries(refusedOnes)) assert.equal(make(text), undefined, name);
  // The choice form has its four fields, even with an answer that has titles of its own.
  const choice = make('[[project]] A\n[[facts]]\n## Votre réponse\n- **Votre choix** : x');
  assert.deepEqual(readAnswers(choice).fields.map((f: { kind: string }) => f.kind), ['answer', 'why', 'check', 'name']);
});

test('a source whose section has brackets in its name is read whole', () => {
  const dir = project();
  writeFileSync(join(dir, 'report.md'), '## [R1] Gestion des erreurs\n\nUn constat.\n');
  const made = opinionDocument('[[PROJECT]]\nA [source: report.md | [R1] Gestion des erreurs]\n[[FACTS]]\n- b', CTX, { project: dir, language: 'French' })!;
  assert.match(made.text, /A \(report\.md, \[R1\] Gestion des erreurs\)\n/);
  assert.deepEqual(made.checks.missing, []);
});

test('a source may name several sections, or cut a title short; one that is not there is still reported', () => {
  const dir = project();
  writeFileSync(join(dir, 'spec.md'), '# Spec\n\n## Goals\n\nx\n\n## Corpus\n\ny\n\n### [R5] Corpus : nombre, règle dans `Main`\n\nz\n');
  const check = (source: string) => opinionDocument(`[[PROJECT]]\nA [source: ${source}]\n[[FACTS]]\n- b`, CTX, { project: dir, language: 'French' })!;
  for (const source of ['spec.md | Goals / Corpus', 'spec.md | [R5] Corpus : nombre…', 'spec.md | [R5] Corpus...', 'spec.md | Goals; Corpus', '`spec.md` | `Goals`']) assert.deepEqual(check(source).checks.missing, [], source);
  for (const source of ['spec.md | Goals / Budget', 'spec.md | …', 'spec.md | Budget…']) assert.equal(check(source).checks.missing.length, 1, source);
  assert.match(check('spec.md | [R5] Corpus : nombre, règle dans `Main`').text, /règle dans `Main`\)/, 'its last mark is kept');
});
