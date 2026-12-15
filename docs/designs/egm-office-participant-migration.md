# EGM Office : remplacer le participant `@egm-office`

Statut : **terminé** (2026-12-03, publié dans la version 0.10.0). Les outils sont dans `office/tools.cjs`
(`egmOffice_start`, `_answer`, `_status`, `_stop`, plus `egmOffice_resume` ajouté ensuite), le
skill `egm-office` est installé avec `--with-office`, le participant `@egm-office` et
`office/participant.cjs` sont retirés. L'essai réel du critère de fin dans le harness Copilot
n'est pas consigné ici. Outils et skill retirés à leur tour en 0.37.0 : EGM Office se pilote
depuis son bureau ([egm-office.md](egm-office.md), section 6).

## Contexte

VS Code signale dans sa liste de migrations : « Replace Chat Participant — Chat
participants are deprecated and are not supported by the Copilot harness ».

- Le harness Local de VS Code est déprécié et sera supprimé en **février 2027**.
- Le harness Copilot n'exécute pas les participants de chat : `@egm-office` n'y est
  pas disponible. L'API Chat Participant reste disponible pour le harness Local
  seulement.
- Le harness Copilot accepte les **outils d'extension** (Language Model Tools), à
  condition que l'extension soit installée, activée dans la fenêtre et que son
  groupe d'outils soit coché dans *Customizations > Tools*. L'outil `#egmGoldfish`
  continue donc de fonctionner.
- L'installation EGM « classique » utilise déjà les emplacements natifs
  (`.github/skills`, `.github/agents`, `~/.copilot/...`) : rien à migrer de ce côté.

Références :

- <https://code.visualstudio.com/docs/agent-customization/migrate-customizations#_replace-chat-participants>
- <https://code.visualstudio.com/docs/agents/run/tools#_add-extension-tools-for-the-copilot-harness>

La documentation recommande aux éditeurs de découper le participant : les
connaissances du domaine dans un **skill**, les actions dans des **outils** (MCP, ou
outils d'extension quand il faut les API de l'éditeur), les choix structurés par
élicitation, et une interface sur mesure par MCP App ou par les vues de l'extension.

## Ce que fait le participant aujourd'hui

`office/participant.cjs` :

- commandes `/review`, `/brainstorm`, `/draft`, `/review-loop`, `/resolve`, `/lite`,
  `/drift-report` : lancent l'action dans le bureau avec le modèle du chat ;
- `/resume`, `/stop` ;
- suit l'action dans le chat : étape, constats de chaque goldfish avec lien vers le
  rapport, texte des tours de l'éléphant ;
- affiche les validations avec des boutons et transmet la réponse (`answerCurrent`).

## Remplacement proposé

L'extension EGM Office reste nécessaire (bureau animé, API VS Code) : on garde des
**outils d'extension**, pas un serveur MCP.

1. **Outils d'extension** (`languageModelTools` dans `office/package.json`) :
   - `egmOffice_start` `{ workflow, args, language? }` : lance l'action dans le bureau
     (choix du modèle par liste, comme depuis le bureau, ou réglage par défaut) et
     rend la main à la prochaine décision ou à la fin. Retour : étape, résumé de
     chaque goldfish (gravités, lien du rapport), livrables écrits, puis la question
     et ses options, ou le statut final.
   - `egmOffice_answer` `{ answer }` : transmet la réponse à la validation en attente
     et rend la main à la décision suivante (même format de retour).
   - `egmOffice_status` : état de l'action en cours (étape, attente, goldfish).
   - `egmOffice_stop` : arrête l'action.
   - Prévoir un délai maximal par appel (l'outil rend la main avec « toujours en
     cours » et l'agent rappelle `egmOffice_status`), l'annulation via le jeton
     d'annulation de l'outil, et des messages d'erreur clairs (extension occupée,
     EGM non installé).
2. **Skill `egm-office`** installé avec EGM (`.github/skills/egm-office/SKILL.md` ou
   `~/.copilot/skills/egm-office/SKILL.md`), avec `disable-model-invocation: true` :
   il remplace les commandes du participant (`/egm-office review <document>`) et
   décrit la boucle : appeler `egmOffice_start`, poser chaque question à la personne
   avec les options telles quelles, appeler `egmOffice_answer`, résumer les constats,
   ne jamais répondre à sa place.
3. **Participant retiré** (avec ses tests `participant.test.ts`) : prévu d'abord pour
   la suppression du harness Local, avancé parce que sa déclaration suffisait à
   garder l'avertissement de migration de VS Code.
4. **Aide et documentation** : aide du bureau, README (section `@egm-office`),
   CHANGELOG, `doctor` qui vérifie la présence du skill.

## Points à vérifier

- Le harness Copilot fournit-il le modèle du chat à un outil d'extension ? Sinon,
  liste de modèles au lancement ou réglage `egmOffice.goldfishModel`.
- Comportement d'un appel d'outil long (plusieurs minutes pendant une vague de
  goldfish) : délai, annulation, affichage.
- Validation : outil d'élicitation ou question posée par l'agent ; tester les deux
  harness et l'app GitHub Copilot.
- Cohabitation avec `#egmGoldfish` (chat → goldfish) : une seule action à la fois.

## Critère de fin

Dans une session du harness Copilot, `/egm-office review <document>` mène une revue
complète (étapes 5 à 9) dans le bureau, avec les validations posées dans le chat,
sans `@egm-office`.
