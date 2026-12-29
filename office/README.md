# office : l'extension EGM Office

Extension VS Code (CommonJS, sans dépendance npm ni compilation) qui lance les workflows EGM
dans un bureau animé. Conception : [docs/designs/egm-office.md](../docs/designs/egm-office.md).
Guide utilisateur : [GUIDE.md](../GUIDE.md#egm-office-facultatif-expérimental).

| Chemin | Rôle |
| --- | --- |
| [`package.json`](package.json) | Manifeste : commandes, réglages `egmOffice.*`, outils du chat, version (identique à l'installateur). |
| [`extension-page.md`](extension-page.md) | Page de l'extension dans VS Code (anglais, puis français), embarquée comme son `README.md`. |
| [`package.nls*.json`](package.nls.json) | Textes du manifeste en anglais et en français. |
| [`extension.cjs`](extension.cjs) | Activation, commandes, choix de l'action, des modèles et de leurs efforts, pont moteur ↔ panneau, aide de Willy pendant une question (`onHelp()`), document pour l'avis d'un collègue (`onOpinion()`), offres d'installation et de mise à jour d'EGM. |
| [`engines.cjs`](engines.cjs) | Où trouver `copilot`, `claude`, `codex` ; aide à l'installation. |
| [`project.cjs`](project.cjs) | Runtime EGM du projet ou de l'utilisateur, version installée, commande d'installation. |
| [`update.cjs`](update.cjs) | Mise à jour de l'extension depuis la dernière release (SHA-256 vérifié). |
| [`restore.cjs`](restore.cjs) | Réaffiche la dernière action à partir de `.egm-office/runs/<id>/`. |
| [`next.cjs`](next.cjs) | « Et ensuite ? » : les étapes suggérées après une action terminée, d'après le tableau « What to Run Next » d'EGM. |
| [`flow.cjs`](flow.cjs) | Frise du parcours dans la barre (brainstorm, rédaction, revue, résolution), d'après les actions précédentes. |
| [`settings.cjs`](settings.cjs) | Contrôle des réglages proposés dans le bureau (accueil et roue dentée) avant leur enregistrement. |
| [`themes.cjs`](themes.cjs) | Thèmes apportés par d'autres extensions, trouvés parmi celles installées. |
| [`journal.cjs`](journal.cjs) | Historique de l'action affichée et activité des agents, en mémoire : seul propriétaire, il transmet chaque message à ses abonnés (le panneau) et les garde pour un panneau rouvert. |
| [`transcript.cjs`](transcript.cjs) | Journal d'une action en Markdown (« Exporter »), à partir de `.egm-office/runs/<id>/`. |
| [`history.cjs`](history.cjs) | Lecture de `events.jsonl`, chemins ramenés au projet de cette machine ; utilisé aussi par le moteur. |
| [`share.cjs`](share.cjs) | « Partager les actions EGM dans Git » : règles `.gitignore` de `.egm-office/`. |
| [`archive.cjs`](archive.cjs) | Archive zip d'une action, à transmettre pour analyse. |
| [`notify.cjs`](notify.cjs) | Notifications d'une question ou de la fin d'une action : système (toast Windows, macOS, Linux) et serveur Apprise API. |
| [`engine/`](engine/README.md) | Moteur TypeScript : tours du lead, vagues de goldfish, aide de Willy, avis d'un collègue, contrat avec le lead ; et les tests. |
| [`media/`](media/) | Panneau (webview) : `panel.js`, scène (`scene.js`, `sprites.js`, dessin vectoriel des trois bureaux dans `vector.js`, `vector-sprites.js` et `themes/vector/`, thèmes dans [`themes/`](media/themes/) avec leur [guide](media/themes/README.md)), `i18n.js` et ses textes par langue dans [`locales/`](media/locales/) (avec leur [guide](media/locales/README.md)), `markdown.js`, `demo.js`, `office.html`, `office.css`, icône. |
| [`dev/`](dev/) | Aperçu du panneau dans un navigateur (`dev/preview.html`) et essai des vrais moteurs (`dev/smoke.ts`), hors VSIX. |

Invariants :

- `engines.cjs`, `project.cjs`, `update.cjs`, `restore.cjs`, `journal.cjs`, `transcript.cjs`, `archive.cjs`, `history.cjs`, `share.cjs`, `notify.cjs`, `next.cjs`,
  `flow.cjs`, `settings.cjs` et `themes.cjs` n'utilisent pas l'API VS Code,
  pour être testés seuls.
- Toute chaîne affichée passe par `i18n.js`, avec les mêmes clés dans les quatre fichiers de
  `media/locales/ui/`.
- Le panneau n'insère jamais de HTML venant d'un rapport (`markdown.js` produit des données,
  rendues avec `textContent`).
- Le VSIX est construit par `egm_copilot/office.py` : `dev/`, les tests, `engine/cli.ts`, les
  faux moteurs et ces README en sont exclus.

Tests : `npm test` dans ce dossier (Node 22.18+, sans installation). Ils ne lancent que de faux
CLI.

Essai des vrais moteurs, à la main : `node dev/smoke.ts --engine all --commands --yes` (`--model`
pour choisir le modèle ; sans `--yes`, il dit seulement ce qu'il lancerait). Pour chaque moteur
trouvé, 4 tours courts dans un dossier temporaire : l'éléphant répond, reprend sa session et s'en
souvient, un goldfish ne peut rien écrire, une commande de l'éléphant est demandée puis refusée.
Il consomme des requêtes de vos comptes : à lancer avant une release quand un CLI a été mis à
jour, ou quand un moteur se comporte bizarrement.
