import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseTurnEnd, normalizeMarkers, questionText, readDispatches, officeGuide, firstLeadPrompt, recoveryPrompt, MARK_WAIT, MARK_DONE, summarizeReport, detectStage } from './protocol.ts';
import { goldfishFlags, leadFlags, copilotArgs } from './copilot.ts';

test('a fenced egm-gate block at the end is a single-select gate', () => {
  const end = parseTurnEnd('Résumé.\n\n```egm-gate\n{"question": "Suite ?", "options": ["Étape 8", "Arrêter"]}\n```\n');
  assert.deepEqual(end, { kind: 'gate', gate: { question: 'Suite ?', options: ['Étape 8', 'Arrêter'], context: 'Résumé.' } });
  // Seen with gpt-oss-20b through Codex: the closing fence on the JSON's line.
  const glued = parseTurnEnd('```egm-gate\n{"question":"Quel niveau ?","options":["Complet","Une étape"]}```');
  assert.deepEqual(glued, { kind: 'gate', gate: { question: 'Quel niveau ?', options: ['Complet', 'Une étape'] } });
});

test('wait and done markers end a turn only on the last line', () => {
  assert.equal(parseTurnEnd(`Requêtes écrites.\n${MARK_WAIT}`).kind, 'wait');
  assert.equal(parseTurnEnd(`Terminé.\n\n${MARK_DONE}\n`).kind, 'done');
  assert.equal(parseTurnEnd(`${MARK_WAIT}\nQuel fichier ?`).kind, 'question');
});

test('a gate followed by the done marker is still a gate: the workflow waits for the answer', () => {
  const gate = '```egm-gate\n{"question": "Où enregistrer le document ?", "options": ["docs/designs/", "Autre répertoire"]}\n```';
  const expected = (context: string) => ({ kind: 'gate', gate: { question: 'Où enregistrer le document ?', options: ['docs/designs/', 'Autre répertoire'], context } });
  assert.deepEqual(parseTurnEnd(`Prêt à finaliser.\n\n${gate}\n${MARK_DONE}`), expected('Prêt à finaliser.'));
  assert.deepEqual(parseTurnEnd(`Prêt.\n\n${gate} \n${MARK_DONE}\n`), expected('Prêt.'));
  assert.equal(parseTurnEnd(`Document enregistré.\n${MARK_DONE}`).kind, 'done');
  assert.match(officeGuide('/runtime', '/run', 'French'), /Never write it in a turn that asks the person something/);
});

test('the lead asks the person to run the commands it cannot run, instead of skipping them', () => {
  for (const engine of ['copilot', 'claude'] as const) {
    const guide = officeGuide('/runtime', '/run', 'French', engine);
    assert.match(guide, /## Commands you cannot run/);
    assert.match(guide, /never skip it silently and never\s+report it as passed/);
    assert.match(guide, /ask the person\s+to run it/);
    assert.match(guide, /mark that step as not verified/);
  }
});

test('a gate is asked in the working language, its options in the order of the workflow', () => {
  const guide = officeGuide('/runtime', '/run', 'French');
  assert.match(guide, /"question": "<one question, in French>", "options": \["<option 0 = default, in French>"/);
  assert.match(guide, /between quotes are templates, not\s+text to copy: put them in French/);
  assert.match(guide, /Keep the options in the workflow's order: option 0 is the default/);
  assert.match(guide, /never move the one you would recommend to the top/);
});

test('an invalid gate falls back to an open question with the last paragraph', () => {
  const end = parseTurnEnd('Contexte.\n\nQuel est le chemin du document ?');
  assert.deepEqual(end, { kind: 'question', question: 'Quel est le chemin du document ?', message: 'Contexte.\n\nQuel est le chemin du document ?' });
  assert.equal(parseTurnEnd('```egm-gate\n{"question": "Q", "options": []}\n```').kind, 'question');
});

test('an open question keeps the listed questions when the last paragraph only says how to answer', () => {
  const turn = [
    'Avant de lancer la revue, il faut préciser le besoin.',
    '**Points faibles :**',
    '- Un script de quelques lignes suffit peut-être.',
    '**Questions ouvertes :**',
    '1. Dans quel contexte le GUID sera-t-il utilisé ?\n2. Quel format de sortie voulez-vous ?',
    'Répondez à ces questions dans le chat. Ensuite je proposerai une hypothèse.',
  ].join('\n\n');
  assert.deepEqual(parseTurnEnd(turn), {
    kind: 'question',
    question: '**Questions ouvertes :**\n\n1. Dans quel contexte le GUID sera-t-il utilisé ?\n2. Quel format de sortie voulez-vous ?\n\nRépondez à ces questions dans le chat. Ensuite je proposerai une hypothèse.',
    message: turn,
  });
  // No question mark at all: the last paragraph, as before.
  assert.equal(questionText('Contexte.\n\nDécrivez le besoin.'), 'Décrivez le besoin.');
});

test('a list stuck to its title line belongs to the question that follows it', () => {
  const turn = [
    '**Deux autres conflits :**\n- ASCII uniquement interdit les accents.\n- Ctrl+C ne donne pas le code 0.',
    '**Les points que vous devez trancher :**\n- la version .NET exacte ;\n- la langue des messages ;\n- les saisies acceptées : `" 5 "`, `"oui"`.',
    'Vous pouvez aussi recentrer le concept. Comment voulez-vous traiter ces objections ?',
  ].join('\n\n');
  assert.equal(questionText(turn), turn.split('\n\n').slice(1).join('\n\n'));
});

test('several questions in a row are all kept, with their lists and their title line', () => {
  const turn = [
    'J’ai intégré vos réponses dans le brief. Deux de vos réponses ont une conséquence :',
    '- **Plusieurs onglets.** Le modèle utilisateur change.\n- **Workflows.** Noté hors périmètre.',
    'Il reste quatre points à préciser :',
    '**Q1 – Acteur et policies.** L’acteur dit qui appelle. Acceptez-vous ce découpage ?',
    '**Q4 – Index.** Combien de documents ont les plus grosses collections ?\n- Quelques dizaines de milliers : lectures complètes.\n- Au-delà : il faut choisir.',
    '**Q5 – Trace.** Faut-il une ligne de log par suppression ?',
    '- Oui : utilisateur, collection, `_id`.\n- Non : aucune trace.',
    '**Q9 – Webhooks.** Est-ce le comportement voulu ?',
    'Répondez ici ou par des commentaires `<!-- -->` dans le brief.',
  ].join('\n\n');
  assert.equal(questionText(turn), turn.split('\n\n').slice(2).join('\n\n'));
});

test('a choice asked in plain text keeps the listed options and their intro line', () => {
  const turn = [
    'Je n’ai pas encore votre réponse.',
    'Les trois options restent :',
    '1. Garder le fichier `.ps1` avec les garde-fous.\n2. Passer à la commande sans fichier.\n3. Ajouter des contraintes avant de décider.',
    'Quelle option choisissez-vous ?',
  ].join('\n\n');
  assert.equal(questionText(turn), turn.split('\n\n').slice(1).join('\n\n'));
});

test('dispatch files are read once, in order, and an unreadable one has no task', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-'));
  try {
    const dispatch = join(dir, 'dispatch');
    mkdirSync(dispatch);
    writeFileSync(join(dispatch, '01-style.json'), JSON.stringify({ key: 'style', title: 'Style', task: 'Relire.' }));
    writeFileSync(join(dispatch, '01-design_critic.json'), JSON.stringify({ key: 'design_critic', task: 'Critiquer.' }));
    writeFileSync(join(dispatch, '01-broken.json'), '{not json');
    const first = readDispatches(dispatch, new Set());
    assert.deepEqual(first.map((d) => d.id), ['01-broken', '01-design_critic', '01-style']);
    assert.equal(first[0].task, '');
    assert.equal(first[1].title, 'design_critic');
    assert.deepEqual(readDispatches(dispatch, new Set(first.map((d) => d.id))), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a dispatch asking for Mode: BRAINSTORM is marked: its lens is named by its brainstorm angle', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-'));
  try {
    writeFileSync(join(dir, '01-codebase_details.json'), JSON.stringify({ key: 'codebase_details', task: 'Lis ton persona.\n\nMode: BRAINSTORM\nCible : aucun document.' }));
    writeFileSync(join(dir, '01-structural.json'), JSON.stringify({ key: 'structural', task: 'Lis ton persona.\n**Mode :** brainstorm' }));
    writeFileSync(join(dir, '01-style.json'), JSON.stringify({ key: 'style', task: 'Mode: REVIEW. Un brainstorm a eu lieu avant.' }));
    const found = readDispatches(dir, new Set());
    assert.deepEqual(found.map((d) => [d.key, !!d.brainstorm]), [['codebase_details', true], ['structural', true], ['style', false]]);
    assert.match(officeGuide('/egm', dir, 'French'), /codebase_details covers observability/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an unreadable dispatch is read again once the lead fixes it; Windows paths are repaired', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-office-'));
  try {
    const file = join(dir, '02-comprehension.json');
    writeFileSync(file, '{"key": "comprehension", "task": ');
    const [broken] = readDispatches(dir, new Set());
    assert.equal(broken.task, '');
    assert.equal(broken.key, 'comprehension', 'the lens, from the file name');
    assert.match(broken.unreadable ?? '', /JSON|end/i, 'why, for the office log');
    const handled = new Set([`${broken.id}@${broken.mtime}`]);
    assert.deepEqual(readDispatches(dir, handled), [], 'unchanged: not read again');
    // Fixed in place, but with the unescaped Windows paths a lead often writes (\r, \n, \b included).
    writeFileSync(file, String.raw`{"key": "comprehension", "task": "Lis d:\wks\Labo\runtime\agents\comprehension.md puis d:\new\b.md."}`);
    utimesSync(file, new Date(), new Date(Date.now() + 5000));
    const [fixed] = readDispatches(dir, handled);
    assert.equal(fixed.task, String.raw`Lis d:\wks\Labo\runtime\agents\comprehension.md puis d:\new\b.md.`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('goldfish cannot write, run commands or delegate; the lead cannot run commands or delegate', () => {
  const goldfish = goldfishFlags();
  for (const flag of ['--deny-tool=shell', '--deny-tool=write', '--no-ask-user']) assert.ok(goldfish.includes(flag), flag);
  for (const flags of [goldfish, leadFlags()]) {
    const excluded = flags.slice(flags.indexOf('--excluded-tools') + 1);
    assert.deepEqual(excluded, ['task', 'run_dynamic_workflow', 'write_agent']);
    assert.ok(flags.includes('--deny-tool=shell'));
  }
});

test('the lead session is started once then resumed, with the chosen model', () => {
  const base = { prompt: 'p', cwd: '.', model: 'claude-sonnet-5.5', flags: [], timeoutMs: 1 };
  assert.deepEqual(copilotArgs({ ...base, sessionId: 'abc' }).slice(0, 6), ['-p', 'p', '-s', '--model', 'claude-sonnet-5.5', '--session-id=abc']);
  assert.ok(copilotArgs({ ...base, resume: 'abc' }).includes('--resume=abc'));
});

test('the first prompt names the workflow, the author and the dispatch area', () => {
  const prompt = firstLeadPrompt(officeGuide('/egm', '/run', 'French'), 'egm-review', 'docs/a.md', 'Bastien');
  assert.match(prompt, /skills\/egm-review\/SKILL\.md/);
  assert.match(prompt, /Author .*: Bastien/);
  assert.match(prompt, /\/run\/dispatch\//);
  assert.match(prompt, /write only dispatch files there/);
  assert.match(prompt, /question and every option in French/);
  assert.doesNotMatch(prompt, /Starting document/);
});

test('a draft\'s first prompt names the starting document so the lead does not ask for it', () => {
  const prompt = firstLeadPrompt(officeGuide('/egm', '/run', 'French'), 'egm-draft', '', 'Bastien', '/project/concepts_brief.md');
  assert.match(prompt, /Starting document .*: \/project\/concepts_brief\.md/);
  assert.match(prompt, /do not ask the person for a brief/);
});

test('a report summary counts findings by severity and quotes the most severe one', () => {
  const report = [
    '# Revue Style',
    '- **Nit** : virgule en trop ligne 3.',
    '### Authentification sans autorisation - Severity: Blocker',
    '- 🟡 Major : le séparateur dépend « du cas » (ligne 16).',
    '- Mineur : titre vague.',
    'Fichiers lus : docs/designs/export-csv.md',
  ].join('\n');
  const s = summarizeReport(report);
  assert.deepEqual([s.blocker, s.major, s.nit], [1, 1, 2]);
  assert.equal(s.excerpt, 'Authentification sans autorisation');
  assert.equal(summarizeReport('- 🟡 Major : le séparateur dépend du cas.').excerpt, 'le séparateur dépend du cas.');
  assert.equal(summarizeReport('Aucun constat.').excerpt, 'Aucun constat.');
  assert.ok(summarizeReport(`- Blocker : ${'x'.repeat(200)}`).excerpt.length <= 90);
});

test('a sentence saying there is no finding of a severity counts nothing', () => {
  const report = [
    '## Constats',
    'Aucun constat **Blocker**, **Major** ou **Nit**. L’objectif est clair.',
    'Pas de bloquant.',
    'No major issue found.',
    'Bilan : 0 blocker, 0 major.',
    'Sans constat mineur.',
  ].join('\n');
  const s = summarizeReport(report);
  assert.deepEqual([s.blocker, s.major, s.nit], [0, 0, 0]);
  const kept = summarizeReport('### No validation of input - Severity: Blocker');
  assert.equal(kept.blocker, 1, 'a finding that starts with "No" is still a finding');
});

test('the review stage is read from French and English wording, last mention first', () => {
  assert.equal(detectStage('Étape 7 (revue critique) terminée.'), '7');
  assert.equal(detectStage('Stage 5 done. Proceed to next stage: Stage 6 (Comprehension Test)'), '6');
  assert.equal(detectStage('Je lance l’étape 9 sur le plan.'), '9');
  assert.equal(detectStage('Prototype 7 étapes'), undefined);
  assert.equal(detectStage('étape 10'), undefined);
});

test('turn-end markers typeset by the model are still recognised', () => {
  assert.deepEqual(parseTurnEnd('Relecteurs lancés.\nEGM‑OFFICE : WAIT'), { kind: 'wait' });
  assert.deepEqual(parseTurnEnd('Fin.\n\nEGM-OFFICE : DONE'), { kind: 'done' });
  assert.deepEqual(parseTurnEnd('Fin.\negm-office: done'), { kind: 'done' });
  // A gate followed by the wait marker is the gate.
  const gate = parseTurnEnd('Étape 5 terminée.\n\n```egm-gate\n{"question": "Suite ?", "options": ["Étape 6"]} \n```\nEGM-OFFICE : WAIT');
  assert.deepEqual(gate, { kind: 'gate', gate: { question: 'Suite ?', options: ['Étape 6'], context: 'Étape 5 terminée.' } });
  assert.equal(normalizeMarkers('a EGM–OFFICE:WAIT b'), 'a EGM-OFFICE: WAIT b');
});

test('a dispatch whose task is an object is run with that object as its task', () => {
  const dir = mkdtempSync(join(tmpdir(), 'egm-dispatch-object-'));
  try {
    writeFileSync(join(dir, '01-zoom_out.json'), String.raw`{"key": "zoom_out", "task": {"persona_path": "D:\\egm\.github\\agents\\zoom_out.md", "target_file": "D:\\p\\docs\\d.md"}}`);
    const [dispatch] = readDispatches(dir, new Set());
    assert.equal(dispatch.key, 'zoom_out');
    assert.match(dispatch.task, /"persona_path": "D:\\\\egm\\\\.github\\\\agents\\\\zoom_out.md"/);
    assert.match(dispatch.task, /"target_file"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the author line does not tell the Elephant it cannot run commands (elephantCommands may allow them)', () => {
  for (const prompt of [firstLeadPrompt('guide', 'egm-draft', '', 'Bastien'), recoveryPrompt('guide', 'egm-draft', '', '', 'history', 'next')]) {
    assert.match(prompt, /Author \(read by EGM Office from git config user\.name/);
    assert.doesNotMatch(prompt, /cannot run commands/);
  }
});

test('egm-lite reviews get a way out from the second round: fix P0/P1, contest P2/P3, never the default', () => {
  const guide = officeGuide('/runtime', '/run', 'French');
  assert.match(guide, /egm-lite only \(spec review and diff review\)/);
  assert.match(guide, /From the second review round of the same\s+task on, when no unsettled P0 is left/);
  assert.match(guide, /fix only the P0\/P1\s+findings, contest the P2\/P3/);
  assert.match(guide, /never as option 0/);
  assert.match(guide, /accepted\s+CONTEST in egm_lite_checklist\.md/);
});

test('a severity is a whole word, next to an accented letter too', () => {
  for (const text of ['- La **sérénité** du lecteur', '- Une obscénité', '- La sérénité'.normalize('NFD')]) {
    const { blocker, major, nit } = summarizeReport(text);
    assert.deepEqual([blocker, major, nit], [0, 0, 0], text);
  }
  assert.equal(summarizeReport('- **Nit** : la sérénité du lecteur').nit, 1);
  assert.equal(summarizeReport('- **Majeur** : la sérénité du lecteur').major, 1, 'one severity named, not two');
});
