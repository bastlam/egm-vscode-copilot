# EGM Office : l'extension VS Code et son moteur

**Statut :** à jour du code (extension 0.58.1), 27 décembre 2026.
**Portée :** le dossier [`office/`](../../office/). Origine et décisions : [étude](egm-office-etude.md)
(choix de l'option B) et [remplacement du participant](egm-office-participant-migration.md).
L'installateur qui construit et installe l'extension est décrit dans
[egm-copilot-adaptateur.md](egm-copilot-adaptateur.md).

## 1. Objectif et invariants

Une seconde façon d'utiliser EGM, à côté du mode classique : un panneau VS Code où l'on voit
l'éléphant (le lead) et chaque goldfish (relecteur) travailler, et où l'on répond aux
validations EGM par des boutons.

- **Workflows EGM officiels** : le lead lit les `SKILL.md` canoniques du runtime installé ;
  EGM Office n'ajoute qu'une surcouche qui remplace la délégation et la mécanique des
  validations ([`officeGuide()`](../../office/engine/protocol.ts)).
- **Un processus CLI neuf par goldfish** : contexte neuf garanti, lecture seule, réponse
  capturée sur la sortie standard. Le lead n'a aucun outil de sous-agent.
- **Mêmes livrables que le mode classique**, aux mêmes endroits du projet ; les fichiers de
  travail vont dans `.egm-office/`, que le moteur crée avec un `.gitignore` qui l'exclut de
  git (`ignoreWorkFolder()`), sauf choix contraire (« Partage dans Git », plus bas).
- **Pas de modèle embarqué, pas de dépendance npm, pas de compilation** : le moteur est en
  TypeScript chargé directement par le Node de VS Code ; l'extension est en CommonJS ; le
  VSIX est construit en Python.
- **Rien ne s'exécute sans clic** : installation ou mise à jour d'EGM proposées par
  notification, mise à jour de l'extension vérifiée par SHA-256, et chaque commande de
  l'éléphant attend « Autoriser » (ou « Toujours autoriser » pour l'action, voir 3.5).

## 2. Architecture

```
 Panneau (webview, office/media/)  ◄── postMessage ──►  Extension (office/extension.cjs)
   scène · validations · journal · rapports              commandes, sélecteurs, outils du chat
                                                                     │ import()
                                                                     ▼
                                                   Moteur (office/engine/engine.ts, OfficeRun)
                                                     ├─ lead : un tour CLI à la fois, même session
                                                     │    commandes → cadre « Autoriser » du panneau
                                                     ├─ lit .egm-office/runs/<id>/dispatch/*.json
                                                     ├─ lance les goldfish en parallèle
                                                     │    réponse → .egm-office/runs/<id>/results/
                                                     └─ relance le lead avec les résultats
```

| Fichier | Rôle |
| --- | --- |
| [`extension.cjs`](../../office/extension.cjs) | Activation, commandes, choix de l'action, du moteur, des modèles et de leurs efforts, de la langue et de la cible ; pont moteur ↔ panneau ; installation et mise à jour d'EGM dans le projet. |
| [`engines.cjs`](../../office/engines.cjs) | Où trouver chaque CLI (`copilot`, `claude`, `codex`) et comment l'installer. Le lanceur `copilot` de VS Code (`bin/copilot-shim`, dans le PATH) ne sert qu'en dernier recours : il passe par `copilot.cmd` et refuse un argument sur plusieurs lignes, la consigne d'un goldfish (`-p`) ; le binaire natif d'une installation npm (`@github/copilot-<plateforme>-<arch>`) passe avant. |
| [`project.cjs`](../../office/project.cjs) | Runtime EGM du projet ou de l'utilisateur, version du manifeste, commande d'installation depuis la dernière release. |
| [`update.cjs`](../../office/update.cjs) | Dernière release GitHub, VSIX plus récent, contrôle par `SHA256SUMS`. |
| [`flow.cjs`](../../office/flow.cjs) | Frise du parcours EGM dans la barre du panneau (brainstorm, rédaction, revue, résolution), remontée à travers les actions précédentes du projet. |
| [`journal.cjs`](../../office/journal.cjs) | Historique de l'action affichée et activité des agents, en mémoire : seul propriétaire, il transmet chaque message à ses abonnés (le panneau) et les garde pour un panneau rouvert. |
| [`restore.cjs`](../../office/restore.cjs) | Reconstruit le panneau d'une action passée à partir de `run.json` et `events.jsonl`. |
| [`engine/engine.ts`](../../office/engine/engine.ts) | `OfficeRun` : boucle des tours du lead, vagues de goldfish, événements, `run.json`. |
| [`engine/protocol.ts`](../../office/engine/protocol.ts) | Contrat avec le lead : guide, invites, marqueurs de fin de tour, validations, dispatch, étapes, résumé des rapports. |
| [`engine/copilot.ts`](../../office/engine/copilot.ts) | Lancement des CLI, arguments et droits par moteur et par rôle. |
| [`engine/acp.ts`](../../office/engine/acp.ts) | Éléphant Copilot CLI par `copilot --acp`, dont les commandes attendent l'accord de la personne (3.5). |
| [`engine/approval-mcp.mjs`](../../office/engine/approval-mcp.mjs) | Serveur MCP des demandes de permission de l'éléphant Claude Code (3.5). |
| [`engine/helper.ts`](../../office/engine/helper.ts) | Aide de Willy (le bonnet d'âne) pendant une question : contexte, droits, une session par conversation (`askHelper()`). |
| [`engine/cli.ts`](../../office/engine/cli.ts) | Ligne de commande de développement (sans interface), hors VSIX. |
| [`media/`](../../office/media/) | Panneau : `panel.js`, `scene.js`, `sprites.js`, `vector.js` et `vector-*.js` (dessin vectoriel), `themes/` (un fichier par thème), `i18n.js` (textes dans `locales/`), `markdown.js`, `recognise.js` (mots cherchés dans les textes des agents), `demo.js`, `office.css`. |

## 3. Le moteur

### 3.1 Tours du lead

[`OfficeRun.start()`](../../office/engine/engine.ts) :

1. Premier tour : [`firstLeadPrompt()`](../../office/engine/protocol.ts) avec le guide
   (`officeGuide`), le workflow, ses arguments et l'auteur (`git config user.name`).
2. Chaque tour est un appel non interactif de la CLI sur la même session
   (`--session-id` puis `--resume` ; Codex choisit l'identifiant et le renvoie). Sous Copilot
   CLI avec `egmOffice.elephantCommands = ask`, c'est un processus `copilot --acp` par tour
   (`session/new` puis `session/load`, voir 3.5), Copilot choisissant l'identifiant ; sous
   Codex CLI, un processus `codex app-server` par tour (`thread/start` puis `thread/resume`).
   La sortie
   est gardée dans `lead-turn-NN.md`.
3. [`parseTurnEnd()`](../../office/engine/protocol.ts) lit la fin du tour : bloc
   ` ```egm-gate ` (question à options), question ouverte, `EGM-OFFICE: WAIT` (vague de
   goldfish écrite) ou `EGM-OFFICE: DONE`. Le texte écrit avant le bloc ` ```egm-gate `
   (pourquoi l'éléphant demande) suit la question dans `gate.context`, et le panneau l'affiche
   au-dessus d'elle. `officeGuide()` demande la question et ses options dans la langue de travail
   (les textes entre guillemets d'EGM, en anglais, sont des modèles à traduire) et dans l'ordre du
   workflow : c'est une consigne au modèle, pas un contrôle. Pour EGM Lite seulement (relecture de la spec
   et du diff), `officeGuide()` demande, à partir de la 2e relecture d'une même tâche et sans
   P0 non réglé, une option de sortie après celles du workflow (jamais l'option 0) :
   corriger les P0/P1, contester les P2/P3 (CONTEST noté dans `egm_lite_checklist.md`), puis
   continuer comme après un LGTM. Les relectures de Lite n'acceptent que zéro constat, alors
   que `egm-review-loop` a sa convergence et son plafond. Les skills ne changent pas.
4. Les fichiers écrits dans le projet pendant le tour deviennent des livrables
   ([`writtenFiles()`](../../office/engine/engine.ts)) ; l'étape EGM courante est déduite du
   texte ([`detectStage()`](../../office/engine/protocol.ts), `STAGES`).
5. Validation ou question : la réponse de la personne revient au tour suivant
   ([`answerPrompt()`](../../office/engine/protocol.ts)).
6. Session perdue (`LOST_SESSION`) : nouvelle session avec l'historique de l'action
   ([`recoveryPrompt()`](../../office/engine/protocol.ts), `runHistory`). Toute autre erreur
   termine l'action en échec.

Limites (dans [`launch()`](../../office/extension.cjs)) : 60 tours, 20 min par tour du lead,
`egmOffice.goldfishTimeoutMinutes` par goldfish (25 min par défaut, de 5 à 240, `goldfishTimeoutMs()`) ; statuts `done`, `failed`, `max-turns`, `stopped`.

Arrêt (bouton, délai dépassé, fin de tour qui traîne) : [`killTree()`](../../office/engine/kill.ts)
arrête le CLI et tout ce qu'il a lancé (serveur MCP d'approbation, commandes de l'éléphant).
Sous Linux et macOS, chaque CLI mène son groupe de processus (`detached`) : SIGTERM au groupe,
SIGKILL 2 s plus tard ; sous Windows, `taskkill /T /F` sur son arbre. Avec `cli.ts`, Ctrl+C
arrête l'action (les groupes sont hors de portée du terminal), un second quitte aussitôt.

### 3.2 Vagues de goldfish

- Le lead écrit un fichier par relecteur dans `dispatch/<vague>-<clé>.json`
  (`{"key", "title", "task"}`, tâche autonome avec chemins absolus), puis termine son tour
  sur `EGM-OFFICE: WAIT`.
- [`runGoldfishWave()`](../../office/engine/engine.ts) lance au plus `egmOffice.maxParallel`
  (défaut 8) relecteurs à la fois, chacun avec [`goldfishPrompt()`](../../office/engine/protocol.ts),
  relance une fois un relecteur en échec, et écrit chaque réponse dans `results/`.
- Le tour suivant reçoit le statut et le chemin de chaque rapport
  ([`resultsPrompt()`](../../office/engine/protocol.ts)) ; le lead synthétise lui-même
  (jamais de sous-agent synthétiseur). Un relecteur « non lancé » n'a pas relu.
- En `Mode: BRAINSTORM`, cinq personas couvrent un autre angle que leur nom (tableau des lentilles
  d'`egm-brainstorm` : `codebase_details` l'observabilité, `implementation_readiness` la migration,
  `structural` la dette technique, `comprehension` l'ergonomie, `design_critic` l'architecture et
  les coûts). `readDispatches()` repère ce mode dans la tâche (`brainstorm`), `goldfish.start` le
  transmet (`mode`) et le panneau nomme ces goldfish par leur angle (`lens.bs.*`). Le guide du
  lead lui demande de juger chaque rapport selon l'angle du mode, jamais selon le nom.

### 3.3 Moteurs et droits

[`copilot.ts`](../../office/engine/copilot.ts), choix par `egmOffice.engine` :

| Moteur | Lead | Goldfish |
| --- | --- | --- |
| Copilot CLI (défaut) | `egmOffice.elephantCommands = ask` (défaut) : `--acp`, `--allow-tool=write --allow-tool=read --deny-tool=memory --no-ask-user --add-dir <paquet EGM>`, outils de sous-agents exclus ; `never` : `-p`, `--allow-all-tools --no-ask-user --deny-tool=shell`, outils de sous-agents exclus | en plus `--deny-tool=write --deny-tool=memory` ; `COPILOT_HOME` temporaire, session supprimée après |
| Claude Code | `egmOffice.elephantCommands = ask` (défaut) : `--permission-mode acceptEdits --strict-mcp-config --mcp-config approval-mcp.json --permission-prompt-tool mcp__egm_office__approve`, sans Task, Agent, Skill, AskUserQuestion ; `never` : `--permission-mode bypassPermissions --strict-mcp-config`, sans Bash ni PowerShell non plus | `bypassPermissions`, sans Bash, PowerShell, Edit, Write, Task, Agent, `--no-session-persistence` |
| Codex CLI | `egmOffice.elephantCommands = ask` (défaut) et app-server 0.175 ou plus : `codex app-server`, fil en `approvalPolicy: untrusted`, `approvalsReviewer: user`, bac à sable `workspace-write` ; `never` ou sans app-server : `codex exec`, bac à sable `workspace-write` ; dans les deux cas sous-agents, plugins, hooks, apps, navigateur désactivés | `codex exec`, bac à sable `read-only`, `--ephemeral` |

Comment chaque commande de l'éléphant Claude Code ou Copilot CLI attend l'accord de la
personne : voir 3.5.

Sous Codex, le shell ne peut pas être retiré : une note dédiée (`codexNote`) limite son usage
à la lecture (sauf commandes approuvées, voir 3.5), indique comment lire en UTF-8 sous Windows et précise qu'EGM Office remplit le
contrôle préalable de `docs/codex.md`.

L'aide de Willy ([`helperFlagsFor()`](../../office/engine/helper.ts)) a les droits
d'un goldfish mais garde sa session le temps de la conversation : Copilot dans le même
`COPILOT_HOME` temporaire, Claude sans `--no-session-persistence`, Codex sans `--ephemeral`
puis `exec resume`. À la fin de l'action, [`forgetHelper()`](../../office/engine/helper.ts)
supprime les sessions Copilot et Claude de Willy (pour Claude : `projects/*/<id>.jsonl` et
`session-env/<id>` sous `CLAUDE_CONFIG_DIR` ou `~/.claude`), qui n'encombrent donc pas la
liste `claude --resume` du projet ; une reprise ultérieure repart d'une session neuve qui
reçoit les échanges écrits dans `help/NN.md`.

### 3.4 Fichiers de travail

`.egm-office/runs/<id>/` : `run.json` (`RunRecord` : session, moteur, modèles, efforts, langue,
statut, tours, `commands` : commandes de l'éléphant demandées ou non), `events.jsonl` (journal des événements `OfficeEvent`), `lead-turn-NN.md`,
`dispatch/`, `results/`, `help/NN.md` (une conversation avec Willy par fichier,
avec sa session), `opinions/` (documents pour l'avis de quelqu'un, `NN-<question>.md`, et leur
contrôle, `NN.json`). Les accords de la personne n'y sont pas (voir 3.5). [`listRuns()`](../../office/engine/engine.ts) les liste pour la reprise.

L'activité en direct (pensées, outils, résultats, messages) n'y est jamais écrite :
[`runCopilot()`](../../office/engine/copilot.ts) la lit pendant l'appel (`onActivity`), dans
la sortie JSON de Claude Code et de Codex, et dans le fichier de session que Copilot CLI tient
de toute façon (`session-state/<id>/events.jsonl`, suivi à partir de sa taille au départ) ; les
conversions sont dans [`activity.ts`](../../office/engine/activity.ts). `OfficeRun` l'émet
sur un canal à part (`run.on('activity')`, type `LiveActivity`), hors de `events.jsonl`.

### 3.5 Commandes de l'éléphant

Avec `egmOffice.elephantCommands = ask` (défaut), l'éléphant garde son terminal, mais chaque
commande attend l'accord de la personne ; avec `never`, il n'a pas de terminal
(`COMMANDS_NONE` : il demande à la personne de lancer les commandes et de coller le résultat ;
sous Codex, son terminal ne sert qu'à lire, voir 3.3).

Commun aux trois moteurs ([`engine.ts`](../../office/engine/engine.ts)) :

- **Guide** : « Commands » (`COMMANDS_ASKED`) remplace « Commands you cannot run » : fichiers
  lus et écrits avec les outils de fichiers, commandes gardées pour ce qu'ils ne savent pas
  faire (tests, build, lecture d'un .xlsx…), avec une description ; une commande refusée
  n'est pas relancée telle quelle.
- **Événements** : chaque demande devient `approval` (`id`, `tool`, `input` avec `command` et
  `description` pour une commande) ; la réponse de la personne, `approval.done` (`allow`,
  `always`, `auto`, `stopped`). Le panneau les affiche (voir 5) ; `answerApproval()` règle la
  demande, avec les mots de la personne pour un refus.
- **« Toujours autoriser pour cette action »** vaut pour les demandes suivantes de
  l'action, reprise comprise : autorisées dès leur arrivée (`approval` puis `approval.done` avec
  `auto`), elles restent dans le journal. Le choix est en mémoire pendant l'action ; `allow-all` ne
  sert qu'à la reprise.
- **Dossier des accords** (`approvalsFolder()`) : un par action, hors du projet, où l'éléphant écrit
  sans demander et pourrait répondre à la place de la personne. L'extension donne
  `globalStorageUri/approvals` (`approvalsRoot`) ; la CLI de développement, `~/.egm-office/approvals`.
  Il contient `allow-all` et, sous Claude Code, `approval-mcp.json`, demandes et réponses. Un
  `approvals/` laissé dans le projet par une version précédente est ignoré. `forgetApprovals()`
  vide le dossier des accords au début d'une nouvelle action et à « Annuler la reprise ».
- **Délais** : le temps d'attente de la personne ne compte pas dans le délai du tour
  (`paused`). À la fin du tour ou à l'arrêt, une demande sans réponse est refusée
  (`closeApprovals()`, `approval.done` avec `stopped`) : rien ne s'exécute sans réponse.
- **Réglage changé entre deux reprises** : `run.json` garde `commands` ; si une action reprise
  n'a plus le même régime (réglage changé, app-server de Codex disparu), la première invite de
  la reprise commence par `commandsChangedNote()`, qui donne les nouvelles règles.

Claude Code ([`approval-mcp.mjs`](../../office/engine/approval-mcp.mjs)) : `--permission-mode
acceptEdits` laisse passer lectures et écritures de fichiers, et `--permission-prompt-tool`
confie toute autre demande de permission à ce serveur MCP, lancé par le Node de VS Code
(`ELECTRON_RUN_AS_NODE`). Il écrit `<id>.request.json` dans le dossier des accords et attend
`<id>.answer.json` ; le moteur relève les demandes (`watchApprovals()`) et écrit les réponses.
`MCP_TOOL_TIMEOUT` laisse un jour à la personne.

Copilot CLI ([`acp.ts`](../../office/engine/acp.ts)) : en mode `-p`, Copilot CLI refuse tout
ce qu'aucune règle n'autorise, sans rien demander. L'éléphant tourne donc avec
`copilot --acp` (Agent Client Protocol, JSON-RPC sur stdin/stdout), un processus par tour
comme `-p` : `initialize`, puis `session/new` au premier tour (Copilot choisit l'id de
session, que le moteur garde comme pour Codex) ou `session/load` ensuite (l'historique rejoué
n'entre pas dans la réponse du tour), puis `session/prompt`. Les sessions sont celles de
`-p` : `copilot -p --resume` reprend une session ouverte en ACP et inversement, et
`Session … not found` compte comme session perdue (`LOST_SESSION`).

- **Permissions** : Copilot envoie `session/request_permission` pour ce que ses options
  n'autorisent pas. Lecture ou écriture de fichiers dans le projet ou le paquet EGM :
  accordées sans demander (`freePermission`, `--add-dir` n'évitant pas ces demandes en ACP) ;
  tout le reste (commande, URL, outil MCP, fichier ailleurs) devient un événement `approval`,
  réglé en mémoire, sans fichier intermédiaire. Seules « allow once » et « reject once » sont
  proposées : rien n'est autorisé durablement côté Copilot.
- **Refus** : il termine le tour de Copilot (`session.idle` avec `aborted`), comme « No » dans
  un terminal ; le client relance la session avec la raison (`refusalPrompt`), ce qui coûte
  une requête de plus.
- **Réponse, activité, consommation** : réponse du tour = les `agent_message_chunk`, sans les
  avis de Copilot (« Info: … », que `-p -s` n'écrit pas) ; activité lue dans `events.jsonl` de
  la session, comme avec `-p` ; jetons de la réponse de `session/prompt`, requêtes premium et
  crédits par différence des `session.usage_checkpoint` (cumulés sur la session).
- **Fin du tour** : `session/close`, puis le moteur attend la sortie du processus avant le
  tour suivant (la session est enregistrée avant d'être rechargée).

Testé avec Copilot CLI 1.0.123 sous Windows : invites minimales (autorisation, refus,
`session/load`, reprise en `-p`), une action egm-lite par la CLI de développement
(`--commands ask --approvals …`), puis une relecture dans VS Code (commande refusée puis
remplacée, « Toujours autoriser », goldfish). Les goldfish et l'aide de Willy restent en
`copilot -p`, sans terminal.

Codex CLI ([`codex-server.ts`](../../office/engine/codex-server.ts)) : `codex exec` ne peut
rien demander (`approval_policy="never"`). L'éléphant tourne donc avec `codex app-server`
(expérimental chez Codex, JSON-RPC sur stdin/stdout, protocole v2), un processus par tour :
`initialize`, puis `thread/start` au premier tour (Codex choisit l'id du fil, gardé comme avec
`codex exec`) ou `thread/resume` ensuite, puis `turn/start`. Les fils sont ceux de
`codex exec` : une action commencée en `codex exec` se reprend par `thread/resume`, et
`codex exec resume` reprend un fil de l'app-server ; `no rollout found for thread id` compte
comme fil perdu (`LOST_SESSION`). Les fonctions désactivées le sont par les options de
`codex app-server` (`--disable …`, `-c windows.sandbox="unelevated"` sous Windows) ; la
politique d'approbation, le relecteur et le bac à sable vont avec le fil
(`codexThreadSettings()`).

- **Version** : avant le premier tour, `codexServerProbe()` lance `codex app-server`, envoie
  `initialize` et lit la version dans `userAgent` (aucun appel de modèle). Sans app-server, ou
  avant 0.175.0 (`CODEX_SERVER_MIN`), l'action reste en `codex exec`, avec la note de lecture
  seule ; `run.json` garde `commands: never`.
- **Permissions** : `approvalPolicy: untrusted` (seules les commandes que Codex sait inoffensives
  passent sans demander) et `approvalsReviewer: user` (jamais le relecteur automatique de
  Codex). `item/commandExecution/requestApproval` : accordée sans demander si chaque
  `commandActions` est une lecture, une liste ou une recherche (`freeCommand`), ou sous Windows, où
  Codex classe `unknown` toute commande passée par `cmd.exe` ou PowerShell (`freeWindowsRead`), et dans les deux cas
  si la commande elle-même est une simple lecture (`plainRead`) : un seul programme connu, des mots
  sans caractère spécial pour un shell, des options connues pour `rg`, des chemins du projet ou du
  paquet EGM. `commandActions` ne suffit pas : Codex classe `find . -delete` en liste et raccourcit
  les chemins pour l'affichage. Les commandes que Codex juge sûres lui-même (`cat`, `ls`, `grep`…, où
  que soit le fichier) ne passent pas par cette demande : EGM Office ne les filtre pas. Une demande
  répétée ou portant un `approvalId` (relance sans bac à sable), le réseau, des permissions ou une autre
  sorte (`kind`) n'est jamais une simple lecture. Un chemin hors du projet et du paquet EGM n'est jamais
  consulté sur le disque avant la réponse : `\\serveur\partage` contacterait ce serveur. Les options
  qui suivent les liens, attendent sans fin ou lisent une liste sont demandées,
  comme les mots entre guillemets que `cmd` ou un second shell redécouperait. Sinon
  événement `approval`, commande montrée sans l'enveloppe du terminal
  (`shownCommand`), raison de Codex en description. Seuls les shells du système sont retirés, à leur
  emplacement habituel (`SYSTEM_SHELLS`) : un autre, ou `cmd /c "rg x"` quand le projet a un
  `rg x.bat`, reste affiché et demandé. `item/fileChange/requestApproval` : accordée
  dans le projet, liens suivis et destination d'un déplacement comprise (`freeEdit`), demandée ailleurs,
  dans `.git`, `.vscode`, `.idea`, `.codex`, `.claude`, `.husky`, `.mcp.json`, ou si une entrée est illisible (`tool: edit`) ; `item/permissions/requestApproval` :
  demandée (`tool: permissions`). Les autres demandes (question à la personne, élicitation
  MCP) reçoivent une erreur.
- **Bac à sable** : il ne rattrape pas un accord donné à tort. Sous `untrusted`, une commande
  accordée qu'il bloque est relancée sans lui, sans nouvelle demande avant Codex 0.179 ; depuis, elle est
  redemandée (`unsandboxed` dans l'événement `approval`). Une modification de fichier accordée est relancée
  ainsi dans toutes les versions lues (0.175 à 0.180, `core/src/tools/orchestrator.rs`).
- **Refus** : `decline` quand Codex le propose (il continue son tour sans la commande), les mots
  de la personne étant ajoutés au tour par `turn/steer` ; sinon `cancel`, qui arrête le tour,
  et le client relance le fil avec la raison (`refusalPrompt`), comme pour Copilot. Avec
  `untrusted`, Codex 0.175 n'offre que `accept` et `cancel` (constaté sous Windows) : c'est
  alors la relance qui sert.
- **Réponse, activité, consommation** : réponse du tour = le dernier `agentMessage` terminé ;
  activité lue dans `item/started` et `item/completed` (`codexServerActivity`) ; jetons par
  différence des totaux de `thread/tokenUsage/updated` (le premier, envoyé avant
  `turn/started`, donne les totaux du fil avant le tour).
- **Fin du tour** : stdin fermé, l'app-server s'arrête (le fil est enregistré au fil de l'eau).

Testé avec Codex CLI 0.175 sous Windows et `openai/gpt-oss-20b` local : fil de `codex exec`
repris par l'app-server puis de nouveau par `codex exec resume`, commandes demandées et
acceptées, une refusée puis remplacée (CLI de développement), puis le cadre « Autoriser » dans VS Code. Les goldfish et l'aide de Willy restent en `codex exec`, en lecture seule.
Sous Windows, Codex 0.175 lance ses commandes avec l'alias `WindowsApps\pwsh.exe` du
Microsoft Store même hors du `PATH`, et il ne démarre pas dans le bac à sable : quand l'alias
existe (`storePowerShell()`), la note Codex demande `cmd.exe` comme terminal.

## 4. L'extension

- **Activation** au démarrage de VS Code ; bouton « EGM Office » dans la barre d'état.
- **Commandes** (`package.json`) : ouvrir le bureau, lancer une action, reprendre, arrêter,
  démo, installer EGM dans le projet (`init`), changer le thème, changer le moteur
  (`chooseEngine`), rechercher une mise à jour. L'installation d'EGM depuis l'extension
  demande la portée puis le moteur ([`pickEngine()`](../../office/extension.cjs), qui dit
  pour chaque CLI si elle est trouvée), enregistré dans les réglages du projet ou de
  l'utilisateur ([`saveEngine()`](../../office/extension.cjs)).
- **Actions** (`ACTIONS`) : `egm-brainstorm`, `egm-draft` (arguments facultatifs),
  `egm-review`, `egm-review-loop`, `egm-resolve`, `egm-lite`, `egm-drift-report`. La cible
  d'une revue ou d'un drift-report se choisit dans la liste des fichiers Markdown du projet
  (hors fichiers installés par EGM) ; un brainstorm se tape dans le bureau, sur plusieurs
  lignes ([`askInPanel()`](../../office/extension.cjs)).
- **Modèles** : un pour l'éléphant, un pour les goldfish (« comme l'éléphant » possible) ;
  Copilot propose les modèles de l'API de VS Code, Claude et Codex une liste dédiée et une
  saisie libre.
- **Modèle réellement utilisé** : l'événement `model` (`who`, `requested`, `model`) dit la
  version derrière un alias ou `auto`, dès que le CLI la nomme et de nouveau si elle change
  ([`eventModel()`](../../office/engine/copilot.ts)) : `system/init` et messages de Claude
  Code ; `session.start`/`resume` et `assistant.message` du fichier de session de Copilot CLI
  (suivi en direct, relu en fin de tour, sinon le fichier d'usage) ; réponse de `thread/start`
  du serveur Codex, sinon le `turn_context` du fichier de session
  `~/.codex/sessions/…-<thread>.jsonl` (`codex exec` ne la donne pas dans ses événements). Le
  panneau l'écrit au journal et dans l'en-tête (`opus → claude-opus-5-5`) ; l'extension la
  retient par moteur et alias (`egmOffice.seenModel.<moteur>.<alias>`) et l'affiche dans le
  choix suivant ; pour Claude, les noms complets vus y sont aussi proposés tels quels
  (`seenClaudeIds()`), et la saisie libre donne le format `claude-<famille>-<version>`.
- **Efforts de réflexion** : après chaque modèle, [`pickEffort()`](../../office/extension.cjs)
  propose `auto` (rien n'est transmis), les niveaux du moteur (`EFFORTS` dans
  [`copilot.ts`](../../office/engine/copilot.ts) : low à max, Codex minimal à xhigh) et, pour
  les goldfish, « comme l'éléphant » ; dernier choix en tête, par moteur et par rôle. Pas de
  question pour le modèle `auto` de Copilot, qui refuse tout effort : `effortAllowed()` ;
  `effortOf()` n'en transmet alors aucun, même gardé par une action plus ancienne.
  `effortArgs()` les traduit : `--effort` (Claude Code), `--reasoning-effort` (Copilot CLI, en
  `-p` comme en `--acp`), `-c model_reasoning_effort` (`codex exec`), `effort` de `turn/start`
  (app-server). `RunOptions.effort` et `goldfishEffort`, gardés dans `run.json` ; la reprise
  ([`resumeRun()`](../../office/extension.cjs)) les repropose (`pickEffort(…, current)`, ceux de
  l'action en tête), les modèles non (la session de l'éléphant leur appartient). Willy prend
  celui des goldfish quand il garde leur modèle.
- **Langues** : `egmOffice.uiLanguage` pour l'interface (en, fr ;
  [`i18n.js`](../../office/media/i18n.js), partagé avec le panneau) et `egmOffice.language`
  pour les échanges et les livrables (demandée à chaque action par défaut).
- **EGM dans le projet** : sans runtime, l'extension propose de l'installer (ouverture du
  dossier si besoin, puis terminal d'installation, [`installTerminal()`](../../office/project.cjs)).
  Le VSIX de la release embarque l'installateur (`installer/egm_copilot/`) et la part d'EGM que
  l'installation copie (`installer/egm-upstream/`, `RUNTIME_DIRS` et `RUNTIME_FILES`, avec le
  marqueur `.egm-revision`), ajoutés par `build_vsix(upstream=...)`
  ([`office.py`](../../egm_copilot/office.py)). Le terminal cherche un Python 3.10+ et lance cet
  installateur (`python -I`, rien n'est téléchargé) ; sans Python compatible, ou avec un VSIX
  construit sans EGM (`bundledInstaller()` vide), il lance le script de la dernière release. Si la
  version du `manifest.json` est plus ancienne que celle de l'extension, une notification
  propose « Mettre à jour », « Plus tard » ou « Ne plus demander pour cette version »
  ([`offerEgmUpdate()`](../../office/extension.cjs)).
- **Mise à jour de l'extension** : au plus une fois par jour (`egmOffice.checkUpdates`) ou
  par commande, une notification propose la nouvelle version (notes, « ignorer cette
  version ») ; sur accord, le VSIX de la dernière release est téléchargé, vérifié par
  `SHA256SUMS` ([`update.cjs`](../../office/update.cjs)) puis installé, et VS Code propose
  de recharger la fenêtre. Aux autres démarrages, une vérification sans notification met à
  jour la version trouvée, gardée (`egmOffice.latestRelease`) : le
  pied de page du panneau affiche la version installée et, si elle est plus ancienne, un lien
  « Mettre à jour en … » (message `update`, [`updateFromPanel()`](../../office/extension.cjs)),
  refusé pendant une action puisque l'installation recharge la fenêtre.
- **Reprise** : une action arrêtée ou interrompue reprend sur la même session du lead avec
  un message facultatif ([`resumeRun()`](../../office/extension.cjs)) ; à la réouverture de
  VS Code, le panneau réaffiche la dernière action ([`restore.cjs`](../../office/restore.cjs)).
  Une action terminée et non mise en pause ([`isFinished()`](../../office/restore.cjs) : ni la
  dernière réponse, ni la première phrase du dernier message de l'éléphant ne parle de pause) fait
  d'abord choisir entre la consulter, réaffichée sans rien lancer comme à la réouverture
  (`showRun()`), et la compléter (reprise ordinaire). La compléter copie d'abord le dossier de
  l'action dans `.before-resume/` (`saveBeforeResume()`) : « Annuler la reprise », proposé dans la
  liste « Reprendre » et sur la notification de fin (arrêt compris), arrête l'éléphant s'il travaille
  et remet ce dossier en place (`undoResume()`, puis `showRun()`), sauf `opinions/`, laissé tel quel :
  la personne y écrit. Les documents du projet et la
  session du lead ne reviennent pas en arrière. Une reprise terminée d'elle-même (`done`) retire la
  copie une fois sa notification de fin fermée sans annuler (`dropBeforeResume()`, seulement la copie
  relevée à la fin, pas une plus récente) ; après un arrêt ou un échec, elle reste.
- **Comment commencer** : au chargement du panneau (`ready`), sans action en cours ni action
  passée à réafficher (`lastRun()` vide), sans démo ni texte demandé en attente, l'extension
  envoie `welcome` : le panneau affiche la carte `#welcome` (`showWelcome()`), le parcours
  habituel d'EGM et deux boutons qui envoient `next.start` (`egm-brainstorm`, `egm-review`),
  plus la démo du brainstorm. La carte prend la hauteur qu'il lui faut (les blocs du dessous
  sont vides au repos) ; un `reset` ou le texte d'une action demandé la masquent. Tant qu'elle est
  là (`body.welcoming`), la carte `#settings` remplace ces blocs : langue de l'interface, langue de
  travail, thème, taille du texte, notifications du système. L'extension envoie valeurs et choix (`settings`,
  `settingsMessage()`), au chargement et à chaque changement ; le panneau renvoie `setting`
  (`{ key, value }`), que [`settings.cjs`](../../office/settings.cjs) contrôle (ces cinq clés et
  leurs valeurs seulement) avant que `saveSetting()` l'enregistre, dans l'espace de travail s'il
  fixe déjà le réglage, sinon pour l'utilisateur. Hors de l'accueil, la roue dentée de la barre
  (`#settings-open`) ouvre la même carte par-dessus le bureau (`.floating`, `placeSettings()`).
- **Frise du parcours** : pour `egm-brainstorm`, `egm-draft`, `egm-review`, `egm-review-loop`
  et `egm-resolve`, l'extension envoie un message `flow` ([`flowMessage()`](../../office/extension.cjs))
  au lancement, à chaque livrable, à la fin et quand le panneau réaffiche une action. Il est
  calculé par [`flow.cjs`](../../office/flow.cjs) : les documents de l'action (brief, design,
  rapport, ou les arguments du resolve), puis, en remontant `runsWithDocuments()`, l'action qui a
  écrit chacun et ce dont elle est partie (la source d'une rédaction). Chaque étape est `done`
  (écrite par une action EGM Office), `skipped` (faite ailleurs), `current`, `next` ou `todo`.
  L'action courante n'est `done` qu'une fois terminée sans étape `resume` dans `nextSteps()` ;
  l'étape suivante est alors `next` si « Et ensuite ? » la prépare (la frise ne fait que la
  nommer : la carte a déjà le bouton).
  Le panneau l'affiche dans `#flow` (`renderFlow()`), à la place de l'ancienne pastille d'étape :
  pour une revue, l'étape annoncée par l'éléphant (5 à 9, événement `stage`) donne les points et
  le nom (avant l'envoi du premier relecteur, seule la question posée compte : l'éléphant explique
  alors les étapes qu'il fera ou non) ; sinon le document dont part l'étape en cours. La démo envoie sa propre frise.
- **Et ensuite ?** : à la fin d'une action terminée (statut `done`), et quand le panneau
  réaffiche une action terminée (`restoredTranscript()`, à la réouverture de VS Code ou par
  « consulter »), l'extension envoie au panneau un message `next`
  ([`nextMessage()`](../../office/extension.cjs)) : les étapes que calcule
  [`next.cjs`](../../office/next.cjs) d'après le tableau « What to Run Next » d'EGM
  (`getting_started.md`), à partir du workflow, de ses arguments et des livrables de l'action,
  sans requête. Chaque étape lit un document (`read`), prépare une action (`action`, avec
  `target`, `report`, `document` ou `source`), reprend l'action affichée pour la compléter,
  sans passer par la liste (`resume`), ou donne un conseil
  (`note`, dont l'approbation humaine après un resolve : un rapport résolu n'est pas une
  approbation), ou copie un prompt (`prompt`, après un resolve : le panneau envoie `copy` avec
  le texte `next.implementPrompt`, que l'extension met dans le presse-papiers, pour l'agent de
  codage qui implémentera le document ; « Voir le prompt » l'affiche dans la carte, en `pre.next-prompt`). Le statut d'un rapport est lu dans sa ligne `Status:`
  (`Statut`, `Estado` ; `reportStatus()`). Une revue dont le rapport final est déjà résolu donne la
  même suite qu'un resolve. `planState()` remonte les actions, de la plus récente à la dernière
  revue du document où un goldfish a lu : si l'une a écrit le document après son dernier
  `goldfish.end`, la carte ajoute une note et une action egm-review `reread: true`, dont les
  arguments (`rereadArgs()`) demandent la dernière étape seule et la vérification que tout
  appartient à une étape du plan ; si cette revue était déjà une relecture, l'action porte `again: true` et n'est pas le bouton principal. Le panneau l'affiche
  dans la carte `#next` (`showNext()`), sauf après une pause ; l'infobulle d'un bouton d'action
  nomme l'action qu'il prépare (« Rédaction — egm-draft »). Un clic sélectionne un bouton
  (`selectNext()`), un clic sur le bouton sélectionné agit (`pressNext()`). Il envoie
  `next.start` : `start(context, preset)` saute le choix de l'action et des documents encore
  présents (`existing()`), mais demande moteur, modèles et langue comme toute action ; après
  un rapport d'écarts, EGM Lite reçoit un texte prérempli dans le panneau. Après EGM Lite, une
  `egm_lite_checklist.md` avec des tâches `- [ ]` encore ouvertes (cherchée à la racine même
  si l'action ne l'a pas écrite) donne lire la checklist, une note et une action EGM Lite
  `exec: true`, préremplie avec « exec » ; sinon la carte lit le document modifié, jamais les
  fichiers de travail `egm_lite_*`.
  Arrêtée sur une question sans document modifié depuis
  ([`pendingQuestion()`](../../office/engine/engine.ts)), elle repose cette question telle
  quelle et la réponse devient le premier tour, sans tour de reprise. Des commentaires
  `<!-- -->` ajoutés aux documents de l'éléphant ne comptent pas : chaque question garde
  (`docs` de l'événement) l'empreinte de ces documents sans leurs commentaires
  ([`documentPrint()`](../../office/engine/engine.ts)), comparée à la reprise. Arrêtée
  pendant le tour qui traitait une réponse ([`interruptedAnswer()`](../../office/engine/engine.ts) :
  dernière `answer` suivie d'un `lead.turn.start` sans `lead.turn.end`), le message de reprise
  ([`resumePrompt()`](../../office/engine/protocol.ts)) redonne cette réponse au lead.

## 5. Le panneau

- **Bandeau** : titre, action en cours, étape, « Lancer une action », reprise, arrêt, aide.
- **Suivi en direct** : l'extension garde l'activité en mémoire (5 000 lignes au plus, vidée à
  chaque action) et l'envoie par lots (`{type: 'activity', items}`), renvoyée à la réouverture
  du panneau. Le panneau la range par tour de l'éléphant et par essai de goldfish ; la ligne
  du tour dans le journal (`logTurn()`) et « voir » dans la liste des goldfish la déplient
  sur place (`activityBlock()`), en suivant les dernières lignes. La démo en joue une inventée (`EGMDemo.activity()`).
- **Commandes de l'éléphant** (voir 3.5) : le cadre `#approval` (« L'éléphant veut lancer
  une commande ») montre la première demande en attente, sa description et la commande telle
  qu'elle s'exécutera, et le nombre d'autres en file. « Autoriser », « Toujours autoriser pour
  cette action » (qui règle aussi la file) et « Refuser », avec un mot facultatif pour
  l'éléphant, envoient le message `approval` (`allow`, `always`, `message`). Le journal note
  chaque demande et sa suite (autorisée, refusée, lancée sans demander, abandonnée à la fin du
  tour).
- **Consommation** : chaque appel d'une CLI (tour du lead, essai d'un goldfish) émet un
  événement `usage` (`usageEvent()` dans [`engine.ts`](../../office/engine/engine.ts)) lu par
  [`runCopilot()`](../../office/engine/copilot.ts) : `--usage-output-file` de Copilot CLI
  (`copilotUsage()`), sortie `stream-json` de Claude Code avec son `rate_limit_event`
  (`claudeOutput()`), `turn.completed` de Codex (`codexOutput()`) ; pour l'éléphant Copilot en
  ACP, [`runCopilotAcp()`](../../office/engine/acp.ts) (voir 3.5). Le panneau totalise ces
  événements (relus à la reprise) dans la ligne `#usage`, fixée en bas du panneau dans la marge basse que `fitLog()` laisse libre.
- **Scène** ([`scene.js`](../../office/media/scene.js), [`sprites.js`](../../office/media/sprites.js)) :
  pixel art dessiné en code (aucun visuel repris). L'éléphant au bureau du haut, un poste par
  lentille dans l'ordre `ORDER` (huit couleurs `LENS_COLORS`), des enveloppes de rapport sur
  les bureaux, Willy, un personnage au bonnet d'âne qui se promène. Cliquer un goldfish ou son poste
  ouvre ses constats. Une action terminée finit par une fête (`celebrate()`) : les goldfish qui ont
  travaillé (`seen`, les `PARTY_MAX` derniers ; `PARTY_GUESTS` si aucun) et Willy, au centre, se rangent devant le bureau de l'éléphant, sautent sous
  des confettis pendant `PARTY_MS`, puis les goldfish sortent (`endParty()`) avant la nuit. Un
  panneau rouvert sur une action finie (`restoring`) passe directement à la nuit.
- **L'éléphant au travail** : le panneau passe à la scène l'activité en direct de l'éléphant
  (`leadActivity()`, items de moins de 30 s). `doingOf()` traduit le nom d'outil (Claude Code,
  Copilot CLI, Codex CLI) en posture : lire, écrire, commande, web, réfléchir, chacune avec sa
  bulle (`DOING_BUBBLE`), la feuille tenue pour la lecture (`heldSheet()`) et une feuille de
  plus sur la pile du bureau à chaque écriture (au plus `SHEETS_MAX`). Une posture dure au moins
  `DOING_MIN` ; sans activité pendant `DOING_STALE`, la bulle « réfléchit » revient. Un début ou
  une fin de tour, une question, une réponse ou la fin de l'action effacent la posture. La démo
  rejoue des tours dont l'activité dépend de la réponse donnée (`EGMDemo.activity`).
  Chaque goldfish fait de même avec sa propre activité (`fishActivity()`, `updateFishDoing()`) :
  sa bulle de bureau suit `DOING_BUBBLE` avec les mêmes `DOING_MIN` et `DOING_STALE`, « réfléchit »
  sinon ; une posture reçue pendant qu'il marche vers son bureau est gardée ; la fin de son
  rapport (bulle ok ou échec) l'efface. Son survol affiche ce qu'il fait (`fishDoing()`).
- **Café de Willy** : après un temps de travail tiré au hasard dans `COFFEE.bring` (compté
  depuis le début du tour, d'une réponse, ou du dernier café bu), Willy apporte un café sur le
  bureau de l'éléphant (`maybeCoffee()`). L'éléphant le boit plus tard, au hasard dans
  `COFFEE.drink`, assis et éveillé (`drinkCoffee()`, `SIP_MS`), puis la tasse disparaît. Un seul
  café à la fois ; délais plus courts dans la démo (`DEMO_COFFEE`, drapeau `demo` posé par le
  panneau).
- **Taille** ([`fit()`](../../office/media/scene.js)) : la scène prend l'échelle entière la plus
  grande qui tient (55 % de la hauteur de la fenêtre), puis la partie haute gagne 10 % : la
  scène elle-même quand la question est dessous, ou à côté avec de la place ; sinon la
  scène garde sa taille et la question à côté devient 10 % plus haute (`--question-h`, plafond que `fitGate()` relève pour une question longue : `--gate-max`, ou `--gate-row` sans thème), sans
  perdre de largeur.
- **Aide de Willy** pendant une question (sauf action pilotée depuis le chat) :
  « Demander à Willy » replie la question et ouvre une conversation (messages `help.open`,
  `help.send`, `help.stop`, `help.close` ; réponses `help.models`, `help.reply`, et
  `help.previous` à la reprise d'une action, pour la conversation précédente relue de son
  fichier). Déplier la question replie l'aide, et inversement (une seule partie dépliée). L'extension
  ([`onHelp()`](../../office/extension.cjs)) y répond avec
  [`askHelper()`](../../office/engine/helper.ts), la démo avec des textes écrits d'avance ;
  Willy se lève (`setHelper()` de la scène) ; sans thème ou dans la question agrandie, l'icône
  le montre avec un « ? » tant que son aide est dépliée (état `helping` de `nowState()`), et
  rend la place à l'éléphant quand la question est redépliée. Ses consignes
  ([`helperPrompt()`](../../office/engine/helper.ts), jamais montrées dans la zone de saisie)
  lui demandent une aide pragmatique : recommandation d'abord, raisons courtes, puis la réponse
  à envoyer dans un bloc ```` ```answer ````, que le panneau affiche à part (`splitReply()`) et
  que « Utiliser dans ma réponse » recopie seul ; il lit `EGM_ROOT/skills/<workflow>/SKILL.md`
  pour savoir où mène une option. Étude :
  [egm-office-aide-etude.md](egm-office-aide-etude.md).
- **Avis d'un collègue** pendant une question : « Demander l'avis de quelqu'un » replie la question
  et montre `#opinion` à sa place (messages `opinion.open`, `opinion.send`, `opinion.stop`,
  `opinion.copy` ; réponses `opinion.state`, `opinion.reply`, `opinion.copied`). L'extension
  (`onOpinion()`) appelle [`askOpinion()`](../../office/engine/opinion.ts) : un seul appel, avec
  les droits d'un goldfish. L'agent répond par parties marquées (`[[PROJECT]]`, `[[FACTS]]`…) et
  `opinionDocument()` écrit le document dans la langue de travail : la question et les options
  viennent du journal de l'action, jamais de l'agent, pas plus que la partie réponse ; les titres de
  l'agent deviennent des lignes en gras et ses blocs de code sont fermés (`tidy()`) ;
  `opinionReadable()` relit le document avec le code du visualiseur, et un document incomplet n'est
  pas écrit (erreur `parts`, réponse gardée dans `opinions/rejected-answer.txt`) ; un extrait absent de son fichier est
  retiré ; une source dont le fichier ou la section est introuvable est signalée (`hasSection()` admet
  plusieurs sections, « A / B », et un titre abrégé par « … »). Une source
  attribuée à la mauvaise section existante n'est pas détectée, d'où la relecture. `notShared()`
  compare à la branche distante, telle que connue localement. Le document et son contrôle restent dans `opinions/` ;
  Deux formes, choisies par l'agent : le choix (la question porte sur le sujet) et les points
  (`[[POINT n]]`, quand la personne en désigne ou que la question demande seulement comment
  continuer après une étape) ; la question d'étape n'est alors citée qu'à la fin.
  `lastOpinion()` les retrouve pour la même question après une reprise, et le bloc « Avis demandés »
  (`#opinions-card`, message `opinions`, `opinionDocuments()` de `restore.cjs`) les liste tous.
  Le fichier `.md` reste la seule référence des réponses : `readAnswers()` et `fillAnswers()` de
  `markdown.js` lisent et écrivent ses champs par leurs libellés, dans chaque langue (les
  mêmes textes que `opinion.ts`, dans `media/locales/documents/`), et refusent d'écrire si le champ a changé depuis l'affichage. Le visualiseur
  en fait un formulaire (message `opinion.fill`, réponse `report` avec `filled`). « Ajouter un
  document » (`opinion.import`, `saveReceivedOpinion()`) copie le fichier dans `opinions/`. Il est une
  réponse (`received: true`) s'il est rempli, ou s'il vient d'un document de l'action, celui dont il
  partage le plus de lignes et dont il prend la question ; sinon c'est un questionnaire.
  `lastOpinion()` ignore les réponses. « Nouveau questionnaire » (`opinion.new`) en crée un vide, dont
  le contexte (`readContext()` : tout ce qui sépare le titre de la partie réponse) se modifie dans le
  visualiseur, mais pas celui d'un document préparé par Willy, vérifié mot pour mot : les
  informations ajoutées y ont leur propre section, juste avant la partie réponse (`readNote()`) ;
  `opinion.delete` met le `.md` à la corbeille et laisse son `.json`, pour qu'il revienne s'il est
  restauré. `editQuestion()` (message `opinion.question`) ajoute, modifie ou retire une question :
  son titre dans la partie réponse et, sous le même titre plus haut, son texte ; les numéros des
  autres ne changent pas, car le texte peut s'y référer.
- **Thèmes** (`egmOffice.theme`, commande « Changer le thème du bureau ») : `classic`,
  `modern`, `dim` : un fichier par thème dans
  [`media/themes/`](../../office/media/themes/) (décor, costumes, objet de rapport), avec leurs
  aides communes dans `kit.js` ; l'extension les charge tous (`themeFiles()`), et
  [`README.md`](../../office/media/themes/README.md) explique comment écrire un nouveau thème ; `random`
  (défaut) tire une pièce à l'ouverture ; `none` masque la scène. Les autres pièces viennent
  du [pack de thèmes](https://github.com/bastlam/egm-office-theme_pack), une extension à part (`themes.cjs` : un réglage qui nomme
  encore une pièce déplacée prend celle du pack s'il est installé, sinon Aléatoire et un
  message qui propose de l'installer) ; « Plus de thèmes… » l'installe depuis sa dernière
  release, VSIX vérifié par `SHA256SUMS` comme une mise à jour (`findThemePack()`).
- **Dessin vectoriel** (`egmOffice.renderer` : `vector` par défaut, `pixel` pour le pixel art) :
  [`vector.js`](../../office/media/vector.js) pose un second canvas, à la résolution réelle de
  l'écran, sur celui de la scène, qui devient transparent mais garde sa taille, ses clics et
  l'ancrage des notes. Il lit l'état de `scene.js` sans le changer et dessine avec
  [`vector-sprites.js`](../../office/media/vector-sprites.js), aux mêmes coordonnées logiques que
  `sprites.js` (personnages, bulles, bureau classique). Un thème d'une autre extension peut
  déclarer un fichier `vector` à côté de son fichier pixel : chargé après ceux de `themes/vector/`, il est
  rangé sous `<id d'extension>/<nom>` comme sa pièce pixel. Les fichiers de `themes/vector/`
  (`modern.js`, `dim.js`), chargés sans liste à tenir comme ceux de `themes/`, ajoutent les deux
  autres bureaux par `V.addTheme` : décor, rapport et `wear`, les costumes portés
  par les mêmes personnages. Un thème sans pièce vectorielle, ou une erreur de dessin, revient au
  pixel art. Mur et sol sont dessinés une fois par thème et par taille. Une nouvelle bulle de
  `sprites.js` doit aussi être ajoutée à `ICONS` (vérifié par `vector.test.ts`).
- **Thèmes d'autres extensions** (thèmes d'entreprise) : une extension déclare ses thèmes dans
  son `package.json` (`egmOffice.themesApi`, `egmOffice.themes[]` : `id`, `file`, `label`) ;
  [`themes.cjs`](../../office/themes.cjs) les trouve dans `vscode.extensions.all` et écarte une
  autre version de contrat (`THEMES_API`), un nom invalide ou un fichier hors de l'extension.
  Le panneau charge leurs fichiers après les siens, `window.EGMThemeSource` réglé sur
  l'identifiant de l'extension : `S.addTheme` les range sous `<extension>/<nom>`, si bien que
  deux extensions ne se remplacent jamais. Jamais imposés (pas de valeur par défaut fixée par
  une extension) : la commande les liste, la valeur `extension` de `egmOffice.theme` et
  `egmOffice.extensionTheme` les désignent, `random` peut les tirer ; extension disparue →
  `random` et un avertissement. Une extension installée ou retirée recharge le panneau ouvert
  (`vscode.extensions.onDidChange`), sauf pendant une action ou une question. Guide :
  [`COMPANY-THEMES.md`](../../office/media/themes/COMPANY-THEMES.md).
- **Validations** : boutons pour les options, réponse libre (bouton désactivé tant qu'elle
  est vide). Avec des options et du texte saisi (`fitSend()`), chaque option montre
  « + votre texte » (classe `with-text` sur `#gate`), une ligne d'aide le rappelle, et
  « Répondre » devient « Envoyer mon texte seul », en bouton secondaire ; Ctrl+Entrée fait alors
  clignoter les options (classe `nudge`) au lieu d'envoyer le texte seul. Lien « Ma réponse est en commentaires » (dernier livrable de l'éléphant, masqué
  tant qu'il n'en a écrit aucun). L'icône d'agrandissement (avec ou sans thème ; libellés « Plus de place » / « Afficher les blocs » en infobulle et pour les lecteurs d'écran) replie les blocs
  Éléphant, Goldfish et Journal en une ligne chacun (classe `roomy` sur `body`, active seulement
  pendant une question) et masque la scène, remplacée par l'icône d'état du mode sans thème
  (sans thème, la grille passe à « icône | cadre » au-dessus des blocs repliés, sauf en panneau
  étroit)
  (`.now`, dessinée par `drawNow()`), sous laquelle la liste `#now-files` reprend les documents
  de l'éléphant (mêmes lignes que le bloc, `leadItem()` de `renderLeadFiles()`, sans l'état ;
  pendant une question seulement) : la question prend toute la largeur et descend jusqu'aux blocs (`--room-h`, calculé par `fitRoom()`
  dans [`panel.js`](../../office/media/panel.js)). Le choix est gardé dans l'état du webview.
  Le cadre `#ask` (l'idée d'un brainstorm, le texte d'une autre action) a la même icône
  (`#ask-room`) et s'agrandit de la même façon (`roomyFrame()` : la question ou ce cadre) ;
  l'icône y montre l'éléphant éveillé sous une ampoule (état `idea` de `nowState()`), et dans
  la scène, tant que ce cadre est ouvert, l'éléphant se réveille sous la même ampoule
  (`pondering` de la scène, posé par `showAsk()` et `hideAsk()`). Pendant cette saisie, la classe
  `asking` sur `body` met de côté les documents, les Goldfish, le journal, la frise et l'état de
  l'action précédente (les listes vides s'affichent) : « Annuler » les rend, et une fois le texte donné
  ils restent masqués jusqu'au `reset` de la nouvelle action.
  Le dé `#reroll`, en haut à gauche de la scène, tire une autre pièce que celle affichée
  (`randomTheme()` sans la pièce en cours), pour ce panneau seulement : le réglage ne change pas.
  Dans ce mode, la barre `#gate-split` entre la question et la réponse règle la hauteur de la
  zone de réponse (glisser, flèches ; double-clic : automatique) : `--answer-h` et classe `sized`
  sur `#gate`, la question prenant le reste ; `applyAnswerH()` la borne pour que la question garde
  sa hauteur minimale, et la valeur (`answerH`) est gardée dans l'état du webview.
- **Notifications** ([`notify.cjs`](../../office/notify.cjs)) : chaque événement d'une action
  passe par `notifyEvent()` de l'extension. `messageFor()` ne retient que `gate`, `question`,
  `approval` (sauf `auto`) et `run.end`, et `send()` l'envoie sur les canaux activés
  (`egmOffice.notifications.*`), sauf VS Code au premier plan avec `onlyWhenUnfocused`.
  L'API VS Code n'a pas de notification du système : `desktop()` passe par Windows PowerShell
  (toast WinRT sous l'identifiant de PowerShell, titre et texte par l'environnement, échappés
  en XML, icône `media/icon.png`), `osascript` sous macOS, `notify-send` puis `gdbus` sous
  Linux. `apprise()` poste du JSON sur `{server}/notify/{key}` (avec `tag`) ou
  `{server}/notify/` (avec `urls`). Un canal en échec n'est signalé qu'une fois par session ;
  la commande `egmOffice.testNotifications` force l'envoi. La démo, jouée dans le panneau, envoie ses `gate`, `question` et `run.end` à
  l'extension (message `demo.notify`), qui les notifie de même.
- **Chemins de fichiers et de dossiers dans la saisie** (sujet d'une action, réponse à l'éléphant,
  question à Willy) : « Joindre des fichiers… » et « Joindre des dossiers… » (commandes
  `egmOffice.attachFiles` et `egmOffice.attachFolders`, menu contextuel des saisies par
  `data-vscode-context`, sélecteur de VS Code : deux entrées, car sous Windows et Linux un même
  sélecteur ne propose pas les deux), la commande `egmOffice.addPath` (clic droit sur des fichiers
  ou des dossiers dans l'explorateur, ou sur un onglet, message `insertPaths`) ajoutent des chemins
  absolus au curseur de la saisie active.
  Pas de dépôt sur le panneau : un glisser parti de l'explorateur de VS Code ne l'atteint jamais
  (VS Code bloque les vues web pendant ses glisser), et un fichier venu de l'explorateur du système n'a
  pas de chemin dans une page web.
- **Journal agrandi** : l'icône `#log-room`, à côté de « Exporter », met `body.log-roomy` : la
  carte du journal passe en position fixe sur tout le panneau (sous la visionneuse de rapports)
  et continue de recevoir les lignes. Échap ou la même icône la remettent en place ; une question,
  une commande à autoriser ou la saisie d'une nouvelle action la referment (`setLogRoomy(false)`).
- **Export du journal** : « Exporter » (bouton du journal, message `export`) ou la commande
  `egmOffice.exportJournal` écrit le journal de l'action affichée en Markdown, à l'endroit
  choisi ([`transcript.cjs`](../../office/transcript.cjs), `transcriptMarkdown()`), à partir de
  `run.json`, `events.jsonl` et `help/` : tours de l'éléphant sans les marqueurs ni le bloc
  `egm-gate`, questions et réponses, goldfish, livrables, consommation, liens relatifs au
  fichier écrit. L'activité en direct gardée en mémoire par l'extension (`activity`, jamais
  écrite sur disque) est ajoutée à la fin si elle est là (`activityMarkdown()`), groupée par tour
  de l'éléphant et par essai de goldfish. Pas de bouton pour la démo ni pour les goldfish du chat (pas de run).
- **Partage dans Git** : la case `#set-share` (message `settings.share`, `shareActions()`) n'est
  proposée que dans un projet sous git. [`share.cjs`](../../office/share.cjs) écrit le choix dans
  `.egm-office/.gitignore` (première ligne `# egm-office: shared`) et ôte ou remet
  `/.egm-office/` dans le bloc de l'installateur, qui lit cette même ligne. Restent exclus
  `approvals/` (une autorisation donnée sur une machine ne vaut pas ailleurs), le fichier de
  lancement et les copies d'avant reprise. Le journal garde les chemins absolus de la machine où
  chaque partie a été jouée ; [`history.cjs`](../../office/history.cjs) les ramène au projet local
  à la lecture, d'après le `runDir` de chaque `run.start`. La session absente suit le chemin
  existant d'une session perdue (`recover()`).
- **Archive d'une action** : `egmOffice.exportArchive` écrit un zip
  ([`archive.cjs`](../../office/archive.cjs), sans dépendance) : `run/` (le dossier de l'action),
  `documents/` au choix, `diagnostics.json` (versions, quelques réglages nommés un par un, jamais ceux
  d'Apprise) et `activity.json` si l'activité est encore en mémoire. La session de l'agent, gardée
  par le CLI dans le dossier de l'utilisateur, n'y est pas.
- **Journal et rapports** : texte de l'éléphant, constats par goldfish avec gravités
  ([`summarizeReport()`](../../office/engine/protocol.ts)), fichiers lus ou écrits. Les
  rapports s'affichent avec [`markdown.js`](../../office/media/markdown.js) (rendu sans
  `innerHTML`) ; dans un document de l'éléphant seulement (ses livrables, pas les rapports des
  goldfish), une sélection permet d'ajouter un commentaire `<!-- … -->` pour lui dans le
  fichier. L'extension le vérifie aussi : elle n'écrit que dans un fichier annoncé par un
  événement `deliverable` de l'action affichée ([`isLeadDocument()`](../../office/extension.cjs)).
  Au-dessus d'un document de l'éléphant, la question en attente (dans le bureau ou le chat) est
  rappelée dans un encart repliable, collé sous le titre du lecteur quand le document défile
  (`position: sticky`, hauteur du titre dans `--report-head-h`) (`renderReportQuestion()` dans
  [`panel.js`](../../office/media/panel.js)), mis à jour quand une question arrive ou reçoit sa
  réponse ; « Répondre » ferme le lecteur et va à la question.
- **Document de départ** (rédaction) : [`pickDraft()`](../../office/extension.cjs) propose le
  document dont part egm-draft (« Automatique » : `concepts_brief.md`, sinon
  `discussion_summary.md`), placé en tête des arguments ; le moteur le retrouve
  ([`sourceDocument()`](../../office/engine/engine.ts) : un `.md` existant nommé dans les
  arguments, sinon ces fichiers à la racine ou dans `scratch/`), émet un événement `source` et
  le nomme dans la première consigne de l'éléphant (`firstLeadPrompt()`), qui part de lui sans
  le redemander. Le panneau le liste dans le bloc Éléphant, sous ses livrables, marqué « départ » et
  en lecture seule.
- **Document cible** (revue, boucle de revue, rapport d'écarts, résolution) :
  [`targetDocument()`](../../office/engine/engine.ts) lit le `.md` en tête des arguments (après
  « Document: » pour une résolution) ; s'il existe, le moteur émet `source` avec
  `role: 'target'`. Le panneau le place en tête du bloc Éléphant, marqué « cible », en lecture
  seule (une cible que l'éléphant a écrite s'affiche comme son livrable) ; l'export du journal le
  nomme.
- **Aide** plein panneau sous le bandeau ; **démo** sans modèle
  ([`demo.js`](../../office/media/demo.js) rejoue les mêmes événements qu'une vraie action ;
  le brainstorm part de son idée pré-remplie dans le cadre de saisie, et chaque démo pose
  deux questions pour montrer l'aide de Willy et sa reprise) ;
  taille du texte `egmOffice.fontSize`.

## 6. Depuis le chat Copilot

Aucun outil pour le chat : EGM Office se pilote depuis son bureau et la palette de commandes.
Les outils `egmGoldfish` (vague de goldfish confiée par l'agent `egm` du chat) et `egmOffice_*`
(skill `egm-office`, l'action suivie depuis le chat) ont été retirés en 0.37.0 : le bureau
(lancement, questions, aide de Willy, commentaires, reprise) faisait tout cela mieux, et les
questions relayées par le chat n'en profitaient pas. L'agent `egm` du chat, installé avec ou
sans EGM Office, délègue à ses sous-agents natifs.

## 7. Tests

`npm test` dans `office/` (`node --test "engine/*.test.ts"`), sans dépendance : moteur avec
faux CLI ([`fake-copilot.mjs`](../../office/engine/fake-copilot.mjs) et `fake-copilot-acp.mjs`
pour `copilot --acp`, `fake-claude.mjs`, `fake-codex.mjs` et `fake-codex-server.mjs` pour
`codex app-server`), commandes de l'éléphant (autorisée, refusée, toujours autorisée,
abandonnée à l'arrêt ; `claude.test.ts`, `acp.test.ts`, `codex-server.test.ts`), protocole, outils, reprise, mise à jour, projet, moteurs, i18n (clés
identiques dans les deux langues), scène et thèmes, Markdown, démo, aide de Willy
(invites, droits, sessions, relecture des conversations).

[`extension.test.ts`](../../office/engine/extension.test.ts) exécute `extension.cjs` en entier, avec un
faux VS Code et un faux moteur (`fake-office-run.mjs`) : lancement, réponse, accord d'une commande,
arrêt, reprise, panneau fermé puis rouvert, lecture hors du projet refusée, Willy. Il ne couvre ni
`panel.js`, ni l'affichage. Pour vérifier qu'un scénario protège bien ce qu'il annonce, casser une copie
placée à côté d'`extension.cjs` et la désigner par `EGM_EXTENSION` (nom du fichier).

Les faux CLI figent les formats du jour : [`dev/smoke.ts`](../../office/dev/smoke.ts) essaie les
vrais, à la main (il consomme des requêtes). Par moteur, avec les options d'EGM Office : un tour
du lead en nouvelle session puis repris (réponse, session, activité, consommation lues), un tour
de goldfish en lecture seule (le fichier qu'on lui demande d'écrire ne doit pas exister) et, avec
`--commands`, une commande de l'éléphant qui exécute du code, demandée puis refusée.

## 8. Limites connues

- Chaque goldfish consomme des requêtes du moteur ; une revue complète en lance une dizaine.
  Chaque message à Willy en coûte une.
- Le contrôle des droits repose sur les options de chaque CLI ; sous Codex, le shell du lead
  reste disponible en lecture. Sous Claude Code et Copilot CLI, chaque commande de l'éléphant
  passe par la personne, qui doit la lire avant de l'autoriser : EGM Office ne juge pas ce
  qu'elle fait. « Toujours autoriser » lève cette garde pour le reste de l'action.
- Sous Copilot CLI, un refus coûte une requête de plus (relance du tour), et l'éléphant
  dépend du mode ACP de Copilot CLI (1.0.123 testée).
- Certaines questions restent en anglais quand EGM impose un texte mot pour mot.
