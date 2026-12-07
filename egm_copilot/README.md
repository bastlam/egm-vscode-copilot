# egm_copilot : l'installateur

Paquet Python (3.10+, bibliothèque standard seulement) qui installe EGM pour GitHub Copilot
dans VS Code, et en option l'extension EGM Office. Conception :
[docs/designs/egm-copilot-adaptateur.md](../docs/designs/egm-copilot-adaptateur.md).

| Fichier | Rôle |
| --- | --- |
| [`__main__.py`](__main__.py) | CLI `install` / `uninstall` / `status` / `doctor`. Épinglage (`UPSTREAM`, `REVISION`), listes `SKILLS` et `REVIEWERS`, guide `VSCODE.md` (`adapter_guide()`, `LANGUAGE_POLICY`, `OFFICE_DELEGATION`), skill `egm-office` (`OFFICE_SKILL`), génération des fichiers (`build_files()`), manifeste et écriture sûre. |
| [`office.py`](office.py) | VSIX d'EGM Office construit en Python, installation par `code`, réglage `egmOffice.engine`. |
| [`prereqs.py`](prereqs.py) | Recherche et vérification de `code`, `copilot`, `claude`, `codex` ; correctifs proposés. |
| [`upstream.py`](upstream.py) | Comparaison de `REVISION` avec l'amont et rapport (code 10 si mise à jour). |
| [`__init__.py`](__init__.py) | `__version__`, identique à `pyproject.toml` et `office/package.json`. |

Invariants :

- Les fichiers EGM sont copiés sans modification dans `egm-copilot/runtime/` ; toute
  adaptation va dans les fichiers générés.
- Un fichier géré modifié, ou un fichier non géré à la même place, arrête l'installation et
  la désinstallation sans rien changer (`check_managed()`).
- `SKILLS` et `REVIEWERS` doivent correspondre à l'amont : `upstream.py` signale tout écart ;
  la mise à jour suit la skill `.claude/skills/egm-upstream-update`.
- Les relecteurs générés n'ont que `read` et `search`.

Tests : `python -m unittest discover -s tests` (depuis la racine du dépôt).
