# Roadmap : découper `panel.js` et `extension.cjs`

> Plan destiné à être confié tel quel à un agent, un lot à la fois. Statut : **aucun lot commencé**.
>
> Inventaire du **27 décembre 2026**, sur `main` à `d4ce1d1` (version 0.58.0). Les numéros de ligne valent pour cette révision : les revérifier avant chaque lot.

## Objectif

Rendre les deux plus gros fichiers d'EGM Office plus simples à modifier sans casse, **sans aucun changement visible** pour l'utilisateur.

| Fichier | Lignes | Fonctions de premier niveau | Les plus longues |
| --- | --- | --- | --- |
| [`office/media/panel.js`](../office/media/panel.js) | 3 552 | 147 | `receive` (175), `onEvent` (160), `demoAnswers` (99), `renderNext` (82), `renderOpinionFile` (73) |
| [`office/extension.cjs`](../office/extension.cjs) | 2 497 | 114 | `launch` (99), `resumeRun` (97), `onMessage` (82), `chooseTheme` (74), `activate` (74) |

À eux deux : environ 30 % du code hors tests. Les fonctions restent de taille raisonnable ; le problème est surtout **l'état partagé** : des dizaines de variables que n'importe quelle fonction du fichier peut lire et changer.

**Cible, indicative :** aucun fichier de plus d'environ 800 lignes, chaque module testable seul. Un module cohérent de 900 lignes vaut mieux que deux modules emmêlés.

### Hors périmètre

- Changer le comportement, les textes, les réglages ou l'apparence.
- Ajouter un bundler, un framework ou une dépendance à l'exécution.
- Découper `scene.js` (1 081 lignes), `engine.ts` (970) ou les autres : à réévaluer ensuite.
- Réécrire en TypeScript.

## Règles

1. **Déplacer d'abord, améliorer ensuite.** Un commit de déplacement ne change pas la logique. Un défaut trouvé en route se corrige dans un commit à part, avec son test.
2. **Un lot = une branche depuis `main` = une PR**, livrable seule. S'arrêter entre deux lots ne laisse rien à moitié fait.
3. **Pas de lot pendant un autre chantier sur le même fichier** : les conflits seraient pénibles.
4. **L'état a un seul propriétaire.** Un module expose des fonctions, pas ses variables. Pas de grand objet `state` partagé par tous : ce serait le même problème, en plusieurs fichiers.
5. Conserver les fins de ligne CRLF et les commentaires qui expliquent le pourquoi.
6. Ne pas découper pour le chiffre : faire un lot quand on doit travailler dans la zone, ou quand elle gêne.

## Ce qui casse si on n'y prend pas garde

Des tests et des scripts lisent ces fichiers **comme du texte**. À traiter dans le même commit que le déplacement concerné.

| Lecteur | Ce qu'il cherche | Risque |
| --- | --- | --- |
| [`i18n.test.ts`](../office/engine/i18n.test.ts) | Les clés de textes, dans une liste fixe de fichiers | **Silencieux** : les clés d'un nouveau fichier ne seraient plus vérifiées, sans échec |
| [`i18n.test.ts`](../office/engine/i18n.test.ts) | `const LENSES = [`, `const NOW_DRAW = {` dans `panel.js`, `const ACTIONS = [` dans `extension.cjs` | Échec |
| [`panel.test.ts`](../office/engine/panel.test.ts) | Le code entre `const approvals = [];` et `/** Text with clickable Markdown` | Échec |
| [`restore.test.ts`](../office/engine/restore.test.ts) | `PAUSE_SAID`, identique dans `panel.js` et `restore.cjs` | Échec |
| [`css.test.ts`](../office/engine/css.test.ts) | Les types de lignes du journal, dans les appels `log('…')` de `panel.js` | **Silencieux** : un type utilisé dans un nouveau fichier ne serait plus comparé aux règles CSS |
| [`icons.test.ts`](../office/engine/icons.test.ts) | `const ACTIONS = [` dans `extension.cjs` | Échec |
| [`settings.test.ts`](../office/engine/settings.test.ts) | `config.get('renderer', …)` dans `extension.cjs` | Échec |
| [`upstream.py`](../egm_copilot/upstream.py) (`OFFICE_ACTIONS`) | `workflow: 'egm-…'` dans `extension.cjs` | **Silencieux** : le suivi d'EGM amont croirait que les actions manquent |
| [`test_office.py`](../tests/test_office.py) | Les noms des scripts du panneau, `'media', 'themes'` dans `extension.cjs` | Échec, ou script oublié dans la liste |

Un nouveau script du panneau s'ajoute aussi à **trois endroits**, dans le même ordre : [`office.html`](../office/media/office.html), la fonction `html()` de `extension.cjs` (chaque script a son repère `{{…}}` et le `nonce` de la CSP) et [`preview.html`](../office/dev/preview.html).

L'empaquetage, lui, suit tout seul : `office_files()` prend tout le dossier `office/`, sauf les exclusions.

## Lot 0 : garde-fous (à faire en premier)

- [ ] **Clés de textes :** remplacer la liste fixe d'`i18n.test.ts` par une recherche de tous les `.cjs` de `office/` et `.js` de `office/media/`. Vérifier que le nombre de clés trouvées ne baisse pas.
- [ ] **Scripts du panneau :** tester que `office.html`, `html()` et `preview.html` chargent les mêmes scripts, dans le même ordre.
- [ ] **Panneau entier :** un test qui charge la vraie page avec un DOM factice, rejoue les démos (`demo.js`) et des messages `restore`, puis vérifie des points clés : question affichée, accord demandé, liste des goldfish, fin d'action. C'est le filet principal des lots du panneau. **À décider :** petit DOM factice écrit à la main (comme `vector.test.ts`), ou `jsdom` en dépendance de développement seulement.
- [ ] **Extension :** un test avec un faux module `vscode` et un faux moteur, qui appelle `activate`, vérifie les commandes enregistrées et passe des messages à `onMessage`. **Obligatoire avant tout lot de la partie A.** Un banc de 13 scénarios est prêt sur la branche `test/extension-bench` (lancement, réponse, accord, arrêt, reprise, panneau fermé puis rouvert, lecture hors projet, Willy) ; à cocher une fois fusionné.
- [ ] **Contrôles automatiques :** `tsc --noEmit` sur `engine/` et un lint minimal (variables inutilisées ou inconnues) dans la CI, versions épinglées. Le lint repère une variable oubliée lors d'un déplacement, l'erreur la plus probable ici. Peut être une PR à part.

**Fini quand :** chaque garde-fou échoue bien si on casse exprès ce qu'il protège.

### Ce que les tests protègent aujourd'hui (essai du 29 décembre 2026)

Les tests existants n'exécutent d'`extension.cjs` que la fonction `html()` ; le reste n'est lu que comme du texte. Douze défauts introduits un par un dans une copie (une commande refusée devenue autorisée, la lecture d'un fichier hors du projet, deux actions en même temps, une variable oubliée lors d'un déplacement…) :

| | Défauts vus |
| --- | --- |
| Tests existants | **0 sur 12** |
| Banc de 13 scénarios | **12 sur 12** |

Limites : défauts et scénarios ont été choisis ensemble, ce n'est donc pas une preuve de couverture complète. Le banc ne couvre ni `panel.js`, ni l'affichage, ni le vrai VS Code, ni les vrais moteurs. Avant de déplacer une fonction qu'aucun scénario n'exécute, **ajouter d'abord le scénario**.

## Partie A : `extension.cjs`

Le plus simple, à faire d'abord : modules CommonJS chargés par `require`, comme les treize `.cjs` déjà extraits (`project.cjs`, `themes.cjs`, `settings.cjs`…).

L'état partagé tient en peu de variables. `current` (l'action en cours), `shown` (celle affichée), `transcript`, `activity` et `panel` n'ont que deux à quatre points d'écriture chacune : c'est ce qui rend ce découpage abordable.

| Lot | Nouveau fichier | Contenu actuel | Difficulté |
| --- | --- | --- | --- |
| **A1** | `updates.cjs` | Mises à jour de l'extension, du pack et d'EGM ; installation dans un projet (`versionMessage` à `initProject`, l. 66-320) | Faible |
| **A2** | `actions.cjs`, `pickers.cjs` | `ACTIONS` et ses libellés ; choix du moteur, du modèle, de l'effort, de la langue et des documents (l. 29-48, 324-900 environ) | Faible |
| **A3a** | `journal.cjs` | L'historique et sa diffusion : `transcript`, `activity` et sa file, `post`, `postActivity`, `KEPT` (l. 970-1018 environ) | Moyenne |
| **A3b** | `panel-host.cjs` | Le panneau VS Code : `panel`, `panelReady`, `openPanel`, `html`, thèmes chargés, onglet conservé (l. 1060-1215 environ) | Moyenne |
| **A4** | `willy.cjs`, `opinions.cjs` | Aide de Willy (`onHelp`) et avis demandés (`onOpinion`, `writeOpinion`, `importOpinion`…) (l. 1487-1710) | Moyenne |
| **A5** | `runs.cjs` | `current`, `shown`, `start`, `launch`, `resumeRun`, `undoResumeOf`, `stop`, exports (l. 1849-2400) | **Élevée** |

Reste dans `extension.cjs` : `activate`, `deactivate`, l'aiguillage `onMessage` et les réglages, soit 400 à 600 lignes.

À savoir :

- **A2 :** `upstream.py`, `icons.test.ts` et `i18n.test.ts` doivent lire `actions.cjs`. Idéalement, les tests l'importent au lieu de lire son texte.
- **A3a :** `post()` écrit dans `transcript` et `activity` : les ranger dans deux lots différents, comme prévu à l'origine, contredisait la règle 4. `journal.cjs` en est le seul propriétaire et expose des fonctions : publier, charger une action restaurée, noter un document lu, donner l'instantané, s'abonner. Le panneau devient un abonné ; le [compagnon](pwa-compagnon-etude.md) en sera un autre. L'envoi des documents antérieurs après un `reset` (`postEarlier`) reste hors du module.
- **A3b :** garder l'export `html`, utilisé par les tests. L'ordre des messages envoyés à `ready` compte : ne pas le changer.
- **Dépendances circulaires :** `runs.cjs` a besoin du panneau, et le panneau de l'action affichée. Passer les fonctions voulues à la création (`createPanelHost({ onMessage })`) plutôt que deux `require` croisés.
- **A5 :** pas nécessaire au compagnon. Touche l'arrêt, la reprise et les accords. À faire en dernier, seul, avec un essai réel.

## Partie B : `panel.js`

Plus délicat : 127 `addEventListener`, un état très partagé et une page sans modules. Garder le modèle existant : un script par fichier, dans une fonction immédiate, qui expose **une fabrique** sur `window`, comme `EGMVector.attach(scene, …)`.

```js
window.EGMApprovals = { create({ $, t, send, log, isRunning }) { /* état privé */ return { add, drop, render, reset }; } };
```

- `t` change avec la langue : passer une fonction qui lit la valeur courante, jamais la valeur du moment.
- `receive({ type: 'reset' })` vide à la main l'état de tout le panneau. Chaque module fournit son `reset()` ; `receive` les appelle dans le même ordre qu'aujourd'hui.
- `window.EGMPanel` (`onEvent`, `scene`, `vector`) reste exposé tel quel.

| Lot | Nouveau fichier | Contenu actuel | Difficulté |
| --- | --- | --- | --- |
| **B1** | `panel-demo.js` | `playDemo`, `playDemoActivity`, `stopDemo`, `demoAnswers` (l. 2803-2980) | Faible |
| **B2** | `panel-status.js` | Icône d'état : `nowState`, `drawNow` (l. 3450-3508) ; consommation et version (l. 88-175) | Faible |
| **B3** | `panel-approvals.js` | Accords des commandes (l. 180-258) | Faible, mais **sensible** |
| **B4** | `panel-journal.js` | Journal et activité des agents (l. 261-452), avec son rafraîchissement (l. 3523 et suivantes) | Moyenne |
| **B5** | `panel-helper.js`, `panel-opinion.js` | Aide de Willy et demande d'avis (l. 2423-2800) | Moyenne |
| **B6** | `panel-start.js` | Accueil, réglages, suite proposée, saisie des arguments (l. 2085-2400) | Moyenne |
| **B7** | `panel-report.js` | Visualiseur : Markdown, commentaires, réponses, questions, sommaire (l. 1157-1890). Le plus gros gain, environ 730 lignes, peut-être en deux fichiers | **Élevée** |
| **B8** | `panel-layout.js` | Tailles et place du journal, des questions et de la pièce (l. 3241-3450) | **Élevée** |

Reste dans `panel.js` : l'état de l'action, la question de l'éléphant, la liste des goldfish, `onEvent` et `receive`, soit 900 à 1 200 lignes. Un second passage pourra alors scinder ces deux dernières fonctions par famille d'événements.

À savoir :

- **B3 :** garder l'attente de 700 ms entre deux demandes et l'effacement du mot écrit. Ils évitent d'autoriser par un double clic la commande suivante. `panel.test.ts` pourra charger le module entier au lieu d'en découper le texte.
- **B7 :** les brouillons de réponses et de commentaires ne doivent jamais être perdus quand un rapport se recharge ou qu'une question arrive.
- **B8 :** aucun test automatique ne couvre l'affichage réel. Le vérifier à la main, à plusieurs largeurs et hauteurs.

## Ordre conseillé

1. **Lot 0**, sans quoi le reste n'est pas sûr.
2. **A1, A2, B1, B2** : faciles, pour roder la méthode.
3. **A3a** si le compagnon est lancé (il peut alors passer avant l'étape 2) ; **B3**, puis **A3b, A4, B4, B5, B6**, selon les zones où l'on doit travailler.
4. **B7, B8, A5** : un seul à la fois, jamais deux dans la même version.

**Point d'arrêt :** après l'étape 2, comparer le gain et l'effort. S'arrêter là, ou après le lot 0, est un résultat acceptable.

## Vérifier chaque lot

- [ ] `npm --prefix office test` et `python -m unittest discover -s tests` : aucun échec, aucun test retiré.
- [ ] `git diff --color-moved` : les blocs déplacés sont bien identiques.
- [ ] Prévisualisation (`office/dev/preview.html`) : les deux démos jusqu'au bout, en français et en anglais, en vectoriel, en pixel art et sans thème, console sans erreur.
- [ ] VSIX construit et installé : le nouveau fichier y est, le panneau s'ouvre, se ferme et se rouvre pendant une démo.
- [ ] Lots A3a, A3b, A5, B3 et B4 : un essai réel court, **avec l'accord de la personne** (il lance de vrais agents) : une commande autorisée, une refusée, un arrêt, une reprise.
- [ ] Table des fichiers à jour dans [`office/README.md`](../office/README.md) et [`docs/designs/egm-office.md`](../docs/designs/egm-office.md), section 2.

En cas de problème après fusion : annuler la PR du lot (`git revert`), puisque chaque lot est indépendant et ne change ni données ni réglages.

## À décider avant de commencer

1. DOM factice maison ou `jsdom` pour le lot 0 (conseil : commencer par le DOM maison, passer à `jsdom`, en développement seulement, s'il devient plus gros que ce qu'il teste).
2. `typescript` et l'outil de lint en dépendances de développement, ou lancés par `npx` avec une version épinglée, uniquement en CI.
3. Lots faits à la suite, ou au fil des besoins (conseil : lot 0 tout de suite, le reste au fil des besoins).
