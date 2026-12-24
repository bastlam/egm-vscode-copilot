# Roadmap : textes traduisibles hors du code (i18n)

> Plan destiné à être confié tel quel à un agent. Statut : **à faire**.

## Objectif

Sortir les textes de l'interface du code pour que :

- ajouter une langue = ajouter **un fichier** (sans toucher au JavaScript) ;
- ce fichier puisse être remis à un traducteur non développeur, puis relu et validé automatiquement.

## État des lieux (vérifié dans le dépôt)

| Zone | Où | État actuel |
| --- | --- | --- |
| Interface EGM Office (extension + panneau) | `office/media/i18n.js` (3 086 lignes) | ~670 clés × 4 langues (`en`, `fr`, `es`, `de`) **dans un seul objet JS** `STRINGS`. API : `LANGUAGES`, `LOCALES`, `resolveLanguage`, `translate`, `plural` (`clé_one` / `clé_other`), `translator`. Placeholders `{nom}`. Anglais = repli, puis la clé. |
| Manifeste de l'extension | `office/package.nls*.json` | Déjà externalisé (`en`, `fr`, `es`, `de`, 52 clés). Mécanisme natif VS Code. |
| Chargement | `office/extension.cjs` (`require('./media/i18n.js')`, injection `{{i18n}}` dans `office.html`) ; `office/media/panel.js` (`window.EGMI18n`, message `lang`) | Même fichier chargé côté extension (CommonJS) et côté webview (`<script>`). |
| Réglage | `egmOffice.uiLanguage` dans `office/package.json` (enum figée `auto/en/fr/es/de`) | Liste de langues codée en dur à 3 endroits : `i18n.js`, `package.json`, `panel.js`. |
| Messages de l'installateur | `egm_copilot/__main__.py` (21 `print`), `office.py` (3), `upstream.py` (3), `prereqs.py` (`help`/`detail`) | Anglais uniquement, dans le code. |
| Tests | `office/engine/i18n.test.ts` | Vérifie clés identiques entre langues, placeholders identiques, clés utilisées présentes, résolution de langue, pluriels. |
| Documentation | `README.md`/`README.en.md`, `GUIDE.md`/`GUIDE.en.md` | Déjà bilingue, hors périmètre. |

**Deux notions de langue à ne pas confondre** : la *langue d'interface* (4 langues, `uiLanguage`) et la *langue de sortie* des documents produits par les agents (6 langues, réglage `egmOffice.language`, utilisée par `opinion.ts` et `LANGUAGES` de `extension.cjs`). L'externalisation doit couvrir les deux, avec des catalogues distincts (ex. `locales/ui/*.json` et `locales/documents/*.json`), car une langue peut exister pour l'un sans l'autre.

Hors périmètre : prompts des agents/skills EGM (amont, en anglais), `LANGUAGE_POLICY`, instructions de `helper.ts`/`protocol.ts` (à inventorier seulement), documentation.

> Un inventaire exhaustif préalable est le premier travail de l'agent (lot 0) : l'état des lieux ci-dessus n'est pas garanti complet (ex. `opinion.ts` n'était pas listé dans la première version de ce plan).

## Inventaire des textes (lot 0, réalisé)

Méthode : balayage de tous les fichiers de `office/` et `egm_copilot/` (hors tests) : appels d'UI VS Code, appels `t(...)`, tables par langue, chaînes accentuées, messages d'erreur. Classes : **A** = interface (→ `locales/ui`), **B** = document généré par l'agent (→ `locales/documents`), **C** = vocabulaire d'*analyse* de la sortie d'un agent (lié aux langues de sortie), **D** = instruction d'agent / technique (hors périmètre), **E** = déjà externalisé.

### A. Interface

| Source | Constat | Action lot 1 |
| --- | --- | --- |
| `office/media/i18n.js` | ~670 clés × 4 langues (EN/FR/ES/DE) | Extraire en `locales/ui/*.json` |
| `office/extension.cjs` | ~160 `t(...)`, les 75 appels d'UI (`showInformationMessage`, `showQuickPick`, `showInputBox`…) passent par `t()` : **déjà propre** | Aucun changement de texte. Exceptions : `extension.cjs:2166` `showErrorMessage('EGM Office : ' + message)` (préfixe en dur, ponctuation française) → nouvelle clé ; `LANGUAGES` (l. 595-600) = libellés natifs + nom anglais envoyé à l'agent → `_meta.json` |
| `office/media/panel.js` | ~140 `t(...)`, `data-i18n*` dans `office.html` | Aucun texte en dur notable. Restent : `Intl.DisplayNames` pour les noms de langue (OK), `EGM Office — ${action}` (l. 3026, nom propre + tiret : OK) |
| `office/media/office.html` | `<title>EGM Office`, `<h2>Goldfish` : noms propres | Rien (ne pas traduire) |
| `office/transcript.cjs`, `office/notify.cjs` | 33 + 4 `t(...)` | Déjà propres ; `transcript.cjs:163` retombe sur `event.label` si la clé `stage.N` manque |
| `office/package.json` | `category: "EGM Office"` en dur (nom propre) ; le reste via `%…%` | Rien |
| `office/package.nls*.json` | 52 clés × 4 langues, natif VS Code | **E** : conservé tel quel |
| `office/media/demo.js` | Scénario complet en `fr` et `en` (~60 lignes accentuées), autres langues → anglais | Lot 1b : catalogue `demo.*`, + es/de à produire |
| `office/media/skills/README.md`, `office/media/themes/*.md`, `office/extension-page.md` | Documentation, bilingue FR/EN pour la page | Hors périmètre |
| `office/engine/engine.ts:681` | `label: 'Étape N — …'` en **français en dur** (événement `stage`) | Repli uniquement (le panneau utilise `t('stage.N')`) : supprimer ou rendre neutre |
| `office/engine/protocol.ts:516` `STAGES` | Noms d'étapes 5-9 en français | Alimente le repli ci-dessus ; à supprimer une fois le repli retiré (vérifier `protocol.test.ts`) |
| Messages d'erreur (`update.cjs`, `notify.cjs`, `extension.cjs:1662/1685`, `engine.ts`) | `throw new Error('…')` anglais, `detail` d'événement `lead.error` (sortie brute du CLI) | Techniques / journaux : ne pas traduire. Seul le message affiché à l'utilisateur via `showErrorMessage` compte (cas ci-dessus) |

### B. Documents générés

| Source | Constat | Action |
| --- | --- | --- |
| `office/engine/opinion.ts` `WORDS` (l. 25-80) | 6 langues de sortie : English, French, Spanish, German, Italian, Portuguese ; 20 champs dont `fields[]` | Lot 1b → `locales/documents/*.json` ; clé de langue = nom anglais (`French`…) comme `egmOffice.language` |
| `office/engine/helper.ts` (prompt de l'assistant « Willy ») | Prompt anglais ; une phrase cite `« vous »`/`« usted »` comme exemples de vouvoiement | D : hors périmètre ; ne pas traduire |

### C. Vocabulaires d'analyse de la sortie des agents (couplés aux langues de sortie)

Ces listes **ne sont pas affichées** mais permettent de *lire* un document écrit dans la langue choisie. Ajouter une langue de sortie sans les compléter dégrade le comportement en silence (pas d'erreur). À centraliser dans `locales/documents/<langue>.json` ou un fichier `vocabulary` par langue :

| Source | Contenu |
| --- | --- |
| `office/media/markdown.js:179-183, 366` | `ANSWER_HEADINGS`, libellés de réponse (« Votre choix », « Pourquoi »…), `NOTE_HEADINGS` : déjà 6 langues en dur. **Doublon avec `opinion.ts` `answerWords`** : source unique à créer |
| `office/next.cjs:23` | `RESOLVED` : « resolved \| résolue? \| resuelt[oa] \| gelöst \| geklärt \| erledigt » (**sans it/pt**) |
| `office/engine/protocol.ts:484, 509-510, 527` | `NONE` (aucun constat…), `severity \| sévérité \| gravité`, `stage \| étape \| etape` : **FR/EN seulement** (pas de es/de/it/pt) |
| Autres regex à auditer au lot 1 | `grep -nE "bloqu\|major\|mineur" office -r` (sévérités, `blocker`/`major`/`nit`), marqueurs de fin de tour (`protocol.ts:390`, `EGM-OFFICE: DONE`, **à ne pas traduire** : protocole) |

⇒ Constat important : le support « 6 langues de sortie » est **incohérent** aujourd'hui (opinion/markdown = 6, `next.cjs` = 4, `protocol.ts` = 2). Le plan doit définir un jeu de langues de sortie officiel et un test qui échoue si un vocabulaire manque pour l'une d'elles.

### D. Installateur Python (`egm_copilot/`)

- `__main__.py` : 21 `print`/erreurs, anglais ; `office.py` 3, `prereqs.py` (`detail`/`help`), anglais.
- `upstream.py` : **français** en dur (rapport de mise à jour amont, descriptions des fichiers surveillés, message « EGM est à jour… ») : outil de mainteneur, **hors périmètre** (ne pas traduire, mais ne pas mélanger FR/EN dans le même fichier si lot 4).
- `LANGUAGE_POLICY` (`__main__.py:36`) : instruction injectée dans l'agent, hors périmètre.

### E. Déjà externalisé

`office/package.nls*.json` (manifeste). Rien d'autre.

### Synthèse chiffrée

| Catalogue cible | Contenu | Volume |
| --- | --- | --- |
| `locales/ui/{en,fr,es,de}.json` | `i18n.js` + 1-2 clés nouvelles (`ext.error…`) | ~670 clés |
| `locales/ui/demo` (ou clés `demo.*`) | `demo.js` | ~30 chaînes + 2-4 listes d'options, FR/EN existants, ES/DE à créer |
| `locales/documents/{English,French,Spanish,German,Italian,Portuguese}.json` | `opinion.ts` `WORDS` + vocabulaires de la section C | ~20 champs + ~40 termes d'analyse |
| `_meta.json` | langues d'interface et de sortie, libellés natifs | ~10 entrées |

## Contraintes

1. **CSP de la webview** : `default-src 'none'; script-src 'nonce-…'` (cf. `html()` dans `extension.cjs`). Le panneau **ne peut pas faire `fetch`** sur des fichiers de langue. Les catalogues doivent être lus par l'extension (Node) puis transmis au panneau (message `postMessage`, ou injection dans le HTML sous forme de JSON dans un `<script type="application/json" nonce=…>`). Ne pas assouplir la CSP.
2. **Un seul moteur de traduction** pour l'extension et le panneau (aujourd'hui un fichier UMD). Le conserver, mais sans les données.
3. **Pas de dépendance npm** nouvelle (l'extension est en CommonJS simple, sans bundler ; vérifier `office/package.json` avant toute idée de lib ICU/gettext). Aucun build à ajouter.
4. **Format traducteur-friendly** : JSON plat `clé → texte` UTF-8 (une clé par ligne, diffs lisibles). Pas de JS exécutable dans les fichiers de langue. Les commentaires de regroupement actuels (`// Actions`, `// Extension: notifications`…) sont perdus en JSON : les remplacer par la convention de préfixes de clés déjà en place (`action.*`, `ext.*`, `html.*`, `p.*`…), et fournir le contexte aux traducteurs via un fichier de métadonnées (voir « Livrables »).
5. **Anglais = source de vérité** (`en.json`), repli pour toute clé absente, puis la clé elle-même (comportement actuel à conserver).
6. **Placeholders `{nom}` et pluriels `_one`/`_other` conservés** tels quels ; un traducteur ne doit jamais renommer un placeholder (validé par test).
7. **Pluriels** : `Intl.PluralRules` ne donne que `one`/`other` aujourd'hui. Pour des langues ayant plus de formes (ru, ar, pl…), prévoir l'extension `zero/two/few/many` dans `plural()` (repli sur `other`).
8. **Paquet VSIX / release** : vérifier que les nouveaux fichiers `office/media/locales/*.json` sont bien embarqués (`.github/workflows/release.yml`, `tests/test_release.py`, `MANIFEST.in` si l'installateur Python les copie).
9. **Rétrocompatibilité** : `egmOffice.uiLanguage`, `auto` suivant la langue de VS Code, et le comportement de `resolveLanguage` ne changent pas. Les clés existantes ne sont pas renommées.
10. **Locales régionales** : décider si `pt-BR` ≠ `pt`. Par défaut, ne gérer que la langue de base (comportement actuel de `resolveLanguage`), documenter l'extension possible.
11. **Réglage `uiLanguage`** : l'`enum` de `package.json` est statique (limite VS Code). Ajouter une langue implique donc d'éditer `package.json` + `package.nls.<lang>.json`. À automatiser par un test de cohérence plutôt que par génération.
12. Respecter les conventions du dépôt : commentaires rares, tests dans l'existant, CHANGELOG à jour, commits avec trailer `Co-authored-by`.

## Conception cible

```
office/media/locales/
  en.json          # source de vérité
  fr.json
  es.json
  de.json
  _meta.json       # nom natif de chaque langue + locale BCP 47 (ex. { "fr": { "name": "Français", "locale": "fr-FR" } })
office/media/i18n.js   # moteur seul : resolveLanguage / translate / plural / translator, catalogues injectés
```

- `i18n.js` n'embarque plus `STRINGS` : il expose `createI18n(catalogs, meta)` (ou `setCatalogs`). `LANGUAGES` et `LOCALES` sont dérivés de `_meta.json` : plus de liste en dur.
- Côté extension : lecture synchrone des `locales/*.json` au démarrage (`fs.readdirSync`), validation minimale (JSON valide, objet de chaînes), tolérance aux fichiers invalides (log + ignorer la langue, jamais de plantage).
- Côté webview : catalogue **de la langue active + `en`** seulement, envoyés par message (évite d'embarquer tous les catalogues) ; le changement de langue (message `lang` existant) envoie le nouveau catalogue.
- `panel.js` : `window.EGMI18n.LANGUAGES` (ligne ~2317) lu depuis les métadonnées reçues ; `Intl.DisplayNames` reste utilisé pour les noms.
- Installateur Python : même principe, `egm_copilot/locales/<lang>.json` + petite fonction `t(key, **vars)` ; langue via option `--lang` / variables `LC_ALL`/`LANG`, repli anglais. **Lot optionnel**, voir plus bas.

## Plan par lots (chaque lot = une PR, tests verts)

### Lot 0 — Inventaire : **fait** (résultats dans la section « Inventaire des textes » ci-dessus)

### Lot 1b — Textes des documents générés et démo
1. `opinion.ts` : sortir `WORDS` vers `locales/documents/<langue>.json` (même clés que l'interface `Words`, `fields` en tableau). Conserver `answerWords` (dérivé de tous les catalogues chargés) : le test de `markdown.js` qui relit la réponse doit continuer à passer pour **chaque** langue. Contrainte : `opinion.ts` s'exécute côté Node, lecture directe des fichiers possible (pas de CSP).
2. `demo.js` : le script est chargé dans la webview (CSP) : transmettre le catalogue de démo par le même canal que l'interface (`locales/ui/demo.<lang>.json` ou clés `demo.*`). Prévoir un repli sur l'anglais comme aujourd'hui.
3. Test : toute langue de sortie déclarée a toutes les clés de `Words` ; langue inconnue → anglais.
4. Les langues de sortie sont indépendantes des langues d'interface : `extension.cjs` `LANGUAGES` lu depuis `_meta.json` (libellé natif + nom anglais pour l'agent).

### Lot 1 — Extraction mécanique d'Office (non-régression stricte)
1. Écrire un script jetable (non commité) qui charge `i18n.js`, et écrit `locales/<lang>.json` à partir de `STRINGS` (ordre des clés conservé, indentation 2 espaces, `ensure_ascii` désactivé, saut de ligne final).
2. Conserver les commentaires de regroupement : les consigner dans `office/media/locales/README.md` (liste des préfixes de clés et leur signification) pour le traducteur.
3. Réécrire `i18n.js` en moteur sans données ; adapter `extension.cjs` (chargement, `uiLanguage()`, `tr()`) et `panel.js` (réception du catalogue, `t` initial en anglais jusqu'à réception).
4. Mettre à jour `i18n.test.ts` : lire les JSON (mêmes assertions : clés identiques, placeholders, clés utilisées, pluriels). Ajouter : JSON valide, valeurs de type chaîne, aucune clé orpheline hors `en`.
5. Test de non-régression : comparer, avant/après, `translate(lang, key)` pour toutes les clés × langues (script ponctuel, résultat identique à 100 %).
6. Vérifier le packaging (contrainte 8).

### Lot 2 — Détection automatique des langues
1. `LANGUAGES`/`LOCALES` dérivés de `locales/_meta.json` ; `resolveLanguage` inchangé fonctionnellement.
2. Test de cohérence : chaque langue de `locales/` figure dans l'`enum` de `egmOffice.uiLanguage` (+ libellé), possède un `package.nls.<lang>.json` aux mêmes clés que `package.nls.json`, et inversement.
3. Documenter dans `locales/README.md` la procédure « ajouter une langue » (copier `en.json`, traduire, déclarer dans `_meta.json`, `package.json`, `package.nls.<lang>.json`).

### Lot 3 — Outillage traducteur
1. Commande de vérification `node office/dev/check-locales.cjs` (ou test `node:test` existant) : clés manquantes/en trop, placeholders incohérents, pluriels incomplets, valeurs vides ou identiques à l'anglais (avertissement seulement).
2. Gabarit de livraison : `office/media/locales/README.md` à destination du traducteur (ne pas modifier les `{placeholders}`, conserver `_one`/`_other`, longueur des libellés de boutons, balises HTML autorisées dans les valeurs — à inventorier : certaines clés contiennent du HTML comme `<ul>…`, à lister explicitement).
3. Option : mode « langue partielle » — une langue incomplète est acceptée et se replie sur l'anglais clé par clé (déjà le comportement de `translate`), avec avertissement dans le test au lieu d'un échec ; décider du seuil de complétude requis pour la publier dans l'enum.

### Lot 4 (optionnel) — Messages de l'installateur Python
1. Inventorier les messages (`__main__.py`, `office.py`, `upstream.py`, `prereqs.py`) ; ne **pas** traduire les sorties `--json`, les messages d'erreur destinés aux logs/CI ni `LANGUAGE_POLICY`.
2. `egm_copilot/locales/*.json` + `t()`, détection via `--lang`/environnement, repli anglais ; ajouter `package_data`/`MANIFEST.in`.
3. Tests dans `tests/test_install.py` : sortie en anglais par défaut inchangée (les tests existants vérifient des chaînes anglaises), une langue de test.
4. À ne faire que si le besoin est réel : le public de l'installateur est plus technique et la sortie est parfois analysée.

## Effort estimé

| Lot | Effort (agent) | Risque |
| --- | --- | --- |
| 0 — Inventaire | fait | — |
| 1b — Documents générés (`opinion.ts`) et démo | 0,5 j | Moyen : relecture des réponses (`answerWords`), transport CSP pour la démo |
| 1 — Extraction + moteur + transport CSP | 0,5 à 1 j | Moyen : transport du catalogue vers la webview, initialisation avant réception (flash de clés), packaging |
| 2 — Langues auto-détectées + tests de cohérence | 0,25 j | Faible |
| 3 — Outillage et gabarit traducteur | 0,25 à 0,5 j | Faible |
| 4 — Installateur Python (optionnel) | 0,5 j | Moyen (compatibilité des sorties testées) |
| **Total** | **~1 à 2 j** (1,5 à 2,5 j avec le lot 4) | |

Coût hors développement : une nouvelle langue ≈ 670 chaînes d'interface + ~20 de documents générés + démo (~ 4 000 mots) + 52 clés de manifeste, à confier au traducteur, puis relecture en situation (panneau, notifications).

## Critères d'acceptation

- Aucune table de textes par langue ne reste dans le code (`i18n.js`, `opinion.ts`, `demo.js`, `extension.cjs`) ; `office/media/i18n.js` ne contient plus aucun texte d'interface ; `grep` sur les valeurs anglaises dans le code JS ne renvoie rien d'autre que les langues dans `locales/`.
- Comportement identique avant/après pour `en`, `fr`, `es`, `de` (test de non-régression du lot 1).
- Ajouter une langue de test (ex. `it`) ne demande **aucune** modification de JS, uniquement `locales/it.json`, `_meta.json`, `package.json` et `package.nls.it.json` ; les tests de cohérence échouent si l'un manque.
- La CSP de la webview est inchangée et le panneau s'affiche dans la langue choisie, y compris après changement de `egmOffice.uiLanguage` à chaud.
- Les tests (`office` : `node --test`/`npm test` selon `package.json` ; Python : `python -m unittest` / `pytest tests`) passent ; `CHANGELOG.md` et `office/README.md` à jour.

## Questions ouvertes à trancher avant de lancer

1. Faut-il aussi traduire l'installateur Python (lot 4) ou seulement EGM Office ?
2. Format JSON plat suffisant, ou un format d'échange traducteur (XLIFF / PO / CSV) est-il attendu ? Si oui, ajouter un export/import JSON ⇄ format choisi (+0,5 j).
3. Seuil de complétude minimal pour publier une langue ?
4. Langues cibles prévues (pour valider les pluriels et les langues RTL, qui demanderaient un travail CSS supplémentaire hors de ce plan) ?
