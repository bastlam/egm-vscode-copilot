# office/engine : le moteur d'EGM Office

TypeScript sans dépendance, chargé directement par Node (celui de VS Code dans l'extension,
22.18+ pour les tests). Conception : [docs/designs/egm-office.md](../../docs/designs/egm-office.md), §3.

| Fichier | Rôle |
| --- | --- |
| [`engine.ts`](engine.ts) | `OfficeRun` : un tour du lead à la fois sur la même session, lecture des dispatch, vagues de goldfish en parallèle (`runGoldfishWave`, 2 essais), événements `OfficeEvent`, `run.json` et `events.jsonl`, reprise et récupération d'une session perdue, question en attente reposée sans tour du lead (`pendingQuestion()`, commentaires `<!-- -->` ajoutés aux documents de l'éléphant ignorés via `documentPrint()`). Document de départ d'une rédaction (`sourceDocument()`, événement `source`, nommé dans la première consigne de l'éléphant). |
| [`helper.ts`](helper.ts) | Aide de Willy pendant une question : contexte (`helperContext()`), invites, droits d'un goldfish avec une session gardée (`helperFlagsFor()`), `askHelper()`, conversations `help/NN.md` relues à la reprise (`lastHelperConversation()`), sessions supprimées en fin d'action (`forgetHelper()`). |
| [`opinion.ts`](opinion.ts) | Avis d'un collègue sur une question : invite, un appel en lecture seule (`askOpinion()`), document assemblé et contrôlé (`opinionDocument()`), retrouvé à la reprise (`lastOpinion()`). |
| [`protocol.ts`](protocol.ts) | Contrat avec le lead : guide `officeGuide()` (et notes Claude et Codex), invites, marqueurs `EGM-OFFICE: WAIT` / `DONE`, blocs `egm-gate`, lecture des dispatch, étapes (`STAGES`), résumé des rapports. |
| [`copilot.ts`](copilot.ts) | Lancement d'une CLI (`copilot -p`, `claude -p`, `codex exec`), consommation de chaque appel (`Usage`, `copilotUsage()`, `claudeOutput()`, `codexOutput()`), droits du lead et des goldfish pour chaque moteur, suppression des sessions Copilot et Claude qui ne serviront plus. |
| [`acp.ts`](acp.ts) | Éléphant Copilot CLI dont les commandes attendent l'accord de la personne (`egmOffice.elephantCommands = ask`) : client ACP de `copilot --acp` (`runCopilotAcp()`), demandes de permission, relance après un refus, consommation par session. |
| [`codex-server.ts`](codex-server.ts) | Éléphant Codex CLI dont les commandes attendent l'accord de la personne : client de `codex app-server`, un processus par tour. |
| [`kill.ts`](kill.ts) | Arrêt d'une CLI avec tout ce qu'elle a lancé (serveurs MCP, commandes). |
| [`approval-mcp.mjs`](approval-mcp.mjs) | Serveur MCP des demandes de permission de l'éléphant Claude Code (`--permission-prompt-tool`), réglées par fichiers dans le dossier privé des accords (`approvalsFolder()`). |
| [`activity.ts`](activity.ts) | Ce que fait un agent pendant un appel, lu au fil de l'eau (`Activity`) : sortie JSON de Claude Code (`claudeActivity()`) et de Codex (`codexActivity()`), fichier de session de Copilot CLI suivi sans rien écrire (`copilotActivity()`, `followFile()`). Montré en direct, jamais enregistré. |
| [`cli.ts`](cli.ts) | Ligne de commande de développement, sans interface (hors VSIX). |
| `fake-*.mjs` | Faux `copilot`, `claude`, `codex` pour les tests, et faux moteur (`fake-office-run.mjs`) pour `extension.test.ts` (hors VSIX). |
| `*.test.ts` | Tests `node --test`, y compris ceux des modules `.cjs` et du panneau. |

Invariants :

- Les goldfish sont en lecture seule, sans shell ni sous-agent, et leur réponse est leur
  sortie ; le lead n'a pas d'outil de sous-agent : toute délégation passe par les fichiers
  de `dispatch/`. Willy (l'aide pendant une question) et l'agent qui prépare un avis
  ont les mêmes droits qu'un goldfish ; aucun ne
  répond jamais à l'éléphant à la place de la personne.
- Sous Claude Code et Copilot CLI (`egmOffice.elephantCommands = ask`), aucune commande de
  l'éléphant ne s'exécute sans l'accord de la personne (événements `approval` /
  `approval.done`, `OfficeRun.answerApproval()`) ; une demande sans réponse à la fin du tour
  ou à l'arrêt est refusée. Voir [egm-office.md §3.5](../../docs/designs/egm-office.md).
- Le moteur ne contient aucun workflow EGM : il lit ceux du runtime installé.
- Modifier `officeGuide()` ou les invites demande de relire les workflows amont surveillés
  par `egm_copilot/upstream.py` (`WATCHED`).

Essai réel (consomme des requêtes) :
`node office/engine/cli.ts --project <dossier> --workflow egm-review --args "<document>"`
(`--effort`, `--goldfish-effort` : effort de réflexion, low à max ; la valeur par défaut de
l'outil sans eux).
