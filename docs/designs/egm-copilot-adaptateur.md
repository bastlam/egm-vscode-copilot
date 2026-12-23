# EGM pour GitHub Copilot : l'adaptateur et l'installateur

**Statut :** à jour du code (version 0.57.1, EGM amont `v0.2.0` à `95a088f`), 23 décembre 2026.
**Portée :** le paquet Python [`egm_copilot/`](../../egm_copilot/), les scripts
[`install.ps1`](../../install.ps1) / [`install.sh`](../../install.sh), la release
([`release/`](../../release/)) et le suivi de l'amont. EGM Office (l'extension) est décrit
dans [egm-office.md](egm-office.md).

## 1. Objectif et invariants

Faire tourner l'[Elephant-Goldfish Model](https://github.com/google/elephant-goldfish-model)
(EGM) dans VS Code avec GitHub Copilot, sans modifier EGM :

- **Les fichiers EGM sont copiés tels quels** dans un runtime installé. L'adaptation vit dans
  des fichiers générés à côté (guide `VSCODE.md`, skills et agents d'entrée), jamais dans les
  fichiers amont.
- **Révision épinglée** : un SHA complet de l'amont ([`REVISION`](../../egm_copilot/__main__.py)),
  jamais une branche.
- **Emplacements natifs de VS Code** : `.github/skills`, `.github/agents` (portée projet) ou
  `~/.copilot/skills`, `~/.copilot/agents` (portée utilisateur). Pas d'extension requise
  pour le mode classique.
- **Rien n'est écrasé en silence** : un fichier géré modifié à la main, ou un fichier non
  géré à la même place, arrête l'installation sans rien changer.
- **Les relecteurs (goldfish) sont en lecture seule** et partent d'un contexte neuf ; une
  relecture faite dans la conversation principale n'est pas une relecture goldfish.
- **Langue** : le français (ou toute langue demandée) est pris en charge de bout en bout,
  malgré les consignes « English only » de l'amont ([`LANGUAGE_POLICY`](../../egm_copilot/__main__.py)).

## 2. Ce qui est installé

[`locations()`](../../egm_copilot/__main__.py) choisit trois dossiers selon `--scope` :

| Portée | Runtime et manifeste | Skills | Agents |
| --- | --- | --- | --- |
| `project` (défaut) | `<projet>/.github/egm-copilot/` | `<projet>/.github/skills/` | `<projet>/.github/agents/` |
| `user` | `~/.copilot/egm-copilot/` | `~/.copilot/skills/` | `~/.copilot/agents/` (ou `--vscode-prompts-dir`) |

[`build_files()`](../../egm_copilot/__main__.py) calcule l'ensemble des fichiers :

- **Runtime** `egm-copilot/runtime/` : copie de `RUNTIME_DIRS` (`skills`, `agents`,
  `resources`, `docs`, `assets`, `com.github.copilot`) et `RUNTIME_FILES` (`LICENSE`,
  `README.md`, `plugin.json`). La source doit contenir les `SKILLS`, les personas de
  `REVIEWERS`, `agents/synthesizer.md` et `resources/document_standards` ; les liens
  symboliques sont refusés.
- **Guide d'adaptation** `runtime/VSCODE.md`, produit par
  [`adapter_guide()`](../../egm_copilot/__main__.py) : racine du paquet (EGM_ROOT),
  délégation native vers les profils de relecteurs, validations humaines (une question en
  clair quand aucun outil de question n'existe), limites (pas d'isolation du système de
  fichiers), politique de langue. Identique avec ou sans `--with-office` : EGM Office n'a pas
  d'outil pour le chat (depuis 0.37.0).
- **Skills d'entrée** `skills/<egm-*>/SKILL.md`, un par entrée de `SKILLS` (8 : brainstorm,
  draft, lite, review, review-loop, resolve, bootstrap, drift-report), avec
  `disable-model-invocation: true` : ils renvoient au guide puis au `SKILL.md` canonique du
  runtime. Les liens sont relatifs au projet en portée projet, absolus en portée utilisateur
  ([`reference()`](../../egm_copilot/__main__.py)).
- **Agent `egm`** `agents/egm.agent.md` (l'éléphant) : outils `read, search, edit, agent`
  modèle facultatif (`--elephant-model`).
- **Huit relecteurs** `agents/egm-<lentille>.agent.md` (`REVIEWERS`) : outils `read, search`,
  `user-invocable: false`, modèle facultatif (`--goldfish-model`), consignes de lecture
  seule et de contexte minimal.
- **Rien de plus avec `--with-office`** : l'option installe l'extension EGM Office (§4) sans
  ajouter de skill ni d'agent. Le skill `egm-office` des versions antérieures à 0.37.0 n'est
  plus produit : comme tout fichier géré qui ne l'est plus, la mise à jour le retire (§3 ;
  voir [egm-office.md](egm-office.md), §6).
- **Manifeste** `egm-copilot/manifest.json` : `schema: 1`, `package: egm-copilot`,
  `version`, `upstream`, `revision`, `office`, `office_engine`, modèles, dossiers et SHA-256
  de chaque fichier géré.

## 3. Cycle de vie

Entrée : [`main()`](../../egm_copilot/__main__.py), commandes `install`, `uninstall`,
`status`, `doctor`.

- **Source d'EGM**, par ordre de priorité : `--source` (copie locale, révision notée
  `local-unverified`) ; EGM embarqué dans l'archive de release s'il correspond exactement à
  la révision ([`bundled_source()`](../../egm_copilot/__main__.py), marqueur
  `egm-upstream/.egm-revision`) ; sinon clonage superficiel du SHA avec Git
  ([`fetch_source()`](../../egm_copilot/__main__.py), qui vérifie le SHA obtenu).
- **Installation et mise à jour** ([`install()`](../../egm_copilot/__main__.py)) :
  [`check_managed()`](../../egm_copilot/__main__.py) compare chaque destination au
  manifeste précédent ; [`apply_files()`](../../egm_copilot/__main__.py) écrit par fichiers
  temporaires et restaure l'état d'avant en cas d'erreur ; les fichiers gérés qui ne sont
  plus produits sont retirés. Les modèles et le moteur d'EGM Office absents de la ligne de
  commande sont repris du manifeste.
- **Mode interactif** : `install` seul dans un terminal
  ([`interactive()`](../../egm_copilot/__main__.py)) demande la portée, le projet,
  EGM Office et son moteur, les modèles, puis affiche un résumé à confirmer.
- **Désinstallation** ([`uninstall()`](../../egm_copilot/__main__.py)) : refuse si un
  fichier géré a été modifié, retire les fichiers et les dossiers devenus vides dans les
  limites du manifeste.
- **`.gitignore` du projet** ([`update_gitignore()`](../../egm_copilot/__main__.py)) : en
  portée projet et dans un dépôt git, `install` ajoute (ou rafraîchit) un bloc balisé
  `# >>> EGM (egm-copilot)` … `# <<< EGM (egm-copilot)` excluant `.egm-office/`,
  `.github/egm-copilot/`, `.github/agents/egm*.agent.md` et `.github/skills/egm-*/` ;
  `uninstall` le retire. `.egm-office/` n'y est pas mis quand `.egm-office/.gitignore` commence par
  `# egm-office: shared` (partage choisi dans EGM Office). Le reste du fichier et ses fins de ligne sont conservés ;
  `copilot-instructions.md`, propre au projet, n'est jamais exclu.
- **État** : `status` affiche le manifeste et vérifie que chaque fichier géré est présent et
  intact ; avec `--with-office`, compare la version installée de l'extension à celle du dépôt.
- **Prérequis** ([`prereqs.py`](../../egm_copilot/prereqs.py)) : `doctor` et `install`
  vérifient la ligne de commande `code` et, avec EGM Office, la CLI du moteur choisi
  (`copilot`, `claude` ou `codex`). Les correctifs proposés (winget, brew, snap, ajout au
  PATH utilisateur) ne s'appliquent qu'avec accord (`--yes` pour tout accepter, `--no-fix`
  pour seulement signaler).

## 4. EGM Office côté installateur

[`office.py`](../../egm_copilot/office.py) :

- [`build_vsix()`](../../egm_copilot/office.py) construit le VSIX en Python à partir de
  [`office/`](../../office/) (zip et manifeste OPC), sans npm ni compilation ; les tests, le
  dossier `dev/`, la CLI de développement et les faux moteurs sont exclus (`EXCLUDED`).
  Avec `upstream` (EGM à la révision épinglée), il y ajoute l'installateur
  (`installer/egm_copilot/`) et la part d'EGM que l'installation copie (`installer/egm-upstream/`,
  `RUNTIME_DIRS` et `RUNTIME_FILES`, marqueur `.egm-revision`), via `installer_files()` :
  l'extension installe alors EGM dans un projet sans rien télécharger. `install_office()` le
  fait depuis une archive de release (`bundled_source()`).
- [`install_office()`](../../egm_copilot/office.py) installe ce VSIX avec
  `code --install-extension --force` et signale une CLI de moteur absente ;
  `uninstall_office()` et `office_status()` passent aussi par `code`.
- `--office-engine` écrit le réglage `egmOffice.engine` dans `.vscode/settings.json` (portée
  projet) ou dans les réglages utilisateur de VS Code
  ([`set_setting()`](../../egm_copilot/office.py), qui préserve les commentaires JSONC).

## 5. Scripts et release

- [`install.ps1`](../../install.ps1) et [`install.sh`](../../install.sh) cherchent Python
  3.10+ (`EGM_PYTHON` pour l'imposer) et lancent `python -m egm_copilot install` (ou la
  commande de `EGM_COMMAND`) avec les paramètres reçus.
- [`release/build_release.py`](../../release/build_release.py) produit, pour un tag `v*`
  ([workflow Release](../../.github/workflows/release.yml)) :
  - `egm-vscode-copilot-<version>.zip` : l'installateur, les sources d'EGM Office et EGM à
    la révision épinglée (`egm-upstream/`), avec des dates fixes (archive reproductible) ;
  - `egm-office-<version>.vsix` : l'extension, avec l'installateur et EGM pour une installation
    hors ligne (`build_vsix(upstream=...)`) ;
  - `install-egm.ps1` / `install-egm.sh` (modèles `*.in`) : téléchargent cette archive
    précise, vérifient son SHA-256 puis lancent l'installateur ;
  - `SHA256SUMS`.

  Chaque fichier reçoit une attestation de provenance SLSA (`actions/attest`, signée par
  Sigstore, gardée par GitHub), vérifiable par `gh attestation verify` : elle lie le fichier
  au workflow et au commit qui l'ont construit, ce que `SHA256SUMS`, hébergé à côté, ne peut
  pas prouver.
- Versions : `pyproject.toml`, [`egm_copilot/__init__.py`](../../egm_copilot/__init__.py) et
  `office/package.json` portent le même numéro.

## 6. Suivi de l'amont

- [`upstream.py`](../../egm_copilot/upstream.py) compare `REVISION` au dernier tag de l'amont
  (ou `--target head` / un SHA) et écrit un rapport : skills et personas nouveaux ou absents
  par rapport à `SKILLS` et `REVIEWERS`, normes de documents modifiées, fichiers surveillés
  (`WATCHED`) et, pour EGM Office, écarts entre les workflows amont et `ACTIONS` de
  l'extension. Code de sortie 10 : mise à jour disponible.
- Le [workflow `egm-upstream`](../../.github/workflows/egm-upstream.yml) le lance chaque
  lundi et ouvre une issue « EGM amont : … disponible » s'il n'y en a pas déjà une.
- La skill [`egm-upstream-update`](../../.claude/skills/egm-upstream-update/SKILL.md) décrit
  le traitement : adapter, mettre à jour l'épinglage (code et guides), vérifier, ouvrir la PR.

## 7. Tests

- [`tests/`](../../tests/) (unittest) : génération des fichiers, manifeste et refus,
  mise à jour, désinstallation, prérequis, VSIX, release, rapport amont.
- [CI](../../.github/workflows/test.yml) : Windows et Ubuntu en Python 3.10 et 3.14, macOS en 3.14, tests
  Node d'EGM Office (une fois par système, dans le job 3.14), `bash -n install.sh`, construction du paquet Python.

## 8. Limites connues

- VS Code peut injecter des instructions du projet ou de l'utilisateur dans les relecteurs :
  le contexte neuf n'est pas une isolation du système de fichiers (dit dans `VSCODE.md`).
- La lecture seule des relecteurs repose sur la liste d'outils de leur profil, pas sur un
  bac à sable.
- L'adaptateur ne vérifie pas le comportement des modèles ; un essai réel consomme des
  requêtes Copilot.
