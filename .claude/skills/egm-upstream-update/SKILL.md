---
name: egm-upstream-update
description: >-
  Met à jour ce dépôt (egm-vscode-copilot) vers une nouvelle version d'EGM
  (google/elephant-goldfish-model) : compare la révision épinglée à l'amont,
  adapte l'installateur, le guide d'adaptation et EGM Office, vérifie, puis
  prépare une branche et une PR. À utiliser quand on demande de mettre à jour EGM,
  de suivre l'amont ou de traiter l'issue « EGM amont : … disponible ».
---

# Mise à jour depuis EGM amont

Objectif : faire passer la révision EGM épinglée (`REVISION` dans
`egm_copilot/__main__.py`) à une nouvelle version de Google, sans casser
l'installation classique ni EGM Office. Ne jamais modifier les fichiers EGM
eux-mêmes : l'adaptateur les copie tels quels.

## 1. Préparer

- Partir de `main` à jour, arbre de travail propre, sur une branche
  `chore/egm-<version>` (par exemple `chore/egm-v0.3.0`).
- Cible par défaut : le dernier tag `vX.Y.Z` de l'amont. Ne viser `main` de
  l'amont (`--target head`) ou un commit précis que si la personne le demande.

## 2. Comparer

```bash
python -m egm_copilot.upstream --target latest --output egm-upstream-report.md
```

- Code 0 : déjà à jour, s'arrêter et le dire.
- Code 10 : lire le rapport (ne pas le commiter). Il liste :
  - **Skills nouveaux / absents** par rapport à `SKILLS` ;
  - **Personas nouveaux / absents** par rapport à `REVIEWERS` (+ `synthesizer.md`) ;
  - **Normes de documents** modifiées ;
  - **Fichiers surveillés** : ceux dont dépendent le guide d'adaptation
    (`adapter_guide()` et `LANGUAGE_POLICY` dans `__main__.py`) et EGM Office ;
  - **EGM Office** (si `office/` existe) : workflows amont absents des actions.

Pour lire un changement : cloner l'amont dans un dossier temporaire et lancer
`git diff <REVISION> <cible> -- <fichier>`, ou ouvrir
`https://github.com/google/elephant-goldfish-model/compare/<REVISION>...<cible>`.

## 3. Adapter

Traiter chaque point du rapport, puis seulement ce qui en découle :

| Constat | Action |
| --- | --- |
| Skill nouveau | L'ajouter à `SKILLS` s'il convient à VS Code (pas de travailleur qui écrit). Dans EGM Office : l'ajouter à `ACTIONS` dans `office/extension.cjs` (libellé et description en français). |
| Skill ou persona absent (bloquant) | Le retirer de `SKILLS` / `REVIEWERS` ou suivre son renommage ; adapter `office/media/scene.js` (`ORDER`), `sprites.js` (`LENS_COLORS`) et `panel.js` (`LENS`). |
| Persona nouveau | L'ajouter à `REVIEWERS` (`"egm-<nom>": "<fichier>.md"`) ; dans EGM Office, lui donner un poste, une couleur et un libellé (8 postes aujourd'hui : en ajouter si besoin). |
| `resources/execution_instructions.md`, `docs/harnesses.md`, `docs/copilot.md` | Relire `adapter_guide()` : délégation directe, profils en lecture seule, validations, langue. Mettre à jour le texte si une règle amont change. |
| `agents/synthesizer.md`, `skills/egm-review` ou `skills/egm-brainstorm` | Relire `office/engine/protocol.ts` (`officeGuide`) : nombre de lentilles, format des rapports, validations à traduire. |
| Tableau des lentilles de `skills/egm-brainstorm` (angle de chaque persona en `Mode: BRAINSTORM`) | Mettre à jour la correspondance persona → angle à deux endroits : la consigne de `officeGuide` (`office/engine/protocol.ts`) et les libellés `lens.bs.*` de `office/media/locales/ui/*.json`, en français et en anglais (panneau et export du journal). Une persona sans angle propre en brainstorm n'a pas de `lens.bs.*`. |
| Normes de documents | En général rien à faire ; le signaler dans la PR. |

Icônes : recopier `skills/<skill>/assets/icon.svg` de la cible dans
`office/media/skills/<workflow>.svg` pour chaque action (icône d'un skill ajouté comprise).

Puis mettre à jour l'épinglage :

- `REVISION` dans `egm_copilot/__main__.py` : SHA complet du commit (pour un tag
  annoté, le commit pointé, pas l'objet tag) ;
- `GUIDE.md` (guide détaillé), section « Version, Mise À Jour Et Suppression » : SHA et tag ;
- `GUIDE.md`, lien vers `docs/copilot.md` : même SHA ;
- `GUIDE.en.md` : les mêmes, en anglais (« Version, Updates, and Removal »).

## 4. Vérifier

```bash
python -m unittest discover -s tests
node --test "office/engine/*.test.ts"            # si office/ existe (Node 22.18+)
python -m egm_copilot.upstream --target latest   # doit afficher « EGM est à jour »
```

Installer dans un projet temporaire et vérifier les fichiers générés :

```bash
python -m egm_copilot install --scope project --project <dossier-temporaire>
python -m egm_copilot status --scope project --project <dossier-temporaire>
```

Un essai réel d'EGM (agent `egm` dans VS Code, ou EGM Office :
`node office/engine/cli.ts --project <dossier> --workflow egm-review --args "…"`)
consomme des requêtes Copilot : le proposer, ne pas le lancer sans accord.

## 5. Livrer

- Un commit par sujet (épinglage, adaptations éventuelles), message en anglais
  à l'impératif, sur la branche `chore/egm-<version>`.
- Pousser et ouvrir la PR seulement avec l'accord de la personne. Corps de PR :
  version cible, résumé du rapport, adaptations faites, vérifications et ce qui
  n'a pas été testé.
- Fermer l'issue « EGM amont : … disponible » correspondante une fois la PR
  fusionnée (pas avant).
