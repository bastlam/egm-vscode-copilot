# office/engine : le moteur d'EGM Office

TypeScript sans dépendance, chargé directement par Node (celui de VS Code dans l'extension,
22.18+ pour les tests). Conception : [docs/designs/egm-office.md](../../docs/designs/egm-office.md), §3.

| Fichier | Rôle |
| --- | --- |
| [`engine.ts`](engine.ts) | `OfficeRun` : un tour du lead à la fois sur la même session, lecture des dispatch, vagues de goldfish en parallèle (`runGoldfishWave`, 2 essais), événements `OfficeEvent`, `run.json` et `events.jsonl`, reprise et récupération d'une session perdue. |
| [`protocol.ts`](protocol.ts) | Contrat avec le lead : guide `officeGuide()` (et notes Claude et Codex), invites, marqueurs `EGM-OFFICE: WAIT` / `DONE`, blocs `egm-gate`, lecture des dispatch, étapes (`STAGES`), résumé des rapports. |
| [`copilot.ts`](copilot.ts) | Lancement d'une CLI (`copilot -p`, `claude -p`, `codex exec`) et droits du lead et des goldfish pour chaque moteur. |
| [`chat.ts`](chat.ts) | Vague de goldfish demandée par l'agent `egm` du chat (`#egmGoldfish`). |
| [`cli.ts`](cli.ts) | Ligne de commande de développement, sans interface (hors VSIX). |
| `fake-*.mjs` | Faux `copilot`, `claude`, `codex` pour les tests (hors VSIX). |
| `*.test.ts` | Tests `node --test`, y compris ceux des modules `.cjs` et du panneau. |

Invariants :

- Les goldfish sont en lecture seule, sans shell ni sous-agent, et leur réponse est leur
  sortie ; le lead n'a pas d'outil de sous-agent : toute délégation passe par les fichiers
  de `dispatch/`.
- Le moteur ne contient aucun workflow EGM : il lit ceux du runtime installé.
- Modifier `officeGuide()` ou les invites demande de relire les workflows amont surveillés
  par `egm_copilot/upstream.py` (`WATCHED`).

Essai réel (consomme des requêtes) :
`node office/engine/cli.ts --project <dossier> --workflow egm-review --args "<document>"`.
