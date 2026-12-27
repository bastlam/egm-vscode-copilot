---
name: egm-release
description: >-
  Publie une nouvelle version de ce dépôt (egm-vscode-copilot) : numéros de version,
  CHANGELOG, PR de release, tag, workflow Release, vérification des fichiers publiés
  et de leur attestation. À utiliser seulement quand la personne demande une release
  (« nouvelle release », « publie la version X »).
---

# Publier une release

Une release ne se fait que sur demande explicite. Elle publie, depuis un tag `vX.Y.Z`,
l'archive avec EGM embarqué, le VSIX d'EGM Office (qui embarque l'installateur et EGM
pour une installation hors ligne), `install-egm.ps1`, `install-egm.sh` et `SHA256SUMS`
(workflow [`release.yml`](../../../.github/workflows/release.yml)).

## 1. Vérifier avant

- `main` à jour, arbre propre, CI verte sur `main`.
- Le CHANGELOG a une section `## Non publié` (une seule : les fusions de PR en créent
  parfois deux, les regrouper) avec `### EGM Office` et/ou les autres sous-sections.
- Le code est propre (pas de reste de débogage), et les docs suivent les changements de
  la section « Non publié » :
  - guides `GUIDE.md` et `GUIDE.en.md` ;
  - `README.md` et `README.en.md` ;
  - docs de conception `docs/designs/egm-office.md` et `docs/designs/egm-copilot-adaptateur.md` ;
  - aide du panneau dans `office/media/locales/ui/*.json` (`html.helpBody`), en français et en anglais.
  Corriger dans un commit à part (« Docs: … ») sur la branche de release.
- Choisir le numéro : mineur (`0.X.0`) pour des nouveautés, correctif (`0.X.Y`) sinon.
  Le paquet Python et l'extension portent le même numéro.

## 2. Préparer (branche `release/vX.Y.Z`)

Modifier, sans changer les fins de ligne (fichiers en CRLF : script Python qui normalise,
vérifie que chaque motif est unique, puis remet CRLF) :

| Fichier | Changement |
| --- | --- |
| `egm_copilot/__init__.py` | `__version__ = "X.Y.Z"` |
| `pyproject.toml` | `version = "X.Y.Z"` |
| `office/package.json` | `"version": "X.Y.Z",` |
| `docs/designs/egm-copilot-adaptateur.md` | `(version X.Y.Z,` et la date du statut |
| `docs/designs/egm-office.md` | `(extension X.Y.Z)` et la date du statut |
| `CHANGELOG.md` | `## Non publié` → `## X.Y.Z — AAAA-MM-JJ` ; `### EGM Office` → `### EGM Office (extension X.Y.Z)` |

Puis :

```bash
python -m unittest discover -s tests
npm --prefix office test
```

Commit « Version X.Y.Z » (message en anglais, avec la ligne Co-Authored-By de la session).

## 3. PR, tests, fusion

```bash
git push -u origin release/vX.Y.Z
gh pr create --base main --title "Version X.Y.Z" --body-file <corps>
gh pr checks <N> --watch
gh pr merge <N> --merge
git checkout main && git pull
```

Corps de PR en français : les entrées du CHANGELOG résumées, les fichiers de version, et ce
qui a été corrigé dans les docs. La surveillance des tests est permise ici (exception à la
règle « pas de surveillance de la CI »). Le dépôt n'autorise pas la fusion automatique.

## 4. Tag et workflow

```bash
git tag -a vX.Y.Z -m "Version X.Y.Z"
git push origin vX.Y.Z
gh run list --workflow release.yml --limit 1     # identifiant du run
gh run watch <id> --exit-status
```

## 5. Vérifier la release

```bash
gh release view vX.Y.Z --json assets -q '.assets[] | "\(.name) \(.size)"'
gh release download vX.Y.Z -p "egm-office-X.Y.Z.vsix" -D <dossier-vide-du-scratchpad>
gh attestation verify <dossier>/egm-office-X.Y.Z.vsix --repo bastlam/egm-vscode-copilot
```

- 5 fichiers attendus : `egm-office-X.Y.Z.vsix` (environ 0,65 Mo),
  `egm-vscode-copilot-X.Y.Z.zip`, `install-egm.ps1`, `install-egm.sh`, `SHA256SUMS`.
- Le VSIX doit contenir `extension/installer/egm_copilot/__main__.py` et
  `extension/installer/egm-upstream/.egm-revision` (installation d'EGM hors ligne).

## 6. Après

- Résumer en français : numéro, PR, tag, workflow, fichiers, attestation.
- Proposer la suppression de la branche `release/vX.Y.Z` (locale et distante) ; ne la
  supprimer qu'après un oui.
- Les extensions installées proposent la mise à jour d'elles-mêmes (vérification
  quotidienne) : rien à faire.
