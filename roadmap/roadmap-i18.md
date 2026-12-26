# Roadmap : textes traduisibles hors du code (i18n)

> Plan destiné à être confié tel quel à un agent. Statut : **tous les lots sont réalisés**.
>
> **26 décembre 2026 :** l'espagnol et l'allemand sont retirés à leur tour, après ces lots. Il reste le français et l'anglais, pour l'interface comme pour les documents. Le reste du plan décrit les quatre langues d'alors.

L'extraction doit préserver les comportements existants ; les améliorations de couverture linguistique doivent être traitées séparément. Relecture du **25 décembre 2026** : principaux décomptes recontrôlés dans le code (inchangé depuis `9690cac`), oublis corrigés et chargement simplifié.

## Objectif

Sortir les textes de l'interface du code pour que :

- les traductions restent dans des **fichiers JSON**, sans modifier le JavaScript pour ajouter une langue ; l'enregistrement d'une langue nécessite aussi les métadonnées et les déclarations statiques de VS Code ;
- ces fichiers puissent être remis à un traducteur non développeur, puis relus et validés automatiquement.

## État des lieux (inventaire vérifié)

Inventaire réalisé le **24 décembre 2026**, sur la révision **`9690cac`**. Les références ci-dessous désignent les sources de cette révision, pas des lignes du futur code. Aucun code n'a été modifié pour cet inventaire.

| Zone | Où | État actuel |
| --- | --- | --- |
| Interface EGM Office (extension + panneau) | `office/media/i18n.js:6-9,3055-3085` (3 086 lignes) | **674 clés × 4 langues** (`en`, `fr`, `es`, `de`), soit 2 696 valeurs, dans `STRINGS`. API : `LANGUAGES`, `LOCALES`, `STRINGS`, `resolveLanguage`, `translate`, `plural`, `translator`. Placeholders `{nom}`. Anglais = repli, puis la clé. |
| Manifeste de l'extension | `office/package.nls*.json:1-52` | Déjà externalisé : **50 clés × 4 langues**. `package.nls.json` est l'anglais ; pas de `package.nls.en.json`. Mécanisme natif VS Code. |
| Chargement | `office/extension.cjs:16,1170-1195,1360-1361,1702-1718` ; `office/media/office.html:288-294` ; `office/media/panel.js:14,3110-3113` | CommonJS côté Node, scripts externes côté webview. La langue arrive dans **`{ type: 'config', lang }`**, pas dans un message de type `lang`. Le panneau initialise actuellement son traducteur en anglais. |
| Réglages | `office/package.json:133-180` ; `office/media/panel.js:2316-2318` ; `office/settings.cjs:23` | Interface : `auto/en/fr/es/de`. Le panneau dérive déjà ses choix de `EGMI18n.LANGUAGES` ; mais `panel.js:2890` associe encore en dur `fr/es/de` à `French/Spanish/German` (repli `English`) pour les questionnaires de la démo. Documents : `ask/French/English/Spanish/German/Italian/Portuguese`. Prévisualisation : listes supplémentaires dans `office/dev/preview.html:19,359`. |
| Scripts Python | `egm_copilot/__main__.py`, `office.py`, `upstream.py`, `prereqs.py` | Messages d'installation principalement en anglais ; le rapport de maintenance `upstream.py` contient du français. Pas de localisation Python dans ce plan. |
| Tests | `office/engine/i18n.test.ts` | Vérifie clés identiques entre langues, placeholders identiques, clés utilisées présentes, résolution de langue, pluriels. |
| Documentation | `README.md`/`README.en.md`, `GUIDE.md`/`GUIDE.en.md` | Déjà bilingue, hors périmètre. |

**Deux notions de langue à ne pas confondre** : la *langue d'interface* (4 langues, `uiLanguage`) et la *langue de sortie* des documents produits par les agents (6 choix prédéfinis, réglage `egmOffice.language`, utilisée par `opinion.ts` et `LANGUAGES` de `extension.cjs`). L'externalisation doit couvrir les deux, avec des catalogues distincts (`office/media/locales/ui/*.json` et `office/media/locales/documents/*.json` ; la démo a le sien, `locales/demo/`), car une langue peut exister pour l'un sans l'autre. Préserver les valeurs, valeurs par défaut, ordre et choix spéciaux (`auto` pour l'interface, `ask` pour les documents). **Le choix de langue de sortie accepte aussi une saisie libre** (`extension.cjs:611-618`) : conserver cette possibilité, l'envoi de sa valeur à l'agent et le repli anglais des textes locaux de `opinion.ts`.

Hors périmètre : prompts des agents/skills EGM (amont, en anglais), `LANGUAGE_POLICY`, instructions de `helper.ts`/`protocol.ts` (inventoriées, sans traduction), documentation utilisateur et modifications des scripts Python. **Les scripts d'installation Python doivent rester en anglais** : aucune option `--lang`, détection de locale ou catalogue Python à ajouter.

> L'inventaire statique du périmètre est réalisé ci-dessous. Le lot 0 doit encore capturer une référence de non-régression indépendante et vérifier si la révision de départ de l'implémentation a changé.

## Inventaire exhaustif du périmètre i18n

Méthode : recensement de tous les fichiers, recherche des appels UI/`t`/`tr`, attributs HTML, tables de textes, regex linguistiques, messages et chaînes anglaises/françaises ; lecture des déclarations et de leurs consommateurs. Décomptes des catalogues depuis leurs objets existants, des appels Python depuis l'AST et des clés statiques depuis les sources. Les recherches de chaînes accentuées ne sont qu'un complément : elles ne suffisent pas à inventorier l'anglais ou les clés dynamiques.

| Couverture | Fichiers recensés et traitement |
| --- | --- |
| Racine `office/` | 14 `.cjs` et 5 JSON : tous classés ci-dessous |
| `office/engine/` | 11 sources de production (`acp.ts`, `activity.ts`, `approval-mcp.mjs`, `cli.ts`, `codex-server.ts`, `copilot.ts`, `engine.ts`, `helper.ts`, `kill.ts`, `opinion.ts`, `protocol.ts`) ; 32 tests et 6 fausses CLI repérés, avec examen ciblé des contrats i18n |
| `office/media/` | 9 JS, 1 HTML, 1 CSS et 8 SVG ; 1 PNG sans texte à extraire |
| `office/dev/` | `preview.html`, `replay.js`, `smoke.ts`, `make_icon.py` : prévisualisation dépendante du moteur, fixtures et outils techniques |
| Documentation Office | 7 Markdown (`README.md`, `extension-page.md`, `engine/README.md`, `dev/sample-report.md`, `media/skills/README.md`, `media/themes/README.md`, `media/themes/COMPANY-THEMES.md`) : documentation ou fixture, pas des catalogues |
| Total Office | **99 fichiers** : 53 sources/ressources textuelles hors tests, fausses CLI et Markdown, plus les exclusions ci-dessus |
| Python et distribution | Les 5 modules de `egm_copilot/`, `release/build_release.py`, `MANIFEST.in`, `pyproject.toml`, le workflow Release, les wrappers `install.sh`/`install.ps1` et les 2 gabarits `release/install-egm.*.in` ; tests Python de packaging et d'installation associés |

Classes : **A** = interface (→ `locales/ui`), **B** = document produit localement (→ `locales/documents`), **C** = analyse de sortie (données distinctes des libellés affichés), **D** = instruction/technique/fixture (hors traduction), **E** = déjà externalisé. « Exhaustif » couvre les textes statiques et contrats de ce dépôt ; les textes produits à l'exécution par les agents, les CLI, les projets et les extensions tierces sont identifiés comme données externes, pas inventoriés mot à mot.

### A. Interface

| Source | Constat | Action lot 1 |
| --- | --- | --- |
| `office/media/i18n.js` | 674 clés × 4 langues (EN/FR/ES/DE), 10 paires de pluriels ; détails ci-dessous | Extraire sans modifier les valeurs ; `html.helpBody` en tableau de lignes (contrainte 4) |
| `office/extension.cjs` | 236 occurrences lexicales de `t(`/`t.n(` et 79 appels `showInformationMessage`/`showWarningMessage`/`showErrorMessage`/`showQuickPick`/`showInputBox`/`showSaveDialog`/`showOpenDialog` | Majoritairement traduit. `2166` : préfixe `EGM Office : ` à externaliser à l'identique ; `594-601` : noms natifs et identifiants anglais vers métadonnées. Noms de produits, modèles, fichiers, filtres `Markdown`/`Zip` (`1680,1878,1938`) et commandes : conserver |
| `office/media/panel.js` | 219 occurrences lexicales de `t(`/`t.n(` ; 144 attributs `data-i18n*` dans `office.html` | Préserver les clés dynamiques et `Intl.DisplayNames`. `3026` : `EGM Office — ${action}` = nom propre + donnée. **`2890` : correspondance `fr/es/de` → langue de document en dur**, à lire dans `_meta.json`. Regex d'analyse recensées en C |
| `office/media/office.html` | `<title>EGM Office`, `<h2>Goldfish` : noms propres | Rien (ne pas traduire) |
| `office/transcript.cjs`, `office/notify.cjs` | 45 + 4 occurrences lexicales de `t(`/`t.n(` | Export Markdown dans la **langue d'interface**, notifications également ; `transcript.cjs:163` conserve `event.label` si `stage.N` manque. Unités `min`/`s`, noms d'outils et contenu brut des événements : inchangés |
| `office/package.json` | `category: "EGM Office"` en dur (nom propre) ; le reste via `%…%` | Rien |
| `office/package.nls*.json` | 50 clés × 4 langues, natif VS Code | **E** : conservé tel quel |
| `office/media/demo.js:8-189` | `TEXT.fr/en` : 88 feuilles chaîne + 2 fonctions de texte par langue | Lot 1c → `locales/demo/{en,fr}.json` : 90 entrées par langue, avec modèles `{question}`, `{options}`, `{lens}` pour remplacer les fonctions sans code dans les JSON. Repli anglais inchangé ; traductions ES/DE hors extraction |
| `office/engines.cjs:11-30` ; `office/extension.cjs:398-406` | `SETUP.copilot.signIn` contient `then /login`, `SETUP.codex.signIn` contient `or a local model…` ; ces valeurs sont interpolées dans `ext.engineSignIn` | Externaliser uniquement les explications humaines, préserver les commandes, chemins et rendu actuel ; ces fragments anglais ne sont pas déjà traduits |
| `office/themes.cjs:62-68` ; `office/extension.cjs:1218,1379` | Libellé d'un thème tiers : chaîne ou objet par langue, repli `en`, puis `theme.name` | Données externes ; préserver ce contrat, ne pas les remplacer par les seuls catalogues internes |
| `office/media/skills/README.md`, `office/media/themes/*.md`, `office/extension-page.md` | Documentation, bilingue FR/EN pour la page | Hors périmètre |
| `office/engine/engine.ts:594,681` | Libellés d'événement `Brainstorm` et `Étape N — …` | Conserver l'événement et son repli ; toute externalisation doit préserver exactement la valeur et tous les consommateurs, pas seulement le panneau |
| `office/engine/protocol.ts:516` `STAGES` | Noms d'étapes 5-9 en français | Ne pas supprimer la table ni modifier le protocole à l'occasion de l'extraction ; inventorier les consommateurs et préserver les valeurs |
| Messages d'erreur (`update.cjs`, `notify.cjs`, `extension.cjs:1662/1685`, `engine.ts`) | `throw new Error('…')` anglais, `detail` d'événement `lead.error` (sortie brute du CLI) | Techniques / journaux : ne pas traduire. Seul le message affiché à l'utilisateur via `showErrorMessage` compte (cas ci-dessus) |

Les décomptes d'appels sont des occurrences lexicales, pas un nombre de clés distinctes. Un balayage des appels statiques `t`/`t.n`, des wrappers `text`/`tr()` et des attributs `data-i18n*`, prévisualisation comprise, relève **471 clés distinctes**, toutes présentes dans l'anglais (directement ou par `_one`). Cela ne prouve pas la couverture des clés composées.

**Préfixes des 674 clés existantes** : `action` 21, `ext` 58, `notify` 10, `role` 2, `model` 26, `effort` 13, `lang` 4, `start` 2, `file` 3, `pick` 6, `resolve` 17, `draft` 5, `resume` 16, `turns_one/other` 2, `help` 6, `opinion` 9, `status` 6, `usage` 16, `models` 2, `lens` 13, `stage` 6, `sev` 6, `p` 172, `lead` 1, `html` 94, `welcome` 13, `settings` 17, `share` 8, `next` 33, `md` 22, `archive` 11, `theme` 30, `engine` 8, `demo` 8, `flow` 8. Les 8 clés `demo.*` existantes nomment le sélecteur de démo ; elles restent dans `locales/ui`, le scénario extrait va dans `locales/demo`.

**Pluriels** : `turns`, `sev.blocker`, `sev.major`, `sev.nit`, `p.opinionRemoved`, `p.helperLogged`, `p.helperFolded`, `p.gateFolded`, `p.act.lines`, `p.answersOpen` ; chaque paire `_one`/`_other` est à conserver.

**HTML et placeholders** : seule `html.helpBody` est rendue par `innerHTML` (`office.html:208`, `panel.js:1990`). Balises actuelles : `h3`, `ul`, `li`, `strong`, `kbd`, `code`, `p`, `table`, `tr`, `td`, `span`, `em` ; conserver les attributs/classes utiles, dont `id="help-lenses"` que `panel.js:2003` remplit, et refuser scripts, gestionnaires d'événements et contenu actif supplémentaire dans les traductions. `model.claudeInputPlaceholder` contient `claude-<family>-<version>` : **texte littéral**, pas du HTML. `html.helpBody` compte 18 500 à 20 800 caractères selon la langue, soit près d'un tiers du catalogue, sur 76 lignes dans chacune des quatre langues. Les placeholders de traduction restent ceux reconnus par `/\{(\w+)\}/g`.

### B. Documents générés

| Source | Constat | Action |
| --- | --- | --- |
| `office/engine/opinion.ts:18-86` `WORDS` | 6 langues ; **19 propriétés**, dont 18 chaînes et `fields[4]`, soit **22 textes par langue** | Lot 1b → `locales/documents/*.json` ; clé = nom anglais comme `egmOffice.language`. Préserver `wordsOf`, `answerHeading`, `answerWords` |
| `office/engine/helper.ts` (prompt de l'assistant « Willy ») | Prompt anglais ; une phrase cite `« vous »`/`« usted »` comme exemples de vouvoiement | D : hors périmètre ; ne pas traduire |

Propriétés de `Words` : `title`, `intro`, `notShared`, `project`, `question`, `facts`, `options`, `option`, `change`, `excerpts`, `source`, `unknown`, `answer`, `fields`, `subject`, `points`, `others`, `origin`, `decision`. `answerWords` est une liste de 6 objets `{ heading, labels }`, avec les 4 champs de réponse et `decision` : ne pas la réduire à un libellé.

Les documents et conversations **générés par les agents** ne sont pas un catalogue à extraire ; `opinionDocument` assemble leurs parties avec les 22 textes locaux. Garder les marqueurs `[[PROJECT]]`, `[[POINT N]]`, `[[OPTION N]]`, `[source: …]` et les contrôles de lisibilité (`opinion.ts:229-340`) inchangés. La démo produit aussi localement des rapports, briefs, conceptions et opinions : ses modèles Markdown font partie de ses 90 entrées (`locales/demo`), pas seulement ses boutons.

### C. Vocabulaires d'analyse de la sortie des agents (couplés aux langues de sortie)

La plupart de ces motifs **ne sont pas affichés** mais permettent de *lire* un document écrit dans la langue choisie. Ajouter une langue de sortie sans les compléter dégrade le comportement en silence (pas d'erreur). Deux traitements distincts : les **titres et libellés textuels** de `markdown.js` vont dans `locales/documents/<langue>.json` (lot 1b) ; les **mots des regex** les rejoignent au lot 1d, et un module partagé construit les expressions :

| Source | Contenu |
| --- | --- |
| `office/media/markdown.js:179-190,366-367,448-492` | 6 `ANSWER_HEADINGS`, 6 `NOTE_HEADINGS`, 30 entrées dans `ANSWER_LABELS` (12 choix/décisions + 6 pourquoi + 6 conditions + 6 noms) : **42 entrées**, avec un doublon `Nome e data`. Les labels servent aussi à **écrire** des questions/notes ; préserver leur rôle, leur ordre et `labelKey` |
| `office/next.cjs:13,22-23` | `REPORT` (EN/FR), `STATUS` (`status/statut/estado`) et `RESOLVED` (EN/FR/ES/DE, sans IT/PT). Garder les formes regex telles que `résolue?`, `resuelt[oa]` ; ce ne sont pas des libellés traduisibles littéralement |
| `office/extension.cjs:793` ; `office/media/panel.js:1330` | Deux autres copies du vocabulaire de noms de rapports (`report/rapport/review/relecture/revue/goldfish/findings/constats`), en plus de `next.cjs` : trois motifs identiques, à regrouper au lot 1d. Consommateur indirect : `flow.cjs` via `next.cjs` |
| `office/restore.cjs:77-83` ; `office/media/panel.js:45-46,931-936` | `PAUSE_ANSWER` (`pause/pausa`) et `PAUSE_SAID` (`en pause/paused/on hold/en pausa/pausad[oa]/pausiert`) dupliqués : déterminent si l'action est finie ou reprenable. Ne pas faire diverger Node et panneau : à regrouper au lot 1d |
| `office/engine/protocol.ts:471-484,509-511` ; `office/media/panel.js:1142-1144` | Détection de sévérité EN/FR + pastilles 🔴/🟡/🟢, négations `NONE`, nettoyage d'extraits. Le panneau colore également les cellules de tableau par regex ; ces motifs **diffèrent** de ceux de `protocol.ts` : ne pas les fusionner |
| `office/engine/protocol.ts:516-528` | `STAGES` : 5 libellés français ; `detectStage` reconnaît `stage/étape/etape` pour les étapes 5-9. Pas de couverture ES/DE/IT/PT par ces mots |
| `office/media/panel.js:881` ; `office/engine/engine.ts:853-869` | Détection technique d'erreurs (`503`, `429`, `high demand`, `overloaded`, `rate limit`, `Last error:`), repli `timeout` : **D**, ne pas traduire les tokens ni les sorties brutes |
| `office/engine/protocol.ts:39-40,393-424` ; `office/transcript.cjs:25-28` ; `office/next.cjs:15-26,50,90-91` | `EGM-OFFICE: WAIT/DONE`, `egm-gate`, normalisation Unicode, `option N:`, noms de fichiers canoniques, `Report:`/`Document:` et `REREAD` : **D**, contrats techniques à conserver |

⇒ Risque à vérifier : les vocabulaires recensés n'ont pas tous la même couverture. **L'extraction conserve les quatre langues retenues (EN/FR/ES/DE, voir les décisions de périmètre) et tous leurs alias actuellement reconnus**, y compris la lecture de documents anciens ou multilingues. Compléter les vocabulaires de `next.cjs`/`protocol.ts` est une évolution fonctionnelle séparée, à confirmer avec des exemples et des tests dédiés ; ne pas retirer une langue ni modifier les regex pour rendre artificiellement les catalogues cohérents.

### D. Installateur Python (`egm_copilot/`)

- `__main__.py:405-478,483-615` : **21 appels `print`**, plus **19 appels `out` et 6 appels `ask`** dans l'installation interactive. Options `argparse`, questions, confirmations, erreurs et résumés en anglais. Le précédent comptage des seuls `print` omettait l'interactif.
- `office.py:291-299` : **3 appels `print`**, avertissements en anglais ; messages d'erreur de packaging/CLI également anglais.
- `prereqs.py:133-213,232-240,268-298` : `Check.detail/help`, `Fix.description`, **6 appels `out` et 1 appel `ask`** ; interface anglaise. Les réponses `o`/`oui` acceptées par `ask` et `interactive.choose` sont une compatibilité d'entrée, pas une localisation : conserver.
- `upstream.py:18-25,143-174,187-202` : **3 appels `print`** ; descriptions `WATCHED`, rapport Markdown et message « EGM est à jour » en français. Outil de maintenance amont, distinct de l'installation : une harmonisation en anglais relève d'une demande séparée, pas d'une localisation des installateurs.
- `__init__.py` : version du paquet uniquement, aucun message d'interface.
- `LANGUAGE_POLICY` (`__main__.py:36`) : instruction injectée dans l'agent, hors périmètre.
- Préserver les options CLI, codes de sortie, sorties structurées `--json`, messages et formats analysés par les tests/CI. Aucun fichier Python n'est à modifier dans cette roadmap.

### E. Déjà externalisé

`office/package.nls*.json` (manifeste). Les libellés multilingues des thèmes tiers sont externalisés dans **leurs propres** déclarations (`theme.label`), hors des fichiers à créer dans ce dépôt.

### F. Prévisualisation, fixtures et ressources graphiques

| Source | Constat | Action |
| --- | --- | --- |
| `office/dev/preview.html:300-309,341-368` | Charge directement `i18n.js`, `markdown.js`, `demo.js`, `panel.js` ; 144 attributs i18n ; listes de langues de sortie et d'interface supplémentaires | **Consommateur à adapter obligatoirement** quand les données quittent le moteur. Catalogues à charger avant `i18n.js`, `markdown.js` et `demo.js`, schéma `config.lang` inchangé. La page est servie par `.claude/launch.json` (`http.server` sur `office/`) : c'est le mode à prendre en charge, l'ouverture directe en `file://` n'est pas garantie ; ne pas imposer la CSP VS Code à cette page de développement |
| `office/dev/preview.html:6,15-20,316` | Titre anglais `EGM Office preview`, barre de commandes française, noms de thèmes et message de diagnostic en français | Outillage mainteneur, **D** : préserver les textes, pas de nouvelle traduction imposée |
| `office/dev/replay.js`, `office/dev/sample-report.md` | Événements et rapports de scénario, principalement français | Fixtures à conserver, pas une traduction d'interface ; ne pas réécrire les sorties enregistrées |
| `office/dev/smoke.ts`, `office/dev/make_icon.py` | Prompts/tests de CLI réelles et génération d'icône ; messages techniques anglais | Hors traduction. Ne pas exécuter le smoke test avec les comptes réels pour une extraction ou cet inventaire |
| `office/media/scene.js`, `sprites.js`, `themes/{kit,dim,modern}.js` | Identifiants d'états, lentilles, thèmes, géométrie et données brutes d'activité ; pas de catalogue de phrases d'interface | Conserver API et rendu ; les descriptions visibles sont produites par le panneau |
| `office/media/skills/*.svg:1` | 7 `<title>` anglais : `Brainstorm`, `Draft`, `Review`, `Review loop`, `Resolve`, `Lite`, `Drift report` | Métadonnées d'icônes à signaler, pas à supprimer. Le panneau a ses libellés d'action traduits et ses images `alt=""` ; conserver ces titres pendant l'extraction, traduction des SVG séparée si demandée |
| `office/media/office.css`, `icon.svg`, `icon.png` | Pseudo-contenus vides ou symboliques (`▸`, `▾`, `💬`), icône sans texte linguistique | Aucun texte à externaliser |

### G. Sources techniques et données à ne pas traduire

| Sources | Textes/contrats conservés |
| --- | --- |
| `office/engine/helper.ts`, `protocol.ts`, partie prompt de `opinion.ts` | Instructions d'agents en anglais, chemins, marqueurs, messages de reprise ; la langue de réponse est un paramètre, pas celle du prompt |
| `office/engine/{acp,codex-server,copilot}.ts`, `approval-mcp.mjs`, `cli.ts` | Descriptions MCP, refus de permissions, erreurs JSON-RPC/CLI, options, noms de modèles et d'outils ; messages techniques anglais. `acp.ts:41` et `approval-mcp.mjs:55` contiennent notamment le refus destiné à l'agent |
| `office/engine/{activity,kill}.ts`, `office/{archive,history,settings}.cjs` | Transport/normalisation des sorties, processus, diagnostics JSON, identifiants et validation de réglages ; pas de table de phrases traduisibles |
| `office/share.cjs:10-21` | Commentaires anglais de `.gitignore` et marqueur `# egm-office: shared`, aussi lu par l'installateur : conserver le contrat |
| `office/project.cjs:68,102-109,129-135` | `RUN_MODULE`, commandes shell d'installation et leurs messages anglais : hors localisation, comme les installateurs Python |
| `office/update.cjs`, `notify.cjs`, `themes.cjs` | Erreurs HTTP/SHA-256/Apprise, diagnostics de thèmes et scripts système de notification. Les enveloppes UI sont déjà traduites ; ne pas traduire le texte brut d'une erreur externe |
| `office/flow.cjs`, `next.cjs`, `restore.cjs` | États/identifiants d'étapes et historique ; les textes affichés sont référencés par clés, les vocabulaires linguistiques sont recensés en C |
| Tests, fausses CLI, documentation | Données d'exemple, assertions, prompts et textes de guides : conserver, sauf adaptation des assertions qui dépendent de l'emplacement des catalogues |

### H. Consommateurs de tests et distribution

| Source | Dépendance à préserver / adaptation future |
| --- | --- |
| `office/engine/i18n.test.ts:8-42` | `require(i18n.js)`, `STRINGS`, ordre EN/FR/ES/DE, parité des clés et placeholders ; contrôle des usages limité actuellement à extension/panneau/HTML et clés statiques. `STRINGS` restant exposé, ces assertions sont conservées |
| `office/engine/next.test.ts:127-131,166-188` ; `transcript.test.ts:11,38` | Accès direct à `STRINGS`/`LANGUAGES` ou `translator` ; prompt d'implémentation à 7 règles, textes du journal |
| `office/engine/extension-themes.test.ts:74-75,94-101` | Recherche littérale de clés `theme.*` **dans le source `i18n.js`** : adapter à la présence dans les JSON, sans supprimer le contrôle ; clés des manifestes |
| `office/engine/demo.test.ts:11-19` ; `opinion.test.ts:143-160` ; `markdown.test.ts` | Démo exécutée seule dans une VM avec `window` : y fournir les catalogues de démo. `answerWords` comporte 6 langues ; relecture/remplissage des documents par le même `markdown.js` |
| `office/engine/settings.test.ts:50-54` | Carte de réglages identique entre `office.html` et `dev/preview.html` ; garder le test et les deux consommateurs |
| `office/engine/{engine,protocol,restore,next,flow,notify}.test.ts` | Libellés exacts d'étapes, sévérités, pause/reprise, statut des rapports, suggestions et notifications ; points sensibles de non-régression, ne pas affaiblir les assertions |
| `tests/test_office.py:29-30,68-78` | Présence des fichiers, placeholders HTML, scripts/thèmes et types MIME dans le VSIX |
| `egm_copilot/office.py:20-28,62-78,95-97,155-159` | Packaging récursif `rglob`, JSON déjà autorisé (`application/json`) ; JSON imbriqués sous `media/locales/` admis sans changement de script. Les `README.md` sont exclus : le guide traducteur reste dans le dépôt |
| `release/build_release.py:28-46,62-69,97-113` ; `tests/test_release.py` | Archive récursive d'Office, exclusion des outils `dev` et tests ; le build appelle aussi `office.build_vsix`. Vérifier les futurs JSON dans **les deux** artefacts, extraction et lancement compris |
| `.github/workflows/release.yml:42-45` ; `office/package.json:319` | Release exécute `python -m unittest discover -s tests`, puis le build ; tests Office = `node --test "engine/*.test.ts"` via `npm test`. La suite Office est exécutée par **`.github/workflows/test.yml`**, à chaque PR et push sur `main`, sous Linux, Windows et macOS (Node 24). Le workflow Release ne la relance pas : ne publier que depuis un `main` dont ce workflow est vert |
| `MANIFEST.in:2` ; `pyproject.toml:18-19` | Anomalie préexistante : `recursive-include tests *.pygraft office` concatène manifestement deux directives ; ne pas prétendre que ce manifeste inclut déjà Office. Inclusion dans sdist/wheel à vérifier séparément si ces distributions font partie de la livraison ; aucun changement de packaging Python dans cet inventaire |

**Résultat des contrôles statiques** : quatre jeux de 674 clés identiques, placeholders identiques et valeurs non vides ; quatre manifestes de 50 clés identiques ; aucun des 471 usages statiques repérés ne manque dans la source anglaise. Structure de démo FR/EN identique (90 entrées), structure `Words` identique pour les 6 langues. Les API, replis et regex ci-dessus ont été examinés dans les sources ; aucun test de CLI réelle, build de release ni modification fonctionnelle n'est nécessaire pour cet inventaire documentaire.

**Contrats exacts de langue à figer** (`i18n.js:3055-3080`) :

- Un réglage d'interface reconnu est utilisé tel quel ; `auto` **ou un réglage inconnu** suit la langue de l'éditeur, convertie en minuscules puis coupée sur `-`, avec repli `en`. Ne pas changer le traitement des valeurs inconnues ou des variantes régionales.
- `translate` utilise la table demandée, puis l'anglais, puis la clé ; les paramètres absents laissent leur `{nom}` intact. Une chaîne vide n'est pas une clé absente. `translator` conserve `t.lang` et `t.locale` (locale inconnue → `en-GB`).
- `plural` utilise `LOCALES` (`en-GB`, `fr-FR`, `es-ES`, `de-DE`), ou `en` pour une langue inconnue ; seules les catégories `one` et `other` sont sélectionnées. L'objet de paramètres est `{ n: count, count, ...vars }` : conserver aussi la priorité des paramètres explicites.
- `WORDS` et les listes de `markdown.js` suivent EN/FR/ES/DE/IT/PT ; le sélecteur de sortie de l'extension suit **FR/EN/ES/DE/IT/PT** et privilégie le dernier choix. L'interface suit EN/FR/ES/DE. Les métadonnées doivent préserver ces ordres distincts, sans coupler les listes par leurs index.
- La démo sélectionne actuellement `TEXT[String(lang || '').slice(0, 2)] || TEXT.en` (`demo.js:221,292,300,306,315,397`) ; `fr` et `en` ont des textes propres, les autres valeurs retombent sur l'anglais. Préserver les résultats des scénarios et les placeholders des deux modèles.

### Synthèse chiffrée

| Catalogue cible | Contenu | Volume |
| --- | --- | --- |
| `locales/ui/{en,fr,es,de}.json` | `i18n.js`, dont `html.helpBody` en tableau de lignes | **674 clés existantes par langue** ; ajouts du préfixe d'erreur et des fragments de connexion comptés séparément |
| `locales/demo/{en,fr}.json` | `demo.js` | **90 entrées par langue FR/EN** : 88 chaînes + 2 modèles ; pas de fichier ES/DE, repli anglais conservé |
| `locales/documents/{English,French,Spanish,German}.json` | `opinion.ts` et textes/labels de `markdown.js` | **19 propriétés de `Words` / 22 textes par langue**, plus les 28 entrées de listes `markdown.js` de ces quatre langues (42 avec IT/PT), dont plusieurs recoupent `Words` |
| Aucun (regex conservées dans le code) | Section C | Rapports, statuts/résolution, pause, sévérités/négations, étapes ; copies identiques regroupées dans un module partagé, sans changer les motifs |
| `_meta.json` | Interface et sortie, noms natifs, ordre explicite, langue de document associée à chaque langue d'interface | **4 + 4 déclarations** après le lot 1b (4 + 6 au lot 1), domaines indépendants ; ordres actuels différents à conserver |

## Contraintes

1. **CSP de la webview** : conserver la politique de `html()` dans `extension.cjs`, sans ajouter d'autorisation `fetch`. L'extension lit les catalogues (Node) et les injecte dans la page par un script inline portant le nonce, avant `i18n.js`, comme `window.EGMThemeSource` aujourd'hui. Deux précautions :
   - échapper `<` en `\u003c`, pour qu'une valeur contenant `</script>` ne ferme pas la balise ;
   - passer une **fonction** de remplacement à `replaceAll` (`() => json`) : dans une chaîne de remplacement, `$&`, `$'` ou `$$` ont un sens spécial et altéreraient un texte qui les contient. Injecter les catalogues **en dernier**, pour qu'un texte contenant un marqueur `{{…}}` ne soit pas remplacé.
2. **Un seul moteur de traduction** pour l'extension et le panneau (aujourd'hui un fichier UMD). Le conserver, avec la même API (`STRINGS` compris), mais sans les données.
3. **Pas de dépendance npm** nouvelle (l'extension est en CommonJS simple, sans bundler ; vérifier `office/package.json` avant toute idée de lib ICU/gettext). Aucun build à ajouter.
4. **Format traducteur-friendly** : conserver JSON UTF-8, sans format d'échange supplémentaire imposé. Catalogue d'interface plat `clé → texte` (une clé par ligne, diffs lisibles), avec une seule exception : `html.helpBody` est un **tableau de chaînes, une par ligne actuelle**, que `i18n.js` recolle avec `\n` (même clé, valeur finale identique). La démo, les documents et les métadonnées gardent leurs structures (listes d'options, `fields`), validées par les tests. Pas de JS ni de regex exécutables fournis par le traducteur ; les regex restent dans le code. Les commentaires de regroupement actuels sont consignés dans `office/media/locales/README.md`, avec les préfixes de clés et leur contexte.
5. **Anglais = source de vérité** (`en.json`), repli pour toute clé absente, puis la clé elle-même (comportement actuel à conserver).
6. **Placeholders `{nom}` et pluriels `_one`/`_other` conservés** tels quels ; un traducteur ne doit jamais renommer un placeholder (validé par test).
7. **Pluriels** : préserver la sélection actuelle de `_one`/`_other`, y compris le repli anglais et l'injection de `{n}`. `Intl.PluralRules` peut produire d'autres catégories ; leur prise en charge pour de nouvelles langues est une évolution séparée, pas un changement implicite de l'extraction.
8. **Paquet VSIX / release** : un essai à blanc de `office_files()` admet déjà les JSON imbriqués et écarte le `README.md`, sans changement de script ; il reste à vérifier que tous les JSON sous `office/media/locales/` sont embarqués, y compris les sous-répertoires, dans le VSIX et les archives distribuées (`release/build_release.py`, `tests/test_release.py`, `.github/workflows/release.yml`, `MANIFEST.in`). Vérifier la présence effective dans les artefacts, pas seulement les règles d'inclusion ; ne pas modifier les scripts Python d'installation.
9. **Rétrocompatibilité** : `egmOffice.uiLanguage`, `auto` suivant la langue de VS Code, et le comportement de `resolveLanguage` ne changent pas. Les clés existantes ne sont pas renommées.
10. **Locales régionales** : préserver le comportement actuel de `resolveLanguage` fondé sur la langue de base. Distinguer ultérieurement `pt-BR` de `pt` serait une évolution séparée, pas une décision à prendre pendant l'extraction.
11. **Réglages** : les `enum` de `package.json` sont statiques. Ajouter une langue d'interface implique son catalogue, `_meta.json`, `package.json` et, hors anglais, `package.nls.<lang>.json` ; l'anglais reste dans `package.nls.json`, sans exiger `package.nls.en.json`. Ajouter une langue de sortie implique son catalogue, les métadonnées de sortie, `egmOffice.language` et la revue des regex de la section C (donc du code), pas nécessairement un catalogue d'interface ou de manifeste.
12. Respecter les conventions du dépôt : commentaires rares, tests dans l'existant, CHANGELOG à jour, commits avec trailer `Co-authored-by`.

## Conception cible

```
office/media/locales/
  _meta.json       # sections ui et documents : ordre explicite, noms natifs, locales, langue de document de chaque langue d'interface
  README.md        # contexte et consignes pour le traducteur
  ui/
    en.json        # source de vérité de l'interface
    fr.json
    es.json
    de.json
  documents/
    English.json   # source de vérité des textes de documents
    French.json
    Spanish.json
    German.json
  demo/
    en.json        # repli de toutes les langues sans fichier de démo
    fr.json
office/media/i18n.js   # moteur seul : même API, catalogues chargés et non plus écrits dedans
```

**Principe de chargement** : le même que celui du fichier UMD actuel.

- **Node** (`extension.cjs`, `restore.cjs`, `opinion.ts`, tests) : `i18n.js` et `markdown.js` chargent les JSON par `require`, à partir de `_meta.json`. Aucun appel d'initialisation à ajouter chez les consommateurs ; `STRINGS`, `LANGUAGES` et `LOCALES` restent exposés à l'identique.
- **Webview** : les mêmes modules lisent `window.EGMLocales`, injecté par `html()` avant eux (contrainte 1).
- **Toutes les langues sont injectées dès le départ.** C'est déjà le cas aujourd'hui (`i18n.js` pèse 280 Ko ; les quatre catalogues en JSON, 254 Ko). Le message `config`, le changement de langue à chaud, le handshake `ready` et la restauration ne changent donc pas.
- **Documents** : les libellés des quatre langues sont disponibles dès le chargement, car `markdown.js` calcule `HEADING_KEYS`, `LABEL_KINDS` et `NOTE_KEYS` à ce moment-là. `markdown.js` retrouve ses libellés **par position** (`ANSWER_LANGUAGES`, `lang * 2 + 1`) : construire toutes les listes dans l'ordre de `_meta.json`, jamais dans celui de `fs.readdirSync`.
- **`panel.js`** : `LANGUAGES` reste lu depuis `EGMI18n` (ligne 2317) et `Intl.DisplayNames` reste utilisé ; la correspondance en dur de la ligne 2890 est remplacée par `_meta.json`, avec le même repli `English`.
- **Prévisualisation** : `dev/preview.html` charge les mêmes JSON avant `i18n.js`. `panel.js` s'exécutant dès son chargement, ce chargement doit être terminé avant lui (requête synchrone, acceptable pour cette page de développement, ou insertion des scripts une fois les JSON reçus). Ses listes de langues viennent aussi de `_meta.json` ; bandeau mainteneur et fixtures inchangés.
- **Fichier invalide** : les catalogues sont livrés avec l'extension, la CI suffit à garantir leur validité. Pas de validation de schéma ni de mode dégradé à l'exécution ; seul le repli **par clé** (anglais, puis la clé) est conservé.
- **Installateur Python** : **inchangé, en anglais**, sans moteur de traduction ni catalogue.

## Plan par lots (chaque lot = une PR, tests verts)

### Lot 0 — Inventaire réalisé ; référence de non-régression à capturer

L'inventaire statique est **réalisé** pour `9690cac`. Avant implémentation, examiner les changements intervenus depuis cette révision et compléter uniquement l'inventaire concerné. Capturer les traductions, scénarios de démo, documents, exports de journal et résultats d'analyse actuels ; cette référence doit rester indépendante des nouveaux catalogues. Elle sert à valider les lots 1 à 1d : l'utiliser pendant les PR, sans garder une copie complète des textes dans le dépôt.

Ordre : **0 → 1 → 1b → 1c → 2 → 3**. Le lot 1d est indépendant et peut passer à tout moment après le lot 0. Aucune PR ne dépend d'un lot encore non réalisé.

### Lot 1 — Extraction mécanique d'Office (non-régression stricte)
1. Créer `_meta.json` (interface et sortie) et extraire mécaniquement `STRINGS` vers `office/media/locales/ui/<lang>.json` (ordre des clés conservé, indentation 2 espaces, Unicode conservé, saut de ligne final), sans retoucher les textes. `html.helpBody` devient un tableau de ses 76 lignes.
2. Conserver les commentaires de regroupement : les consigner dans `office/media/locales/README.md` (liste des préfixes de clés et leur signification) pour le traducteur.
3. Réécrire `i18n.js` en moteur sans données, selon le principe de chargement ci-dessus. Adapter `html()` et `office.html` (injection), `panel.js:2890` et `dev/preview.html` ; les autres consommateurs gardent leurs appels. Externaliser les fragments UI non catalogués de la section A sans changer le texte final.
4. Conserver les tests de la section H ; adapter ceux qui lisent le source (`extension-themes.test.ts:74`) et étendre le contrôle des usages à tous les consommateurs. Couvrir les familles dynamiques `action.*`, `role.*`, `effort.*`, `engine.*`, `theme.*`, `lens.*`/`lens.bs.*`, `stage.*`, `usage.*`, `p.act.*`, `p.doing.*`, `p.fishDoing.*`, `p.comment.*`, `p.now.*`, à partir de leurs valeurs possibles. Aucune clé orpheline hors `en`.
5. Test de non-régression : comparer à la référence du lot 0 les textes exacts pour toutes les clés × langues, avec et sans paramètres, les clés inconnues/manquantes, `resolveLanguage` et les pluriels (0, 1, 2 et nombres décimaux). Résultat identique à 100 % ; ajouter un test de `html()` : valeurs contenant `</script>`, `$&`, `$'` et `{{csp}}` restituées telles quelles.
6. Tester `html.helpBody` : même nombre de lignes dans chaque langue, uniquement les balises et attributs de la section A, `id="help-lenses"` présent une fois.
7. Tests de cohérence de l'interface : `_meta.json`, fichiers `ui/`, enum `egmOffice.uiLanguage` (`auto` exclu) et `package.nls*.json` déclarent les mêmes langues.
8. Vérifier le packaging (contrainte 8).

### Lot 1b — Textes des documents générés
0. **Retirer l'italien et le portugais des langues de sortie** (décision du 25 décembre 2026), dans un commit distinct de l'extraction car c'est un changement de comportement : `opinion.ts`, listes de `markdown.js`, `LANGUAGES` de `extension.cjs`, enum et libellés de `egmOffice.language` dans `package.json`, `documents` de `_meta.json`, tests (`opinion.test.ts:144-146` ; `markdown.test.ts:142` utilise l'italien). L'annoncer au CHANGELOG. Effets :
   - la saisie libre (« Autre ») permet toujours de demander de l'italien ou du portugais aux agents ; une valeur `Italian`/`Portuguese` déjà réglée est encore transmise, mais VS Code la signale hors liste ;
   - les titres et champs des avis passent alors en anglais, comme pour toute langue sans catalogue ;
   - la partie réponse des avis déjà écrits en italien ou en portugais n'est plus reconnue par le visualiseur.
1. `opinion.ts` : sortir `WORDS` vers `office/media/locales/documents/<langue>.json` (mêmes propriétés que `Words`, `fields` en tableau). Conserver `answerWords` et la lecture des réponses pour **chaque** langue, indépendamment de la langue d'interface.
2. `markdown.js` : construire `ANSWER_HEADINGS`, `ANSWER_LABELS` et `ANSWER_LANGUAGES` à partir des mêmes fichiers. Ces textes doublent déjà `WORDS` (`opinion.test.ts:143-160` vérifie leur accord) : une seule source suffit. `NOTE_HEADINGS` n'est pas dans `WORDS` : l'ajouter au catalogue sous une propriété distincte. Conserver l'ordre, le doublon `Nome e data` et `labelKey`.
3. Lire la liste des langues de sortie dans `_meta.json` pour `extension.cjs:594-601` et la prévisualisation (libellé natif + nom anglais pour l'agent), en préservant les ordres distincts, les réglages et la saisie libre.
4. Comparer exactement à la référence les documents produits dans les quatre langues conservées et la lecture de documents existants. Toute langue de sortie déclarée possède la structure `Words` complète ; langue inconnue → anglais.
5. Vérifier la cohérence entre `documents/`, `_meta.json` et `egmOffice.language` (`ask` exclu), puis la présence des fichiers dans les artefacts.

### Lot 1c — Démo
1. Extraire les 88 chaînes et 2 modèles par langue vers `office/media/locales/demo/{en,fr}.json`, en gardant la structure actuelle ; les deux fonctions deviennent des modèles à placeholders `{lens}`, `{question}`, `{options}`.
2. Remplacer les placeholders en une seule passe avec une fonction : une question contenant `{options}` ou `$&` doit rester intacte.
3. Conserver scénarios, listes, activité, opinions et repli anglais pour toute langue sans fichier. Comparer les scénarios à la référence en FR, EN et DE.

### Lot 1d — Mots reconnus dans les textes des agents
Remplace le regroupement des seules copies identiques, prévu à l'origine : les mots restaient dans le code, et une langue de documents demandait encore du JavaScript.

1. Mettre les mots de chaque langue sous `recognised` dans `locales/documents/<langue>.json` : noms de rapport, gravités, « aucun », pause, statut, étape. Garder dans `_meta.json` (`otherWords`) ceux des langues seulement demandées avec « Autre ».
2. Construire les expressions dans un module partagé, `media/recognise.js`, lu par l'extension, le moteur et le panneau. Les noms de fichiers d'EGM et les marqueurs de protocole restent dans le code.
3. Reconnaître exactement les mêmes textes qu'avant en français et en anglais (comparaison avec l'ancien code), et faire échouer un test quand une langue de documents n'a pas tous ses mots.

### Lot 2 — Ajout d'une langue sans JavaScript
1. Les tests de cohérence sont écrits aux lots 1 et 1b. Ici, vérifier sur une copie temporaire qu'une langue d'interface de test (`it`) s'ajoute sans modifier le JS, et que chaque fichier oublié fait échouer un test. Rendre l'assertion figée de `i18n.test.ts:12` compatible : l'ordre actuel EN/FR/ES/DE est conservé en tête, une langue ajoutée est admise. `resolveLanguage` reste inchangé.
2. Documenter dans `office/media/locales/README.md` les procédures distinctes d'ajout d'une langue d'interface et de sortie. Une langue de sortie exige aussi de revoir les regex de la section C, avec leurs tests ; cela n'impose pas de traduire l'interface dans cette langue.

### Lot 3 — Guide et contrôles pour le traducteur
1. Compléter les tests `node:test` existants, sans script séparé qui ferait doublon : pluriels incomplets et valeurs vides en erreur, valeurs identiques à l'anglais signalées seulement (25 en français, 9 en espagnol et 10 en allemand aujourd'hui, `EGM Lite` par exemple). Les messages d'échec nomment la langue et la clé.
2. Compléter `office/media/locales/README.md` pour le traducteur : placeholders, pluriels, longueur des boutons, `html.helpBody` ligne par ligne avec ses balises, modèles Markdown de la démo, libellés de documents servant aussi à relire d'anciens fichiers (ne pas les reformuler sans test).
3. Exiger des catalogues d'interface complets en CI tout en conservant le repli clé par clé à l'exécution. Un futur mode de publication de langues partielles est hors périmètre ; il ne doit pas affaiblir les tests existants.

## Ampleur et risques

| Lot | Ampleur | Risque |
| --- | --- | --- |
| 0 — Référence | Petite | Faible ; revalider uniquement les changements depuis `9690cac` |
| 1 — Interface, moteur, injection | Grande | Moyen : injection dans la page, prévisualisation, tests lisant le source |
| 1b — Textes de documents | Moyenne | Moyen : listes retrouvées par position, relecture des anciens documents |
| 1c — Démo | Moyenne | Faible à moyen : 90 entrées par langue, tests en VM |
| 1d — Mots reconnus | Moyenne | Moyen : décompte des constats et état d'une action |
| 2 — Ajout d'une langue sans JS | Petite | Faible |
| 3 — Guide et contrôles | Petite | Faible |

Coût hors développement : une nouvelle langue d'interface représente **674 clés existantes + les fragments UI ajoutés + 90 entrées de scénario + 50 clés de manifeste** si la démo est traduite ; une langue de sortie exige séparément les **22 textes de `Words`**, les labels/notes et les vocabulaires d'analyse. Les modèles de démo incluent des documents longs : ne pas déduire un nombre de mots du seul nombre de clés. Prévoir une relecture en situation.

## Critères d'acceptation

- Les tables traduisibles identifiées aux lots 1, 1b et 1c sont externalisées en JSON ; aucun texte d'interface ne reste dans le moteur. Les noms propres, diagnostics techniques, instructions d'agent, marqueurs de protocole, regex d'analyse et replis conservés ne sont pas interdits par un `grep` global trop large.
- Comportement identique avant/après pour l'interface `en`, `fr`, `es`, `de`, les langues de sortie `English`, `French`, `Spanish`, `German`, leurs alias d'analyse et les scénarios/replis de démo. Aucun réglage, protocole ni format de document existant ne change, hormis le retrait de l'italien et du portugais au lot 1b.
- Ajouter une langue d'interface de test (ex. `it`) ne demande **aucune** modification de JS, uniquement `office/media/locales/ui/it.json`, `_meta.json`, `package.json` et `package.nls.it.json` ; les tests de cohérence échouent si l'un manque. La démo retombe alors sur l'anglais, mais ses questionnaires suivent la langue de document déclarée dans `_meta.json`. Les langues de sortie sont validées séparément.
- La CSP est inchangée ; le panneau suit la langue choisie à l'ouverture, après réouverture et après changement à chaud, comme aujourd'hui. La langue d'interface ne restreint pas la lecture des documents. Des valeurs contenant `</script>` ou `$&` sont affichées telles quelles.
- La prévisualisation hors VS Code, servie par le serveur local existant, reste utilisable pour toutes les langues actuelles, les scénarios de démo et l'écran d'accueil, avec la même carte de réglages que `office.html`. Les contrats de langue, de pause, de statut, de sévérité et de relecture sont préservés dans tous les consommateurs recensés.
- Les catalogues nécessaires sont présents et utilisables dans le VSIX et les archives de release, pas seulement dans le dépôt.
- Les scripts Python d'installation restent en anglais et inchangés, sans catalogue de traduction ni nouvelle option de langue.
- Lors de l'implémentation future, les tests existants passent (`cd office && npm test` ; `python -m unittest discover -s tests`) avec les cas de non-régression ajoutés. Mettre alors à jour le CHANGELOG et la documentation concernée, notamment `office/media/locales/README.md`. La présente correction documentaire n'ajoute ni code, ni catalogue, ni test.

## Décisions de périmètre et évolutions ultérieures

1. Périmètre fixé : EGM Office uniquement ; fichiers de traduction JSON ; scripts d'installation Python en anglais, sans localisation.
2. **Quatre langues, pour l'interface comme pour les documents : français, anglais, espagnol, allemand.** L'italien et le portugais, proposés seulement pour les documents, sont retirés au lot 1b.
3. Non-régression stricte pour ces quatre langues : conserver les comportements actuels, avec catalogues d'interface complets en CI. Ne pas mélanger extraction et correction de couverture linguistique.
4. À traiter ultérieurement si demandé : affichage dans la bonne langue dès le premier rendu (le panneau démarre aujourd'hui en anglais, puis applique `config.lang`), nouvelles traductions de démo, compléments de vocabulaires, nouvelles catégories de pluriels, langues RTL ou publication de langues partielles. Ces évolutions nécessitent leurs propres critères d'acceptation et tests.
