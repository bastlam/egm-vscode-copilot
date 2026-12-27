<div align="right">

[English](GUIDE.en.md) | **Français**

</div>

<p align="center"><img src="office/media/icon.png" width="96" alt="EGM Office : un goldfish en pixel art"></p>

# EGM pour GitHub Copilot dans VS Code

Package d'installation de [Elephant-Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model)
pour GitHub Copilot dans VS Code, sous Linux et Windows. Pas de serveur MCP ni de
clé API supplémentaire ; l'extension EGM Office (bureau animé) est facultative.

EGM aide à explorer une idée, rédiger une spécification et la faire relire
par des sous-agents disposant de nouveaux contextes. Ce package installe les
workflows officiels, un agent `egm` et huit profils de revue en lecture seule.
Il ne contient pas de modèle d'IA.

![Démo d'EGM Office, revue : l'éléphant attend la validation de l'étape 7, les goldfish ont laissé leurs constats et leurs enveloppes](docs/images/egm-office-review.png)

> **Guide détaillé.** Pour démarrer en quelques minutes, voir le [démarrage rapide](README.md).

<details>
<summary>Le bureau pendant un brainstorm : les goldfish au travail, l'éléphant qui fait le tour</summary>

![Démo d'EGM Office, brainstorm : les goldfish à leur poste, le premier rapport arrivé, l'éléphant et Willy, le personnage au bonnet d'âne, qui se promènent](docs/images/egm-office-brainstorm.png)

Ces captures viennent de la **démo** intégrée (en bas du menu **Lancer une action**) : aucun modèle n'y est appelé.

</details>

Avec **EGM Office**, chaque goldfish (relecteur EGM) vient s'asseoir à son poste
avec un contexte neuf, travaille, affiche ses constats en bulle puis repart ; la
lumière suit l'étape EGM et les validations se font en boutons. Voir
[EGM Office](#egm-office-facultatif-expérimental).

**Statut : adaptateur VS Code expérimental.** Les tests de ce dépôt valident
l'installation et les fichiers générés, pas l'exécution des workflows par un
modèle ni l'isolation effective des reviewers. L'adaptateur Copilot amont vise
principalement la CLI et ne constitue pas une validation VS Code.

## Prérequis

- Python 3.10 ou plus récent sous Linux ; Git pour télécharger EGM.
- VS Code récent avec GitHub Copilot connecté et un accès aux fonctionnalités agents.
- Une session prenant en charge les skills, agents personnalisés et sous-agents.
- Accès HTTPS à GitHub pour l'installation en ligne ; aucune élévation requise.

Sous Windows, si aucun Python 3.10+ compatible n'est détecté, `install.ps1`
télécharge le Python embarqué officiel depuis `python.org` (accès HTTPS requis).
Les scripts ne téléchargent pas Git et ne modifient pas les réglages
de sécurité du système. Ils utilisent seulement la bibliothèque standard Python.
Les dépendances propres à certains workflows EGM restent celles de l'amont.

L'installation vérifie d'abord la ligne de commande de VS Code (`code` dans le
`PATH`) puis, seulement avec EGM Office, la ligne de commande de son moteur, celle-là
seule : [GitHub Copilot CLI](https://docs.github.com/copilot/how-tos/set-up/install-copilot-cli)
(`copilot`, moteur par défaut), Claude Code ou Codex CLI (voir « Choisir le moteur »).
Sans EGM Office, EGM tourne dans Copilot Chat (l'extension GitHub Copilot de VS Code) et
aucune de ces lignes de commande n'est nécessaire. Pour chaque manque, elle propose une
correction et ne l'applique qu'après accord : ajouter au `PATH` utilisateur le
dossier `bin` d'un VS Code déjà installé (Windows), installer VS Code
(`winget`, Homebrew ou snap) ou Copilot CLI (`winget install GitHub.Copilot` ou
`npm install -g @github/copilot`). `--yes` applique les corrections sans
demander, `--no-fix` se contente de les afficher. Sans terminal interactif,
les correctifs de prérequis ne sont pas appliqués, sauf avec `--yes`.
Avec `--with-office`, l'installation s'arrête avant toute
écriture si `code` reste introuvable ; sans, elle signale seulement les manques.
La vérification seule se lance avec :

```powershell
py -3 -m egm_copilot doctor
```

## Installation Sans Clone (Releases)

Chaque [release](https://github.com/bastlam/egm-vscode-copilot/releases) publie
un script d'installation qui suffit : il télécharge l'archive de sa version,
vérifie son empreinte SHA-256 (inscrite dans le script), l'extrait dans un
dossier temporaire, lance l'installation avec vos options puis nettoie. EGM est
inclus dans l'archive à la révision épinglée : ni `git` ni clone ne sont
nécessaires. Mêmes options que ci-dessous (`--scope`, `--project`,
`--with-office`, `--office-engine`, `--goldfish-model`, `--yes`, `--no-fix`).

Windows (PowerShell) :

```powershell
irm https://github.com/bastlam/egm-vscode-copilot/releases/latest/download/install-egm.ps1 -OutFile install-egm.ps1
.\install-egm.ps1 --scope user --with-office
```

Pour un seul projet plutôt que pour tous vos projets :

```powershell
.\install-egm.ps1 --scope project --project "C:\Projets\mon-projet" --with-office
```

Linux ou macOS :

```bash
curl -fsSLO https://github.com/bastlam/egm-vscode-copilot/releases/latest/download/install-egm.sh
bash install-egm.sh --scope user --with-office
bash install-egm.sh --scope project --project "/chemin/mon-projet" --with-office
```

Le même script accepte `doctor`, `status` et `uninstall` en premier argument
(par exemple `.\install-egm.ps1 uninstall --scope user --with-office`). Si une
politique PowerShell bloque le script, respecter celle de votre organisation.
La release joint aussi l'archive, le `.vsix` d'EGM Office et `SHA256SUMS`.
L'action GitHub `Release` construit ces fichiers à chaque tag `v*`
(`python release/build_release.py` les produit en local).

**Vérifier l'origine d'un fichier** : `SHA256SUMS` prouve qu'un fichier n'a pas été abîmé,
mais il est hébergé au même endroit que lui. Après la 0.30.0, chaque fichier de la release
porte aussi une attestation de provenance, signée par Sigstore et gardée par GitHub :
elle prouve qu'il a été construit par l'action `Release` de ce dépôt, à partir du tag. Avec
[GitHub CLI](https://cli.github.com/) :

```bash
gh attestation verify install-egm.sh --repo bastlam/egm-vscode-copilot
```

La mise à jour automatique d'EGM Office, elle, vérifie le VSIX avec `SHA256SUMS`.

## Installation Rapide

**Sans paramètre, l'installation est interactive** : `.\install.ps1` ou
`bash ./install.sh` (de même `install-egm.ps1` et `install-egm.sh` des releases),
lancé seul dans un terminal, demande la portée (un projet ou votre utilisateur),
le dossier du projet, s'il faut ajouter EGM Office et, si oui, avec quel moteur
(Copilot CLI, Claude Code ou Codex CLI), puis le modèle de l'éléphant et
celui des goldfish : aucun modèle fixé (celui choisi dans le chat, par défaut) ou un
modèle précis (voir « Modèles » ci-dessous). Les choix de l'installation en place
sont proposés par défaut, et un récapitulatif est affiché avant d'installer. Avec au
moins un paramètre, rien n'est demandé (hormis les correctifs de prérequis).

**`--help` liste tous les paramètres et explique chacun** : `.\install.ps1 --help`,
`bash ./install.sh --help` (ou `py -3 -m egm_copilot install --help`). En résumé :

| Paramètre | Rôle |
| --- | --- |
| `install`, `uninstall`, `status`, `doctor` | Commande (`install` par défaut avec les scripts) : installer ou mettre à jour, supprimer, afficher ce qui est installé, vérifier les prérequis |
| `--scope project` ou `user` | Un seul projet (défaut, dans son `.github`) ou tous vos projets (dans `~/.copilot`) |
| `--project CHEMIN` | Dossier du projet pour `--scope project` (défaut : le répertoire courant) |
| `--with-office` | Ajoute l'extension EGM Office |
| `--office-engine copilot`, `claude` ou `codex` | Moteur d'EGM Office (implique `--with-office`) |
| `--elephant-model`, `--goldfish-model` | Modèle de l'éléphant, des goldfish (`''` retire le choix) |
| `--source DOSSIER`, `--revision SHA` | Copie locale d'EGM (hors ligne), révision amont à télécharger |
| `--vscode-prompts-dir DOSSIER` | Dossier d'agents des anciens profils Local de VS Code |
| `--yes`, `--no-fix` | Corriger les prérequis sans demander, ou seulement les signaler |
| `--version` | Version de l'installateur |

Depuis une copie locale de ce dépôt, choisir **une** des deux portées.
Les chemins entre guillemets peuvent contenir des espaces.

### Linux

Pour un projet :

```bash
bash ./install.sh --scope project --project "/chemin/mon-projet"
```

Pour tous vos projets :

```bash
bash ./install.sh --scope user
```

### Windows (PowerShell)

Pour un projet :

```powershell
.\install.ps1 --scope project --project "C:\Projets\mon-projet"
```

Pour tous vos projets :

```powershell
.\install.ps1 --scope user
```

Si une politique PowerShell bloque le script, respecter la politique de votre
organisation ou utiliser directement Python, sans la modifier :

```powershell
py -3 -m egm_copilot install --scope project --project "C:\Projets\mon-projet"
```

Sans `--project`, la portée projet utilise le répertoire courant, pas le dossier
du script.

En portée projet, si le projet est sous git, l'installation ajoute à son `.gitignore` un
bloc balisé `# >>> EGM (egm-copilot)` qui garde hors de git les fichiers installés
(`.github/egm-copilot/`, `.github/agents/egm*.agent.md`, `.github/skills/egm-*/`) et le
dossier de travail d'EGM Office (`.egm-office/`). Le reste du fichier, dont
`.github/copilot-instructions.md`, n'est pas touché (`.egm-office/` n'y est pas si le projet partage ses actions) ; `uninstall` retire ce bloc. `EGM_PYTHON` permet de choisir l'exécutable Python des installateurs.
Si cette variable est définie, un exécutable absent ou incompatible provoque
une erreur, sans téléchargement de secours.

Le Python portable de secours est la version 3.14.10, pour Windows x64, ARM64
ou x86. Son archive est vérifiée par SHA-256 avant extraction dans un répertoire
temporaire, supprimé en fin d'exécution, y compris en cas d'erreur. Il ne nécessite
ni droits administrateur, ni pip, ni modification du `PATH` ou du registre.
Il n'est pas conservé pour les commandes ultérieures de statut ou de suppression :
ces commandes nécessitent un Python installé séparément.
La console indique les étapes en cours : recherche et validation de Python,
téléchargement éventuel, vérification, extraction, installation et nettoyage.

## Dans VS Code

1. Ouvrir le projet cible, exécuter `Developer: Reload Window` puis ouvrir un nouveau chat avec le harness Copilot.
2. Sélectionner l'agent **egm** dans le sélecteur d'agents.
3. Invoquer un workflow et fournir ses arguments :

```text
/egm-brainstorm Ajouter des webhooks avec reprise sur erreur.
/egm-draft
/egm-review docs/designs/webhooks.md
```

Autres commandes disponibles : `/egm-lite`, `/egm-review-loop`, `/egm-resolve`,
`/egm-bootstrap` et `/egm-drift-report`. La disponibilité d'une commande ne
garantit pas que tous les outils requis par son workflow sont disponibles.
`/egm-lite` est le protocole rapide en cinq étapes destiné aux petites
itérations, révisions de spécification, refactorings et corrections.
Les workers de bootstrap demandant plus que la lecture/recherche ne sont pas
couverts par cet adaptateur : l'agent doit alors s'arrêter et signaler la limite.

Les skills sont invoqués explicitement, pas chargés automatiquement. Les
validations humaines d'EGM restent obligatoires. Les échanges, drafts,
spécifications et rapports suivent la langue demandée explicitement ; sinon,
ils suivent celle de la conversation. Le français est accepté sans traduction
préalable. L'adaptateur remplace les exigences d'anglais de l'amont par cette
règle : "Plain-English" signifie ici un langage clair et direct. Les fichiers
officiels restent inchangés ; les noms de fichiers, identifiants et marqueurs
techniques requis par les workflows sont conservés.

```text
/egm-draft Rédige la spécification en français à partir du brief existant.
```

Après une mise à jour de ce package, relancer l'installation avec la même
portée et le même projet, recharger VS Code puis ouvrir un nouveau chat pour
éviter de conserver les anciennes consignes d'anglais dans le contexte.
Pour choisir un dossier de travail des livrables, ajouter au message :

```text
EGM artifact directory: .dev/docs
```

**Modèles.** L'agent `egm` (l'éléphant) et ses relecteurs (goldfish, des sous-agents)
utilisent par défaut le modèle choisi dans le chat. Pour fixer l'un ou l'autre, par
exemple un modèle moins coûteux pour les goldfish, installer avec `--elephant-model`
ou `--goldfish-model`, suivi du nom affiché dans le sélecteur de modèles du chat (ou
répondre aux questions de l'installation interactive) :

```powershell
.\install.ps1 --scope project --project "C:\Projets\mon-projet" --goldfish-model "GPT-5 mini (copilot)"
```

Le nom est écrit dans le champ `model:` de l'agent `egm` (`--elephant-model`) ou des
profils relecteurs (`egm-style.agent.md`…, `--goldfish-model`). Une réinstallation sans
l'option conserve le choix (`status` l'affiche dans `elephant_model` et
`goldfish_model`) ; `--goldfish-model ""` revient au modèle du chat.

L'agent `egm` sert à la conception et à la revue, pas à exécuter des commandes
terminal. Revenir à l'agent général pour implémenter la spécification approuvée.

## EGM Office (facultatif, expérimental)

EGM Office est une extension VS Code qui ajoute un bureau animé :
l'éléphant (le lead) travaille à son bureau et chaque goldfish (relecteur) vient
s'asseoir à son poste, avec un contexte neuf, puis repart. Les validations EGM
s'affichent en boutons et les rapports s'ouvrent d'un clic. Le mode classique
ci-dessus reste disponible et utilise les mêmes fichiers.

Installation, avec l'une des portées EGM habituelles :

```powershell
.\install.ps1 --scope project --project "C:\Projets\mon-projet" --with-office
```

Prérequis supplémentaires : la commande `code` de VS Code dans le `PATH` et
[GitHub Copilot CLI](https://docs.github.com/copilot/concepts/agents/about-copilot-cli)
(`copilot`) installé et connecté (ou Claude Code, ou Codex CLI : voir « Choisir le
moteur » ci-dessous). L'extension est construite localement depuis
`office/` et installée avec `code --install-extension` ; aucune autre dépendance.

**Ou l'extension seule** : chaque [release](https://github.com/bastlam/egm-vscode-copilot/releases/latest)
joint `egm-office-<version>.vsix`, sans cloner ce dépôt ni lancer de script soi-même.
Pour l'installer la première fois :

- **Depuis VS Code** : télécharger le `.vsix` de la dernière release, ouvrir la vue
  Extensions (Ctrl+Shift+X), menu **…** en haut de la vue › **Installer à partir du
  VSIX…**, puis choisir le fichier. Glisser le fichier dans la vue Extensions fonctionne
  aussi.
- **En ligne de commande**, avec le fichier déjà téléchargé :

  ```powershell
  code --install-extension egm-office-<version>.vsix
  ```

- **Télécharger et installer en une fois** (PowerShell, dans un dossier de votre choix :
  le fichier y est enregistré) ; la commande prend le VSIX de la dernière release, quelle
  que soit sa version :

  ```powershell
  $vsix = (irm https://api.github.com/repos/bastlam/egm-vscode-copilot/releases/latest).assets | ? name -like '*.vsix'; irm $vsix.browser_download_url -OutFile $vsix.name; code --install-extension $vsix.name
  ```

Ensuite, lancer une action ou **EGM Office: Initialiser un projet** depuis la palette de
commandes (Ctrl+Shift+P, taper « EGM Office ») : l'extension propose d'ouvrir le dossier
et d'installer EGM (voir « Initialiser un projet » ci-dessous). Cette installation
manuelle ne se fait qu'une fois : les versions suivantes sont proposées par l'extension
elle-même (voir « Mises à jour »), à partir de la 0.10.0 ; une version plus ancienne se
remplace en installant le nouveau VSIX de la même façon.

**Mises à jour** : une fois par jour, l'extension regarde la dernière release ; si son
VSIX est plus récent, elle propose de l'installer (VSIX vérifié avec le `SHA256SUMS` de
la release), puis de recharger la fenêtre. « Ignorer cette version » ne la repropose
plus ; la commande **EGM Office: Rechercher une mise à jour** vérifie à la demande, et le
réglage `egmOffice.checkUpdates` coupe la vérification quotidienne. En bas à droite du
bureau, le pied de page affiche la version d'EGM Office et, quand une vérification en a
trouvé une plus récente (à chaque démarrage, sans notification en dehors de celle du jour), un lien « Mettre à jour en … » qui l'installe aussitôt
(désactivé pendant une action, puisque l'installation recharge la fenêtre). Elle ne met à jour
que l'extension : EGM installé dans un projet ou pour l'utilisateur se met à jour en
relançant l'installeur.

**Notifications** : quand l'éléphant pose une question, demande à lancer une commande, ou
quand une action se termine, EGM Office peut vous prévenir hors de VS Code :

- `egmOffice.notifications.system` (activé par défaut) : notification du système, avec
  l'icône de l'extension. Sous Windows, un toast (par Windows PowerShell, rien à installer) ;
  sous macOS, le centre de notifications (par `osascript`, icône de l'Éditeur de scripts) ;
  sous Linux, `notify-send` (paquet `libnotify-bin` ou `libnotify`), sinon `gdbus`.
- `egmOffice.notifications.apprise.enabled` (désactivé par défaut) : envoi par un serveur
  [Apprise API](https://github.com/caronc/apprise-api), qui relaie vers Slack, Teams,
  Telegram, ntfy, e-mail… Renseignez `egmOffice.notifications.apprise.server` (par exemple
  `http://localhost:8000`) et soit `…apprise.key`, la clé d'une configuration enregistrée sur
  le serveur (avec `…apprise.tag` pour n'en viser qu'une partie), soit `…apprise.urls`, les
  URL [Apprise](https://github.com/caronc/apprise) des canaux. **Ce qui sort de la machine** :
  le texte de la question de l'éléphant, ou **la commande** qui attend votre accord (240
  caractères au plus), et à la fin le nom de l'action et du projet. Une commande peut contenir
  des chemins, des paramètres ou un secret passé en argument : il passe alors par le serveur
  Apprise et par chaque canal (Slack, e-mail…). N'activez Apprise que vers un serveur et des
  canaux à qui vous confieriez ce contenu. Ces réglages ne se fixent pas par projet.
- `egmOffice.notifications.onlyWhenUnfocused` (activé par défaut) : rien tant que VS Code est
  au premier plan, puisque le bureau montre déjà la question.

La commande **EGM Office: Tester les notifications** en envoie une sur chaque canal activé,
même VS Code au premier plan. Dans les réglages, les liens **Tester la notification du
système** et **Tester Apprise** essaient chacun son canal seul, même désactivé. La démo notifie aussi ses questions et sa fin, avec les mêmes
réglages : passez à une autre fenêtre pendant qu'elle joue pour les recevoir. Un canal en
échec est signalé une fois par session.

**Mise à jour d'EGM** : à l'ouverture d'un projet et avant de lancer une action,
l'extension lit la version d'EGM dans le `manifest.json` de l'installation trouvée
(`.github/egm-copilot/` du projet, sinon `~/.copilot/egm-copilot/`). Si elle est plus
ancienne que celle d'EGM Office, une notification le signale, une fois par session et par
projet : « Mettre à jour » relance l'installeur de la dernière release dans un terminal
VS Code, avec la même portée (projet ou utilisateur) ; les modèles et le moteur enregistrés
sont repris. « Plus tard » laisse l'action se lancer avec l'EGM installé ;
« Ne plus demander pour cette version » ne repropose plus tant que ni EGM ni l'extension ne
changent de version (mémorisé pour l'espace de travail). Rien ne s'exécute sans ce clic, et
pas pendant une action en cours. Si un fichier installé a été modifié à la main,
l'installeur refuse sans rien changer et le terminal indique lequel.

Utilisation : recharger VS Code, puis lancer **EGM Office: Lancer une action EGM**
depuis la palette de commandes (`Ctrl+Maj+P`, ou `Cmd+Maj+P` sur macOS : taper « EGM Office »
liste toutes les commandes de l'extension) ou le bouton **EGM Office** de la barre d'état.
Choisir l'action (brainstorm, revue…), le modèle Copilot de l'éléphant (`auto` ou un
modèle précis), son effort de réflexion, celui des goldfish (« Comme l'éléphant » ou un autre,
par exemple un modèle plus rapide) et le leur, la langue, puis les arguments. L'effort vaut
`auto` (la valeur par défaut de l'outil, rien n'est transmis) ou un niveau : low, medium, high,
xhigh, max (Codex : minimal à xhigh). Il devient `--effort` pour Claude Code,
`--reasoning-effort` pour Copilot CLI et `model_reasoning_effort` pour Codex ; un modèle peut
refuser un niveau qu'il ne connaît pas. Avec le modèle `auto` de Copilot, qui refuse tout
effort, la question n'est pas posée. Un bon équilibre : high pour l'éléphant, qui trie et
rédige, medium pour les goldfish, qui relisent sous un seul angle (high pour un design complexe
ou une comparaison au code). La reprise d'une action garde ses modèles (la session de
l'éléphant leur appartient) mais repropose les efforts, ceux de l'action en tête : Entrée les
garde, ou un autre niveau remplace celui qu'un modèle a refusé. Willy prend l'effort des
goldfish avec leur modèle. L'idée d'un brainstorm, les consignes
d'une rédaction (facultatives) ou le changement d'EGM Lite se tapent dans la fenêtre EGM
Office, dans une zone sur plusieurs lignes (Entrée va à la ligne, Ctrl+Entrée lance
l'action, « Annuler » l'abandonne). Pour y citer des fichiers de référence, leur chemin absolu
s'ajoute à l'endroit du curseur, ici comme dans une réponse à l'éléphant ou une question à
Willy : clic droit dans la zone › **Joindre des fichiers…** ou **Joindre des dossiers…**
(sélecteur, n'importe où sur le disque), ou clic droit sur des fichiers ou des dossiers dans
l'explorateur de VS Code, ou sur un onglet › **Ajouter le chemin à EGM Office**. Glisser un fichier sur le bureau ne marche pas : VS Code ne laisse pas un glisser
atteindre le bureau. La revue et la résolution proposent les fichiers du
projet. La rédaction propose d'abord le document de départ : un brief, une RFC ou un design
du projet, ou « Automatique » (`concepts_brief.md`, sinon `discussion_summary.md`, comme
egm-draft les cherche ; sans l'un ni l'autre, l'éléphant demande le contexte), puis ses
consignes. Les derniers choix sont présélectionnés. La langue vaut pour les échanges, les validations, les livrables et les
consignes des goldfish ; le réglage `egmOffice.language` la fixe une fois pour toutes
(par défaut, elle est demandée à chaque action, dernier choix présélectionné). Les goldfish
tournent avec `copilot -p`, en lecture seule (écriture et shell refusés), leur réponse étant
leur sortie standard. L'éléphant n'a pas de sous-agent caché ; ses commandes dépendent de
`egmOffice.elephantCommands` :

- `ask` (par défaut) : l'éléphant garde son terminal, mais **chaque commande attend votre
  accord** dans le cadre « L'éléphant veut lancer une commande », qui l'affiche telle qu'elle
  s'exécutera, avec sa raison. « Autoriser » la lance, « Refuser » l'en empêche (avec, si vous
  voulez, un mot sur ce qu'il doit faire à la place) ; « Toujours autoriser pour cette action »
  lance aussi les suivantes de l'action (reprise comprise) sans redemander ; chacune reste
  notée dans le journal. Lire et écrire des fichiers du projet ou
  du paquet EGM ne demande pas d'accord ; une adresse web, un outil MCP ou un fichier ailleurs,
  si. Le cadre indique le dossier de la commande quand ce n'est pas celui du projet. L'accord
  « pour cette action » est gardé par VS Code, hors du projet : l'éléphant ne peut pas se le donner.
  Si ce stockage se trouve dans le projet ou le paquet EGM, le mode `ask` refuse de démarrer ;
  choisissez un projet qui ne l'englobe pas, ou utilisez `never`.
  Rien ne s'exécute sans réponse, et une demande encore en attente à l'arrêt de l'action
  est refusée. Copilot CLI ne pouvant rien demander en mode `-p`, l'éléphant tourne alors avec
  `copilot --acp` (Agent Client Protocol), sur la même session que `copilot -p` reprendrait.
  Un refus arrête le tour de Copilot : EGM Office lui redonne la main avec votre raison, ce qui
  coûte une requête de plus. Claude Code et Codex CLI fonctionnent de même (voir leurs
  sections plus bas).
- `never` : l'éléphant tourne avec `copilot -p`, sans terminal, et vous demande de lancer les
  commandes vous-même.

**Démo** : en bas du menu **Lancer une action** (ou par la commande **EGM Office: Démo
(aucun modèle, aucun jeton)**), **Démo brainstorm** et **Démo revue** jouent un brainstorm ou une revue simulés : goldfish, constats, rapports
à lire, deux questions de l'éléphant pour essayer l'aide de Willy. Chaque réponse à ces
questions montre l'éléphant à une autre tâche (lire, écrire, lancer une commande, chercher sur
le web, réfléchir) : rejouez la démo avec d'autres réponses pour les voir toutes. Le brainstorm commence
comme un vrai, par son idée déjà saisie dans le bureau : **Lancer** pour démarrer. Rien n'est envoyé à un modèle, aucun
jeton n'est consommé, et il ne faut ni dossier ouvert ni EGM installé. Une vraie action
lancée ensuite remplace la démo.

**Demander à Willy** : pendant une question
de l'éléphant, le bouton **Demander à Willy** replie la question sur une ligne et ouvre une
conversation avec Willy, le personnage au bonnet d'âne, qui se lève près de sa chaise avec un « ? ». Choisir le
modèle, poser sa question (Ctrl+Entrée) : « Réfléchit », avec le temps écoulé, s'affiche dessous
jusqu'à sa réponse. Willy répond de façon pragmatique : sa
recommandation d'abord, ses raisons en quelques points, puis, dans un encadré **Réponse
proposée à l'éléphant**, la réponse qu'il propose d'envoyer. **Utiliser dans ma réponse**
recopie cette réponse (ou le passage sélectionné, ou tout son message s'il n'en propose pas)
dans la case de réponse, sans l'envoyer. Pour savoir où mène une option, il lit le skill EGM du
workflow en cours plutôt que de deviner. Chaque question
ouvre une conversation neuve ; **Reprendre la conversation précédente** rappelle celle de la
question d'avant, y compris après avoir rechargé VS Code et repris l'action ; tant que rien
n'est envoyé, **Repartir d'une conversation neuve** annule ce choix. Willy tourne avec le moteur de l'action (Copilot CLI, Claude
Code ou Codex), en lecture seule comme un goldfish : il lit le document, les rapports et le
projet, n'écrit rien et ne répond jamais à l'éléphant à votre place. Chaque message coûte une
requête du moteur (affichée sous le modèle). Les conversations sont gardées dans
`.egm-office/runs/<action>/help/`, avec un lien dans le journal. Pas de bouton quand l'action
est pilotée depuis le chat (le chat sert déjà d'aide). Dans la démo, les réponses sont écrites
d'avance et ne coûtent rien.

**Demander l'avis de quelqu'un** : quand la question s'adresse à une autre personne (un choix
technologique pour l'architecte, par exemple), ce bouton prépare un document Markdown d'une à
deux pages à lui envoyer. Préciser au besoin pour qui il est et quels points trancher, choisir le
modèle, puis **Préparer le document**. Un agent en lecture seule écrit le contexte, ce que chaque
option implique et ce qu'on ne sait pas ; EGM Office y met lui-même la question et ses options
mot pour mot, retire les extraits qui ne sont pas dans leur fichier, liste les sources
introuvables et indique les documents absents du dépôt partagé. Après une étape de revue, ou si
vous désignez des points (« les points majeurs »), le document énonce chaque constat, ce que
recommande le relecteur et les réponses possibles, avec une décision à remplir pour chacun. Si la
réponse du modèle est incomplète, aucun document n'est créé et un message propose de réessayer ou de
changer de modèle. Ces contrôles ne voient pas tout, un point oublié par exemple :
**relisez le document avant de l'envoyer**, il peut contenir des informations internes.
**Copier** le met dans le presse-papiers ; le fichier est dans
`.egm-office/runs/<action>/opinions/`. EGM Office n'envoie rien lui-même.

La réponse peut prendre des jours : arrêtez l'action, puis **Reprendre** ramène la question, et le
même bouton le document. Si un document du projet a changé entre-temps, l'éléphant repose sa
question : formulée autrement, elle ne retrouve pas le document préparé, qui reste dans
`opinions/`. Le bloc **Avis demandés**, sous les goldfish, liste
tous les documents préparés pendant l'action, même pour une question déjà passée.

Ouvert dans EGM Office, un de ces documents se termine par un formulaire : décision, pourquoi, nom
et date. Ce qui est tapé est enregistré dans le fichier quand on quitte la case ; un fichier rempli
dans l'éditeur ou par quelqu'un d'autre s'y retrouve aussi. **Utiliser dans ma réponse** met les
décisions dans la case de réponse à l'éléphant, sans l'envoyer.

Dans ce formulaire, **Modifier** et **Supprimer** agissent sur une question et sur le texte qui
l'explique plus haut dans le document ; **Ajouter une question** en écrit une nouvelle. Les autres
questions gardent leur numéro. La réponse déjà donnée est conservée quand on modifie sa question,
et part avec elle quand on la supprime.

Sur un document préparé par Willy, **Ajouter des informations** écrit une section « Informations
ajoutées » juste avant « Votre réponse », pour ce que le document ne dit pas. Elle reste distincte du texte de
Willy, dont les extraits sont vérifiés mot pour mot. Videz-la pour la retirer.

Le bloc est là dès qu'une action est affichée, même terminée. **Ajouter un document…** prend un
fichier Markdown où qu'il soit (la réponse renvoyée par un collègue, ou un questionnaire préparé à
l'avance) et en garde une copie dans `opinions/`, à côté des autres. S'il n'a pas de question à
remplir (libellés « Votre décision »… absents), son texte est affiché et on peut lui en ajouter.
**Nouveau questionnaire…** en crée un vide : vous écrivez d'abord son contexte (en Markdown, laissé
vide si inutile), puis ses questions. **Modifier le contexte**, sous le titre, permet d'y revenir.
**✕** met un document à la corbeille du système.

Une réponse reçue par message, sans le document, se colle sous **Quand la réponse arrive**.
Collez la réponse avec le nom de son auteur ; **Utiliser dans ma
réponse** met les deux dans la case de réponse, sans l'envoyer, en demandant à l'éléphant de noter
qui a donné cet avis et pourquoi. Chaque document coûte une requête du moteur ; un modèle plus
capable donne un document plus utile.

**Initialiser un projet** : sans dossier ouvert, lancer une action (ou la commande
**EGM Office: Initialiser un projet**) propose d'en ouvrir un ; la fenêtre se recharge
sur ce dossier, puis la suite est proposée. Si EGM n'est installé ni pour ce projet ni
pour l'utilisateur, EGM Office propose de l'installer **pour ce projet** ou **pour tous
mes projets**, puis demande le moteur (voir « Choisir le moteur »). L'installation se fait
dans un terminal de VS Code, où l'on voit ce qui s'exécute et où l'on répond aux questions
sur les prérequis. Le VSIX d'une release embarque l'installateur et EGM à la révision
épinglée : avec un Python 3.10 ou plus sur la machine, rien n'est téléchargé, l'installation
marche **sans connexion internet**, et la version d'EGM installée est celle de l'extension.
Sans Python compatible, c'est le script de la dernière release (voir « Installation Sans
Clone ») qui est lancé : il télécharge l'archive et, sous Windows, un Python portable. Sous Windows, il tourne dans Windows PowerShell avec
`-ExecutionPolicy Bypass` pour ce seul processus (une stratégie imposée par
l'organisation reste appliquée). Ce terminal n'est pas restauré au redémarrage de VS Code,
qui relancerait sinon l'installation. Une fois EGM détecté, EGM Office propose de lancer
une action.

Quand un goldfish repart, il laisse une enveloppe sur son bureau, fermée tant que
son rapport n'a pas été lu. Pour lire ses constats sans quitter le bureau, cliquez
sur lui ou sur son poste (enveloppe), sur sa bulle ou sur son nom dans la liste : le rapport s'affiche
mis en forme sur tout le panneau (« Fermer » ou Échap pour revenir), avec un bouton pour
l'ouvrir dans l'éditeur ; le lien « fichier » de la liste l'ouvre directement. La liste
Goldfish montre la dernière vague lancée ; les rapports des vagues précédentes de l'action
restent consultables en dessous, dans « Rapports précédents » (numéro de vague, lien
« fichier »). Les fichiers écrits par l'éléphant (synthèse, rapport critique…) apparaissent
au-dessus, dans l'encart « Éléphant » (vide tant qu'il n'en a écrit aucun) : un clic sur le nom les lit
dans le bureau, « fichier » les ouvre dans l'éditeur. Le document dont part une rédaction
y figure aussi, marqué « départ » : il se lit de la même façon, en lecture seule (sans
commentaires). Le document relu par une revue (ou corrigé par une résolution) est en tête de
l'encart, marqué « cible », lui aussi en lecture seule dans le bureau : pour le modifier,
« fichier » l'ouvre dans l'éditeur. En dessous, « Documents précédents » liste ce qu'ont écrit les 10 dernières
actions et les documents de conception du projet (`docs/designs/`), avec l'action et la date :
déplié au lancement d'une action, pour relire ce qui précède. Ils se lisent en lecture seule.

**Commentaires pour l'éléphant** : dans un document de l'éléphant affiché dans le
bureau (pas dans les rapports des goldfish, qui restent en lecture seule), sélectionnez une ou plusieurs lignes ; une bulle « 💬 Commenter » apparaît.
Elle ouvre une zone de saisie (Ctrl+Entrée pour enregistrer, Échap pour annuler) et
ajoute dans le fichier, sous la dernière ligne sélectionnée, un commentaire
`<!-- … -->` que l'éléphant lira. Les commentaires s'affichent en vert, avec
« Modifier » et « Supprimer » (un second clic confirme). Si le fichier a changé
entre-temps, rien n'est écrit et le bureau l'affiche à nouveau.

Les questions de l'éléphant s'affichent à droite de l'animation (en dessous si le
panneau est étroit). Un clic sur une option la sélectionne (en bleu ; celle par défaut
l'est au départ), et un clic sur l'option sélectionnée l'envoie : une réponse ne part
pas par mégarde. Une zone de texte libre accompagne toujours les choix
proposés : remplie, elle part avec l'option envoyée comme précision (les options
affichent alors « + votre texte »), ou seule avec « Envoyer mon texte seul », qui remplace
« Répondre » tant que la zone n'est pas vide. Ctrl+Entrée n'envoie le texte seul que pour une
question sans options. Le lien « Ma réponse est en commentaires » y écrit une phrase qui
renvoie l'éléphant aux commentaires laissés dans le dernier document qu'il a écrit ; il
n'apparaît qu'une fois ce document écrit. Une question longue
agrandit son cadre d'elle-même, en réduisant le journal placé dessous.
L'icône d'agrandissement (en haut à droite de la question) masque
l'animation (une petite icône d'état la remplace ; sans thème, elle est déjà là) et replie les blocs Éléphant, Goldfish et
Journal : la question prend toute la partie haute du panneau, et les documents de l'éléphant
restent cliquables sous l'icône ; l'icône de réduction (ou un clic
sur le titre d'un bloc) les réaffiche, et le choix est gardé pour les questions suivantes.
La même icône agrandit le cadre où vous écrivez l'idée d'un brainstorm (ou le texte d'une autre
action). Pendant cette saisie, les documents, les Goldfish, le journal, la frise et l'état de l'action
précédente sont mis de côté ; « Annuler » les fait revenir.
La barre entre la question et la réponse y règle la hauteur de la zone de réponse (en la
faisant glisser, ou avec les flèches haut et bas ; double-clic pour la hauteur automatique),
gardée elle aussi. Le réglage `egmOffice.fontSize` (9 à 24 px) change la taille du
texte du bureau ; l'animation garde la sienne. Quand le bureau a peu de hauteur (le plus
souvent parce que le panneau du bas de VS Code, terminal ou sortie, est ouvert), un bandeau
propose **Masquer le panneau** (comme `Ctrl+J`) ; **Ne plus proposer** désactive le réglage
`egmOffice.panelHint` (à réactiver pour le retrouver), la croix le masque pour cette ouverture
du bureau.

L'interface d'EGM Office (bureau, journal, aide, choix et notifications) existe en
anglais et en français : le réglage `egmOffice.uiLanguage` la choisit
(par défaut, la langue de VS Code, ou l'anglais si ce n'est aucune des deux) et
s'applique aussitôt au bureau ouvert. Il est indépendant de `egmOffice.language`, la
langue des échanges avec l'éléphant et des livrables. Les titres des commandes et la
description des réglages suivent la langue d'affichage de VS Code.

Le réglage `egmOffice.theme` change le décor de la pièce : `classic` (le bureau),
`modern` (**Bureau moderne** : un open space clair, parquet de chêne, baies vitrées sur la ville,
bureaux blancs à écran fin, suspensions blanches ; l'éléphant en blazer, les goldfish avec un
casque audio autour du cou, Willy avec un badge et un post-it collé sur son cône ; rapports :
une chemise vert sauge à onglet) ou `dim` (**Bureau tamisé** : un bureau sombre aux couleurs
douces, qui repose les yeux : moquette anthracite, mur bleu-gris, bibliothèque, fenêtres sur le
crépuscule, écrans à la lueur ambrée atténuée ; l'éléphant en gilet de laine, les goldfish en
bonnet et écharpe, Willy en bonnet tricoté ; rapports : une lettre lavande). Le bureau
classique ne change pas (enveloppe à cachet rouge). Les goldfish gardent la couleur de leur
angle de revue. Les déplacements et les lumières d'étape sont les mêmes dans chaque thème, qui
s'applique aussitôt au bureau ouvert.

**Le pack de thèmes.** Les autres pièces (forêt, vaisseau spatial, Moyen Âge fantasy, fond
marin, navire pirate, chantier, montagne, Far West, et une douzaine d'autres : mine, cuisine de
restaurant, train de nuit, jardin japonais…) viennent avec le
[pack de thèmes d'EGM Office](https://github.com/bastlam/egm-office-theme_pack), une extension à part. Tant qu'il n'est pas
installé, **Plus de thèmes…**, au bas de **Changer le thème du bureau**, le télécharge depuis sa
dernière release, vérifie son VSIX avec le fichier `SHA256SUMS` de la release, l'installe, puis
rouvre la liste avec ses pièces. Une fois installé, la liste vérifie sa dernière release et
propose **Mettre à jour le pack de thèmes** quand une version plus récente existe. Un réglage
qui nomme encore une pièce déplacée (`forest`, `pirate`…) dessine celle du pack s'il est
installé ; sinon le bureau tire une pièce au hasard et propose, une fois, d'installer le pack.

`random` (**Aléatoire**, par défaut) tire une de ces pièces au hasard à chaque ouverture de
la fenêtre EGM Office, puis la garde tant que la fenêtre reste ouverte ; il ne choisit
jamais « Aucun thème ».

La commande **EGM Office: Changer le thème du bureau** (palette) propose « Aucun thème »,
« Aléatoire », les trois bureaux et les pièces des extensions installées, puis applique le choix aussitôt au bureau ; choisir à nouveau
« Aléatoire » tire une autre pièce que celle affichée. Le choix est enregistré dans le
réglage `egmOffice.theme` (de l'espace de travail s'il y est déjà fixé, sinon de
l'utilisateur). Le dé discret en haut à gauche de la scène tire lui aussi une autre pièce, pour
ce panneau seulement : le réglage ne change pas.

**Style de dessin.** Le réglage `egmOffice.renderer`, aussi dans la roue dentée du
bureau, choisit entre `vector` (**Vectoriel**, par défaut) et `pixel` (**Pixel art**). Le vectoriel dessine les
trois bureaux (`classic`, `modern`, `dim`) en formes lisses, nettes à toutes les tailles. Les
personnages, leurs costumes, leurs déplacements et les clics sont les mêmes. Un thème d'une autre
extension (le pack de thèmes, un thème d'entreprise) est dessiné en vectoriel s'il en apporte une
version vectorielle ; tout autre thème, tiré par « Aléatoire » ou choisi, reste en pixel art.

**Thèmes d'entreprise.** Une autre extension VS Code peut apporter ses propres pièces, par
exemple aux couleurs d'une entreprise. Une fois installée, elle ne change rien d'elle-même :
ses thèmes s'ajoutent à la commande **Changer le thème du bureau**, sous « Thèmes des
extensions », avec le nom de l'extension qui les apporte, et « Aléatoire » peut aussi les tirer.
En choisir un met `egmOffice.theme` sur **Thème d'une extension** (`extension`) et
`egmOffice.extensionTheme` sur `<identifiant de l'extension>/<thème>`. Plusieurs extensions de
thèmes peuvent être installées ensemble. Si l'extension du thème choisi est désinstallée, le
bureau tire une pièce au hasard et le signale une fois. Pour en créer une :
[`office/media/themes/COMPANY-THEMES.md`](office/media/themes/COMPANY-THEMES.md).

`none` (**Aucun thème**) retire la pièce animée : les listes de l'éléphant et des goldfish
sont en haut à gauche, puis une icône qui dit ce qui se passe (tête de l'éléphant qui
réfléchit ou pose une question, tête de goldfish quand ils travaillent, Willy avec un « ? » quand il vous aide, coche quand c'est
terminé), encadrée de la couleur de l'étape (violet pour le brainstorm…), jaune pour une
question et verte à la fin ; les questions de l'éléphant sont à sa droite, et le journal occupe
la moitié basse du panneau. Sur un
panneau étroit, tout passe sur une colonne, la question en premier. Les rapports
s'ouvrent depuis les listes.

Les documents écrits par l'éléphant (rapport de compréhension, synthèse, brief…)
sont signalés dans le journal et déposés en enveloppe sur son bureau : un clic sur
son bureau, ou sur « lire » dans le journal, les affiche de la même façon, avec une
liste pour passer de l'un à l'autre. Quand l'éléphant attend votre réponse, sa question est
rappelée dans un encart qui reste en haut du document, même en le faisant défiler : vous le
lisez en sachant ce qu'il demande, et pouvez y répondre par des commentaires. « Répondre » ferme le document et va à la question.
Ctrl+F cherche dans le document affiché (le reste du panneau est masqué pendant la lecture).
**Rafraîchir** relit le fichier après une modification enregistrée dans l'éditeur, sans changer de place.
Le sommaire liste ses titres (`#`) et sous-titres (`##`) : un clic y amène, et le titre en cours
de lecture est mis en évidence (à partir de deux titres). Sur un panneau large, il reste ouvert
à droite et suit la lecture ; sur un panneau étroit, il se replie dans le bouton « Sommaire ».

Fermer l'onglet du bureau n'arrête pas l'action : en le rouvrant, le journal, les
goldfish, les enveloppes et la validation en attente sont rétablis.

L'icône d'agrandissement à côté de « Exporter » affiche le journal sur tout le panneau ; il
continue de suivre l'action. L'icône de réduction ou Échap le remet à sa place, et il y revient
de lui-même quand une question, une commande à autoriser ou le texte d'une nouvelle action vous
attend.

« Exporter », en haut à droite du journal (ou la commande **EGM Office : Exporter le journal
de l'action affichée**), enregistre le journal de l'action dans un fichier Markdown, à
l'endroit choisi (par défaut `journal.md` dans le dossier de l'action) : tours de l'éléphant,
questions et réponses, goldfish et leurs rapports, documents écrits et consommation, avec des
liens vers les fichiers. Si VS Code a encore en mémoire l'activité des agents (« voir ce qu'il
fait »), elle termine le fichier, par tour de l'éléphant et par goldfish ; elle manque dans un
export fait après un redémarrage. Pour le garder dans git, enregistrez-le hors de `.egm-office/`.

**Transmettre une action en cas de souci** : la commande **EGM Office : Créer l'archive (zip) d'une
action, pour analyse** réunit dans un zip le dossier de l'action (journal, tours de l'éléphant,
questions et réponses, rapports des goldfish, commandes demandées), les versions utiles et, au
choix, les documents écrits. Les réglages de notification, qui contiennent des clés, n'y sont pas.
Rien n'est envoyé : **relisez l'archive avant de la transmettre**, elle contient des extraits du
projet et des chemins de votre machine.

**L'éléphant au travail** : pendant son tour, sa bulle dans le bureau montre ce qu'il fait,
d'après ce même suivi en direct : une loupe quand il lit ou cherche (il tient une feuille), un
crayon quand il écrit (une feuille de plus sur la pile de son bureau), un petit écran pour une
commande, un globe pour le web, des points quand il réfléchit. Chaque posture dure quelques
secondes au moins ; le survoler affiche le fichier ou la commande en cours. Quand il travaille
depuis un moment (au hasard, entre 30 secondes et 2 minutes), Willy lui apporte un café, qui fume
sur son bureau. L'éléphant le boit un peu plus tard, à un moment au hasard, et la tasse
disparaît ; Willy en rapportera un autre après un nouveau moment de travail.
Les goldfish au travail montrent eux aussi ce qu'ils font, dans la bulle au-dessus de leur
bureau : une loupe quand ils lisent ou cherchent, un globe pour le web, des points quand ils
réfléchissent. Survoler un goldfish affiche le fichier ou l'adresse en cours.

**Suivi en direct** : la ligne « L'éléphant réfléchit (tour N)… » du journal se déplie, comme
le récapitulatif d'un tour, et « voir » à côté d'un goldfish dans sa liste déplie de même un
bloc sous lui. On y voit ce qu'il fait concrètement, au fil de l'eau : sa réflexion quand le modèle la montre (certains n'en donnent qu'un résumé, d'autres
rien), les fichiers lus ou écrits, les recherches et commandes, leurs résultats (repliés) et
ses messages. Rien n'est enregistré par EGM Office : ce suivi reste en mémoire tant que VS Code
est ouvert, et n'existe pas pour les tours d'une partie de l'action jouée avant sa reprise.

Les fichiers de travail (requêtes, réponses des goldfish, journal) vont dans
`.egm-office/` à la racine du projet, qui s'exclut lui-même de git (il contient son propre
`.gitignore`), sauf si vous choisissez de le partager (ci-dessous). Les livrables EGM
sont écrits dans le projet comme en mode classique. Chaque goldfish consomme des
requêtes Copilot : un brainstorm en lance 7, une revue complète une dizaine.

Une ligne en bas du panneau totalise ce que l'action a consommé, d'après la
CLI du moteur : tokens (entrée et sortie), plus les requêtes premium et crédits IA avec
Copilot CLI, ou un coût estimé en dollars avec Claude Code. Le survol détaille l'éléphant et
les goldfish (dont la part servie par le cache). Avec Claude Code, cette ligne montre aussi la
limite du compte (5 h, hebdomadaire) quand elle est bientôt atteinte (orange) ou atteinte
(rouge), avec l'heure de réinitialisation au survol, et seulement pendant l'exécution d'une
action : une fois l'action finie, ou à la reprise tant que Claude Code ne l'a pas redonnée,
elle n'est plus d'actualité. Le quota mensuel de Copilot et les
limites de Codex ne sont pas fournis par leur CLI : voir `/usage` dans Copilot CLI ou les
réglages du compte. L'aide de Willy n'est pas comptée.

**Resolve avec l'éléphant qui a écrit le document** : une action « Resolve » demande le
rapport (les fichiers dont le nom évoque un rapport : `report`, `rapport`, `review`,
`goldfish`, `findings`…), puis le document à corriger. Si une action précédente a écrit ce
document (une rédaction, une relecture qui l'a modifié, un resolve), EGM Office propose de
**continuer avec l'éléphant de cette action** : le resolve est une nouvelle action, avec son
journal et ses livrables, mais l'éléphant reprend la session qui a écrit le document et se
souvient de ses choix. L'auteur (rédaction, resolve) est proposé en premier ;
« Nouvel éléphant » démarre sans ce contexte. Il faut le même moteur que l'action
précédente : sa session n'existe que dans ce moteur.

**Comment commencer** : dans un projet où aucune action n'a encore été lancée, le bureau
affiche le parcours habituel d'EGM, étape par étape (brainstorm, rédaction, revue, résolution,
approbation par une personne, rapport de dérive), avec deux boutons pour commencer
(**Commencer par un brainstorm**, **J'ai déjà un document : le faire relire**) et un lien vers
la démo, qui ne consomme rien. Comme pour « Et ensuite ? », un bouton prépare l'action sans la
lancer. **Plus tard** masque l'écran ; il revient à la prochaine ouverture tant que le projet
n'a aucune action.

Dessous, à la place des cadres encore vides (éléphant, goldfish, journal), le cadre **Réglages**
permet de choisir la langue de l'interface, la langue de travail, le thème du bureau (la même
liste que **EGM Office : Changer le thème du bureau**, avec **Plus de thèmes…** si le pack de
thèmes n'est pas installé) et la taille du texte. La case **Me notifier quand l'éléphant pose une
question** active ou non les notifications du système (réglage `egmOffice.notifications.system`,
qui vaut aussi pour une commande à autoriser et la fin d'une action). Chaque choix s'applique aussitôt et s'enregistre
dans les réglages de VS Code : pour tous vos projets, ou dans l'espace de travail s'il fixe déjà ce
réglage. La langue de travail vaut pour les prochaines actions : celle en cours, ou une action
reprise, garde la sienne ; gardez la même du brainstorm à la résolution d'une étude. **Tous les
réglages d'EGM Office…** ouvre les autres. La **roue dentée**, à droite
d'**Aide**, ouvre ce même cadre à tout moment ; un clic ailleurs ou <kbd>Échap</kbd> le referme.

**Partager les actions dans Git** : dans un projet sous git, la case **Partager les actions EGM de
ce projet dans Git** (roue dentée, désactivée par défaut) permet de commiter `.egm-office/`, pour
reprendre une action sur une autre machine ou la confier à un collègue. EGM Office ne change que
les `.gitignore` : c'est vous qui committez, de préférence une action en pause ou terminée. Le
choix est enregistré dans `.egm-office/.gitignore`, donc partagé avec le dépôt, et une mise à jour
d'EGM le respecte.

- Toute personne ayant accès au dépôt peut lire les questions, réponses, échanges avec Willy, avis
  reçus et rapports, ainsi que des chemins de votre machine.
- Ailleurs, **Reprendre** retrouve les documents et les rapports du projet. La conversation de
  l'agent, gardée par son CLI, reste sur la première machine : l'éléphant repart de l'historique et
  relit les documents, avec un contexte moins complet. Il faut le même moteur, installé et connecté.
- Les commandes autorisées « pour cette action » ne sont pas partagées : chacun donne les siennes.
- Ne reprenez pas la même action à deux en même temps : ses fichiers entreraient en conflit.
- Décocher la case ne retire pas de git ce qui y est déjà ; EGM Office donne la commande.

**Sortir des relectures d'EGM Lite** : EGM Lite ne valide la checklist (avant
l'implémentation) ou le code (après) que sur une relecture sans aucun constat. Or un goldfish
neuf trouve presque toujours quelque chose. À partir de la 2e relecture, s'il ne reste aucun
bloquant (P0), l'éléphant propose donc aussi, jamais par défaut : corriger seulement les P0/P1
et contester les P2/P3 en l'état (ses raisons sont notées dans `egm_lite_checklist.md`), puis
continuer comme après une validation. Rien n'est appliqué sans que vous le choisissiez.

**Où en est le processus** : pour un brainstorm, une rédaction, une revue ou un resolve, une
frise dans la barre du haut montre le parcours habituel d'EGM : Brainstorm, Rédaction, Revue,
Résolution. Les étapes faites dans une action EGM Office précédente sont cochées : le brief dont
la rédaction est partie, la rédaction qui a écrit le document relu, la revue qui a écrit le
rapport résolu. Un clic sur une étape ouvre son document, s'il est dans le projet. Une étape faite ailleurs (dans le chat,
à la main) est en pointillés. Pendant une revue, des points et le nom de l'étape (« Revue 7/9 »,
« Revue critique ») montrent où elle en est. Une fois l'action terminée, elle nomme l'étape
suivante, que la carte « Et ensuite ? » prépare. Les autres workflows (EGM Lite, bootstrap,
rapport d'écarts) n'ont pas de frise. En panneau étroit, seule l'étape en cours garde son nom.

**Et ensuite ?** : quand une action se termine (ni arrêtée ni mise en pause), une carte
« Et ensuite ? » apparaît à côté du bureau. Elle suit le tableau « What to Run Next » d'EGM :
d'abord lire ce que l'action a écrit, puis l'étape habituelle. Après un brainstorm, rédiger la
conception à partir du brief. Après une rédaction enregistrée dans `docs/designs/`, la faire
relire par les goldfish. Après une revue, résoudre ses constats (ou la reprendre si elle s'est
arrêtée avant sa dernière étape). Après un resolve, la carte rappelle qu'une personne doit
approuver la conception avant l'implémentation ; après une revue dont les constats ont été
résolus en route, elle passe directement à cette suite. Si la conception a été corrigée depuis le
dernier passage des goldfish, elle propose d'abord de **faire relire le plan corrigé** : une
revue du plan d'implémentation seul, où les goldfish vérifient aussi que chaque objectif, parcours
et fichier appartient à une étape. Après cette seconde relecture, une nouvelle correction
donne un rappel, avec un bouton secondaire pour le faire relire encore. **Copier un prompt pour implémenter…** met dans
le presse-papiers un prompt à coller dans le chat de votre agent de codage : vérifier
l'environnement avant de coder, signaler ce que le plan a oublié de placer dans une étape,
vous demander si vous avez des choses à ajouter (langue du code, des commentaires…), ne
s'écarter du document (bibliothèque, technique, fonction) qu'avec votre accord, avancer dans
l'ordre du plan sans s'arrêter au milieu d'une étape, sauf question, et finir par un tableau de
conformité ;
**Voir le prompt** l'affiche dans la carte avant de le copier. La
carte propose ensuite de comparer le document au code une fois implémenté. Après EGM Lite, si sa checklist a encore des tâches à faire, la carte
propose de la lire puis de l'implémenter : une nouvelle action EGM Lite, avec « exec » déjà
écrit. Un bouton d'action ne lance rien : il prépare l'action avec ses
documents déjà choisis, et vous choisissez encore les modèles et la langue, comme d'habitude.
Comme pour les
questions de l'éléphant, un clic sélectionne un bouton (en bleu ; l'étape conseillée au départ) et
un clic sur le bouton sélectionné le valide.
**Plus tard** ferme la carte ; elle revient quand le bureau réaffiche une action terminée.

Une action mise en pause (« Pause Review », « je modifie le document moi-même »),
arrêtée ou interrompue par la fermeture de VS Code se reprend avec le bouton
**Reprendre** ou la commande **EGM Office: Reprendre une action EGM** : choisir
l'action, ajouter si besoin un message (« les modifications sont faites »). Le lead
repart sur la même session Copilot, avec les mêmes modèles et la même langue, relit
le document et poursuit l'étape en cours ; le journal précédent est réaffiché et
les goldfish déjà passés ne sont pas relancés.
Une action **terminée** (un brainstorm fini, par exemple) peut aussi être reprise : EGM
Office demande alors s'il faut **la consulter seulement** (journal, goldfish et documents
réaffichés, bureau endormi, rien ne se lance, aucune requête) ou **la compléter** (l'éléphant
reprend sa session avec votre message, comme une reprise ordinaire). Après « la compléter »,
**Annuler la reprise** ramène l'action terminée telle qu'elle était (journal, état, rapports
des goldfish) : sur la notification de fin de la reprise, arrêt compris (**Arrêter** puis
**Annuler la reprise** pour annuler tout de suite), ou dans la liste **Reprendre**. Les avis demandés
restent tels qu'ils sont, avec ce que vous y avez écrit depuis. L'éléphant
est arrêté s'il travaille encore ; les documents qu'il a modifiés entre-temps restent tels
quels (git pour les rétablir), et sa session garde le souvenir de la reprise. Quand la reprise
se termine d'elle-même, l'annulation n'est proposée que sur sa notification de fin.
Si l'action s'était arrêtée sur une question de l'éléphant (VS Code rechargé, **Arrêter**
pendant la question) et qu'aucun document du projet n'a changé depuis, la question est
réaffichée telle quelle, sans message de reprise : votre réponse est le premier tour de
l'éléphant, sur sa session, comme si rien ne s'était arrêté. Aucune requête n'est consommée
pour reprendre. Des commentaires `<!-- -->` ajoutés entre-temps dans les documents de
l'éléphant ne comptent pas comme un changement : la question revient, et « Ma réponse est en
commentaires » lui dit de les lire. Si un document a changé autrement, la reprise habituelle
s'applique (l'éléphant relit le document et repose sa question, ce qui coûte un tour).
Si l'action s'est arrêtée après votre réponse, pendant que l'éléphant y travaillait, la
reprise relance son tour (il réfléchit, c'est normal) et lui redonne cette réponse, pour
qu'elle ne soit pas perdue.
Après la réouverture de VS Code, le bureau réaffiche la dernière action du projet telle
qu'elle a été laissée (« en pause », « arrêtée », « interrompue (VS Code fermé) »…), avec
son journal, l'encart Éléphant et la liste Goldfish : les fichiers restent consultables
avant de reprendre.

**Depuis le chat Copilot.** EGM Office n'a pas d'outils pour le chat : on le pilote depuis
son bureau ou la palette de commandes. Installé avec ou sans EGM Office, l'agent `egm` du chat
(`/egm-review`…) reste l'éléphant dans le chat et lance ses goldfish par ses sous-agents
natifs ; il ne passe pas par le bureau. Une installation antérieure qui avait ajouté le skill
`egm-office` le retire à la prochaine mise à jour.

Le bouton **Aide** du bureau récapitule toutes ces commandes, les personnages, les
lumières et les réglages.

Réglages plus rares, dans les réglages de VS Code : `egmOffice.maxParallel` (goldfish au travail
en même temps, 8 par défaut) et `egmOffice.copilotPath` (chemin de Copilot CLI quand `copilot`
n'est pas trouvé). Les chemins des CLI, `egmOffice.elephantCommands` et les réglages d'Apprise se
fixent dans vos réglages utilisateur (ou ceux de la machine distante) : VS Code ignore ceux d'un
projet, qui pourrait sinon choisir le programme lancé.

`status --with-office` vérifie la version installée ; `uninstall --with-office`
retire aussi l'extension. Si VS Code échoue après la suppression des fichiers EGM,
relancez la même commande : en l'absence de manifeste, elle ne retire que l'extension.

### Choisir le moteur

L'éléphant et les goldfish tournent avec GitHub Copilot CLI (par défaut), Claude Code
ou Codex CLI : réglage `egmOffice.engine` (`copilot`, `claude` ou `codex`). L'installeur
le règle aussi : en mode interactif, il demande le moteur quand EGM Office est
installé ; en ligne de commande, `--office-engine copilot|claude|codex` (qui implique
`--with-office`). Le réglage est écrit dans `.vscode/settings.json` du projet (portée
`project`) ou dans vos réglages utilisateur de VS Code (portée `user`), sans toucher aux
autres réglages ni aux commentaires ; le manifeste garde le choix pour les
réinstallations. L'installeur vérifie la ligne de commande du moteur choisi, et celle-là
seule, et propose de l'installer si elle manque. Sans `--office-engine`, une
réinstallation ne touche pas au réglage.

Quand EGM Office installe EGM dans un projet (offre à l'ouverture, ou **EGM Office:
Initialiser un projet**), il demande aussi le moteur, après la portée : une liste indique
pour chacun s'il est installé sur la machine, le moteur actuel est présélectionné, et le
choix est enregistré pour le projet ou pour l'utilisateur selon la portée choisie.

Le moteur se change ensuite avec la commande **EGM Office: Changer le moteur** (même liste),
ou dans les paramètres de VS Code (**EGM Office › Engine**) ; il
vaut pour la prochaine action (une action reprise garde le sien). Une installation pour un
projet écrit le réglage dans `.vscode/settings.json`, qui l'emporte sur vos réglages
utilisateur : changez-le alors dans l'onglet **Espace de travail**. Quand la ligne de
commande du nouveau moteur est introuvable, EGM Office le signale aussitôt et propose de
l'installer (la commande s'exécute dans un terminal de VS Code, sous vos yeux), d'ouvrir sa
documentation ou de revenir à Copilot CLI. La connexion reste à faire ensuite
(`copilot` puis `/login`, `claude`, ou `codex login`).

```powershell
.\install.ps1 --scope project --project "C:\Projets\mon-projet" --office-engine claude
```

**Modèle réellement utilisé.** Un alias (`opus`, `sonnet`…) ou `auto` laisse le moteur choisir
la version. Dès que le moteur l'annonce, le journal l'écrit (« Modèle de l'éléphant :
claude-opus-5-5 (demandé : opus) », de même pour les goldfish) et l'en-tête l'affiche après
l'alias (`opus → claude-opus-5-5`). Au choix suivant du modèle, la liste rappelle la version
vue au dernier lancement pour chaque alias : une indication seulement, l'alias a pu avancer
depuis. Pour fixer une version : avec Claude Code, la liste propose aussi les noms complets
déjà vus (`claude-opus-5-5`, « Version vue derrière opus ») ; sinon, taper le nom complet avec
« Autre… », au format `claude-<famille>-<version>` (« Opus 5.5 » n'est pas compris).

### Moteur Claude Code

EGM Office peut faire tourner l'éléphant et les goldfish avec
[Claude Code](https://docs.claude.com/en/docs/claude-code/overview) au lieu de
GitHub Copilot CLI, toujours dans VS Code. Copilot CLI reste le moteur par défaut ;
pour changer, régler `egmOffice.engine` sur **Claude Code** (`"egmOffice.engine": "claude"`).

- **Prérequis** : Claude Code installé et connecté (lancer `claude` une fois). À défaut
  de `claude` dans le `PATH`, EGM Office essaie `~/.local/bin/claude`, puis le binaire
  fourni par l'extension **Claude Code for VS Code** ; `egmOffice.claudePath` force un
  exécutable précis. `doctor` signale Claude Code comme prérequis facultatif (son
  absence ne fait pas échouer la commande). Les fichiers EGM restent ceux installés
  par ce dépôt (`runtime/`, voir « Fichiers installés ») : l'éléphant reçoit leur chemin
  absolu et ignore les plugins ou skills EGM installés dans Claude Code.
- **Modèle** : au lancement, pour l'éléphant puis pour les goldfish (« Comme l'éléphant »
  ou un autre), `auto` (modèle par défaut de Claude Code, sans `--model`),
  `opus`, `sonnet`, `haiku` ou un autre nom saisi ; les derniers choix sont présélectionnés.
- **Commandes de l'éléphant** (`egmOffice.elephantCommands`, `ask` par défaut) : comme avec
  Copilot CLI, l'éléphant garde son terminal, mais **chaque commande attend votre accord**. Le cadre « L'éléphant veut
  lancer une commande » l'affiche telle qu'elle s'exécutera, avec sa raison ; « Autoriser » la
  lance, « Refuser » l'en empêche (avec, si vous voulez, un mot sur ce qu'il doit faire à la
  place). « Toujours autoriser pour cette action » lance la commande et toutes les suivantes
  de l'action (reprise comprise) sans redemander ; chacune reste notée dans le journal.
  Rien ne s'exécute sans réponse ; une commande encore en attente à l'arrêt de
  l'action est refusée. Lire et écrire des fichiers ne demande pas d'accord. Avec `never`,
  l'éléphant n'a pas de terminal et vous demande de lancer les commandes vous-même.
  Techniquement : `--permission-mode acceptEdits` et `--permission-prompt-tool`, qui confie
  chaque demande de permission à un petit serveur MCP d'EGM Office (`approval-mcp.mjs`).
- **Garanties** : l'éléphant tourne avec `claude -p` sans sous-agent (Task, Agent) ni skill ;
  il lit le paquet EGM (`--add-dir`) et écrit les livrables du projet. Son seul serveur MCP
  est celui des autorisations ; avec `never`, il n'en a aucun et n'a pas de terminal (Bash
  et PowerShell refusés, `--permission-mode bypassPermissions`). Chaque goldfish est un
  processus `claude -p` neuf, en **lecture seule** : terminal, Edit, Write, NotebookEdit et
  sous-agents refusés, session non conservée, `--permission-mode bypassPermissions` (ce sont
  les outils refusés qui bornent ce qu'il peut faire).
- **Reprise** : une action garde le moteur avec lequel elle a commencé (sa session
  n'existe que dans ce moteur) ; les actions des versions précédentes sont des actions
  Copilot.

### Moteur Codex CLI (expérimental)

Avec `"egmOffice.engine": "codex"`, l'éléphant et les goldfish tournent avec
[Codex CLI](https://developers.openai.com/codex/cli) (`codex exec`).

- **Prérequis** : Codex CLI installé (`npm install -g @openai/codex`), puis soit
  connecté (`codex login` : compte ChatGPT, ou clé d'API OpenAI facturée à l'usage),
  soit réglé sur un modèle local dans `~/.codex/config.toml` (fournisseur `lmstudio` ou
  `ollama`). Sous Windows, npm ne met que `codex.cmd` dans le `PATH` : EGM Office prend
  alors le binaire de l'installation npm ; `egmOffice.codexPath` force un exécutable.
  `doctor` signale Codex CLI comme prérequis facultatif.
- **Modèle** : `auto` (le modèle et le fournisseur de votre configuration Codex, sans
  `-m`) ou un nom saisi (`-m`), pour l'éléphant puis pour les goldfish.
- **Garanties** : la consigne passe par l'entrée standard et la réponse est le dernier
  message de Codex (événements `--json`). Sous-agents, plugins (dont un plugin EGM
  installé dans Codex), hooks, apps, navigateur et contrôle de l'ordinateur sont
  désactivés ; aucune approbation n'est demandée (`approval_policy="never"`). Les
  goldfish tournent dans le bac à sable `read-only`, sans session conservée
  (`--ephemeral`). L'éléphant tourne dans le bac à sable `workspace-write` (écriture
  limitée au projet, sans réseau). **Limite** : Codex lit les fichiers par son terminal,
  qui ne peut donc pas être retiré ; avec `egmOffice.elephantCommands = never` (ou sans
  app-server, voir ci-dessous), l'éléphant a pour consigne de ne s'en servir que pour lire
  et de vous confier les commandes du workflow (tests, `git diff`…), comme avec les autres
  moteurs.
- **Commandes de l'éléphant** (`egmOffice.elephantCommands`, `ask` par défaut) : comme avec
  les autres moteurs, **chaque commande attend votre accord** dans le cadre « L'éléphant veut
  lancer une commande » (« Autoriser », « Refuser » avec un mot, « Toujours autoriser pour
  cette action »). `codex exec` ne pouvant rien demander, l'éléphant passe alors par
  `codex app-server` (expérimental chez Codex, version 0.175 ou plus), un processus par tour,
  sur le même fil, « Reprendre » compris, même pour une action commencée avec `codex exec`.
  Le fil tourne avec la politique d'approbation `untrusted`, revue par vous et jamais par le
  relecteur automatique de Codex. Codex lance de
  lui-même, sans rien demander, les commandes de lecture qu'il juge sûres (`cat`, `ls`, `grep`…),
  y compris sur des fichiers hors du projet. Pour celles qu'il soumet, EGM Office n'accepte sans
  vous qu'une simple lecture, seule et sans ambiguïté, de fichiers du projet ou du paquet EGM, comme
  les modifications de fichiers du projet, sauf dans `.git`, `.vscode`, `.idea`, `.codex`, `.claude`, `.husky` et `.mcp.json` ; sous Windows, où Codex ne reconnaît aucune commande
  passée par `cmd.exe` ou PowerShell, EGM Office laisse passer de même un `type`, `Get-Content`, `dir`, `ls`, `findstr` ou `rg`
  seul (sans `&`, `|`, redirection, variable, parenthèse ni `~`)
  sur des fichiers du projet ou du paquet EGM ; les autres s'affichent sans l'enveloppe du
  terminal (`pwsh -Command`, `cmd /c`). Les lectures qui
  parcourent aussi les sous-dossiers (`dir /s`, `-Recurse`) sont demandées : elles peuvent suivre un
  lien hors du projet. **Le bac à sable `workspace-write` ne protège pas de ce que vous autorisez** :
  quand il bloque une commande autorisée (écriture hors du projet, réseau…), Codex la relance sans
  lui, sans rien demander avant sa version 0.179 ; depuis, il redemande, et le cadre le dit. Une
  modification de fichier autorisée est relancée ainsi dans toutes ces versions. Un refus laisse Codex continuer
  son tour sans la commande, votre raison lui étant transmise ; si Codex n'offre que
  « annuler », son tour s'arrête et EGM Office le relance avec votre raison. Sans app-server
  utilisable (Codex trop ancien), l'éléphant reste en `codex exec`, sans commande approuvée.
  Les goldfish restent en `codex exec`, en lecture seule.
- **Windows** : le bac à sable de Codex tourne en mode `unelevated` (sans droits
  administrateur). Le PowerShell 7 du Microsoft Store (alias `WindowsApps\pwsh.exe`) ne
  démarre pas dans ce bac à sable (« CreateProcessAsUserW failed: 5 ») : EGM Office retire
  les dossiers `WindowsApps` du `PATH` de Codex, mais Codex CLI 0.175 prend cet alias quand
  même. Quand il existe, la consigne de l'éléphant et des goldfish leur fait donc lancer
  leurs commandes avec `cmd.exe` (paramètre `shell` de Codex).
  Dans ce bac à sable, Windows PowerShell tourne en mode de langage restreint et
  `Get-Content` (ou `cat`) abîme les accents : la consigne de Codex lui fait lire les
  fichiers avec `cmd /c type` ou `rg`, qui gardent l'UTF-8.
- **Modèle local** : `openai/gpt-oss-20b` dans LM Studio fait tourner le moteur mais suit EGM
  de façon inégale (étapes sautées, fichiers non lus) ; les modèles dont le template n'accepte
  qu'un message système (Qwen 3.5, par exemple) échouent avant de répondre. Un modèle servi par
  Strata (`qwen4-35b-a3b-compact`) a mené un brainstorm complet : voir
  [Modèle local](#modèle-local-strata-qwen4) ci-dessous.
- **Session** : Codex choisit lui-même l'identifiant de session ; EGM Office le lit au
  premier tour et l'inscrit dans `run.json`. Une session Codex disparue (« no rollout
  found for thread id ») est reprise dans une nouvelle session, comme pour les autres
  moteurs.

#### Modèle local (Strata, Qwen4…)

EGM Office peut tourner sur un modèle local servi par une API compatible OpenAI, par
exemple Strata avec `qwen4-35b-a3b-compact`, à travers le moteur
**Codex CLI**. Essayé avec Codex CLI 0.177 sous Windows : brainstorm complet (questions,
vague de 7 goldfish, synthèse, brief).

1. **Le catalogue du modèle.** Codex ne donne son outil d'écriture de fichiers
   (`apply_patch`) qu'aux modèles qu'il connaît. Sans lui, l'éléphant s'épuise en commandes
   pour écrire ses fichiers. Générez une fiche pour votre modèle à partir du catalogue livré
   avec votre Codex (à refaire après une mise à jour de Codex). Sous Windows (PowerShell) :

   ```powershell
   $model = 'qwen4-35b-a3b-compact'
   [Console]::OutputEncoding = [Text.Encoding]::UTF8
   $catalog = codex debug models --bundled | ConvertFrom-Json
   $entry = $catalog.models | Where-Object { $_.slug -eq 'gpt-5.5' } | Select-Object -First 1
   if (-not $entry) { $entry = $catalog.models[0] }
   $entry.slug = $model
   $entry.display_name = "$model (local)"
   $entry.description = 'Local model'
   $entry.apply_patch_tool_type = 'freeform'
   $entry.priority = 99
   $entry.additional_speed_tiers = @()
   $entry.service_tiers = @()
   $entry.upgrade = $null
   $entry.availability_nux = $null
   $entry.model_messages = $null
   [IO.File]::WriteAllText("$HOME\.codex\local-models.json", (@{ models = @($entry) } | ConvertTo-Json -Depth 50))
   ```

   Sous macOS ou Linux :

   ```bash
   codex debug models --bundled | python3 -c "import json,sys; m='qwen4-35b-a3b-compact'; c=json.load(sys.stdin)['models']; e=next((x for x in c if x['slug']=='gpt-5.5'),c[0]); e.update(slug=m,display_name=m+' (local)',description='Local model',apply_patch_tool_type='freeform',priority=99,additional_speed_tiers=[],service_tiers=[],upgrade=None,availability_nux=None,model_messages=None); json.dump({'models':[e]},open(sys.argv[1],'w',encoding='utf-8'))" ~/.codex/local-models.json
   ```

2. **La configuration de Codex** (`~/.codex/config.toml`) :

   ```toml
   model_provider = "strata"
   model = "qwen4-35b-a3b-compact"
   model_catalog_json = 'C:\Users\<vous>\.codex\local-models.json'   # ~/.codex/local-models.json sous macOS/Linux
   
   [model_providers.strata]
   name = "Strata"
   base_url = "http://127.0.0.1:47831/v1"   # l'adresse de votre serveur
   env_key = "STRATA_API_KEY"
   wire_api = "responses"
   ```

   `wire_api = "responses"` suppose que le serveur accepte `/v1/responses` (c'est le cas de
   Strata). Attention : ce catalogue **remplace** les modèles OpenAI de Codex ; commentez
   `model_catalog_json` pour les retrouver.

3. **La clé du serveur**, dans une variable d'environnement (jamais dans le fichier), puis
   redémarrez VS Code :

   ```powershell
   [Environment]::SetEnvironmentVariable('STRATA_API_KEY', '<votre clé>', 'User')
   ```

4. **Dans VS Code** : `"egmOffice.engine": "codex"` (ou **EGM Office: Changer le moteur**),
   puis le modèle `auto` pour l'éléphant et les goldfish au lancement d'une action.

Le modèle doit gérer les appels d'outils et un grand contexte (au moins 64 k jetons chargés).
Sous Windows, Codex essaie souvent d'abord le PowerShell du Microsoft Store, refusé par son bac
à sable ; le modèle reprend avec `cmd`. Un modèle local peut être lent : un goldfish arrêté
avec « délai dépassé » a dépassé `egmOffice.goldfishTimeoutMinutes` (25 minutes par défaut) ;
montez ce réglage, par exemple à 60.

## Fichiers Installés

| Portée | Contenu EGM | Skills | Agents VS Code |
| --- | --- | --- | --- |
| Projet | `.github/egm-copilot/runtime/` | `.github/skills/egm-*/` | `.github/agents/egm*.agent.md` |
| Utilisateur | `~/.copilot/egm-copilot/runtime/` | `~/.copilot/skills/egm-*/` | `~/.copilot/agents/egm*.agent.md` |

`~` désigne votre dossier personnel (`%USERPROFILE%` sous Windows).
Le harness Copilot de VS Code utilise ces dossiers natifs sans configuration.
L'ancien harness Local de VS Code utilise un stockage de profil différent et
est annoncé comme obsolète. Pour ce mode uniquement, un dossier d'agents
personnalisé peut être indiqué, par exemple son dossier de prompts :

```bash
bash ./install.sh --scope user --vscode-prompts-dir "/chemin/profil/prompts"
```

L'option `--vscode-prompts-dir` est aussi acceptée par le script PowerShell.
Exemples historiques de profils Local : `~/.config/Code/User/prompts` sous Linux
et `%APPDATA%\Code\User\prompts` sous Windows. Préférer les dossiers natifs
et le harness Copilot pour les versions récentes de VS Code.
En SSH, WSL ou conteneur, préférer la portée projet et exécuter l'installation
dans l'environnement du workspace. Aucune modification de `settings.json`,
`AGENTS.md` ou des instructions Copilot existantes n'est effectuée.
Éviter d'installer les mêmes noms à la fois au niveau projet et utilisateur.

Le runtime conserve `skills/`, `agents/`, `resources/`, `docs/`, `assets/`,
les profils Copilot amont, `plugin.json`, `README.md` et `LICENSE`.
Les skills visibles dans VS Code sont de petits points d'entrée vers ce runtime,
pas une réécriture des workflows. Les liens projet restent valides après un
déplacement du projet. Ne pas ignorer le runtime si l'installation projet doit
être partagée par Git ; le partager intégralement avec les agents et skills.

## Version, Mise À Jour Et Suppression

Le téléchargement est fixé au commit EGM
`95a088f4348798a1e0053d026d27d9b4b81ec613` (tag `v0.2.0`), et non à la branche `main`.
Git vérifie le commit obtenu ; le manifeste local enregistre la révision et
les empreintes SHA-256 des fichiers. Le SHA choisi n'est pas une signature de
l'éditeur. Examiner une nouvelle révision avant de l'utiliser :

```bash
python3 -m egm_copilot install --scope project --project "/chemin/mon-projet" --revision <SHA_COMPLET_40_CARACTERES>
python3 -m egm_copilot status --scope project --project "/chemin/mon-projet"
python3 -m egm_copilot uninstall --scope project --project "/chemin/mon-projet"
```

Ces commandes s'exécutent depuis ce dépôt ; sous Windows, remplacer `python3`
par `py -3`. Pour la portée globale, remplacer `--scope project --project ...`
par `--scope user` et réutiliser `--vscode-prompts-dir` si personnalisé.

Relancer l'installation met à jour les fichiers gérés, sans les autres fichiers.
Un fichier préexistant non géré ou un fichier géré modifié provoque un refus
avant toute écriture/suppression. Sauvegarder puis déplacer le fichier en conflit
ou restaurer consciemment sa version installée avant de recommencer. Il n'y a
pas d'option d'écrasement forcé. Ne pas lancer deux installations simultanées.
`status` vérifie les fichiers gérés et sort avec le code 1 s'ils sont modifiés
ou manquants. Relancer l'installation restaure les fichiers gérés manquants.

Pour installer hors ligne depuis une copie complète et de confiance d'EGM :

```bash
bash ./install.sh --project "/chemin/mon-projet" --source "/chemin/elephant-goldfish-model"
```

Cette copie est marquée `local-unverified` : le package ne prétend pas vérifier
son commit ou son origine. Les scripts ne sont pas exécutés lors de l'installation.

### Suivre les évolutions d'EGM (mainteneurs)

Pour savoir si Google a publié une nouvelle version et ce qu'elle change pour
l'adaptateur :

```bash
python3 -m egm_copilot.upstream --target latest
```

Le code de sortie vaut 0 si la révision épinglée est la dernière version, 10 sinon.
Dans ce cas, le rapport liste les skills et personas ajoutés ou retirés (bloquants
pour l'installation), les normes de documents modifiées, les fichiers amont dont
dépendent le guide d'adaptation et EGM Office, et les actions EGM Office à
ajouter. `--target head` compare avec la branche `main` de l'amont. `--json`
affiche le rapport au format JSON ou, si EGM est à jour, un objet contenant
`target`, `sha` et `update_available: false`.

La procédure complète (adapter, mettre à jour l'épinglage et le README, vérifier,
livrer sur une branche) est décrite dans la skill
[`egm-upstream-update`](.claude/skills/egm-upstream-update/SKILL.md), utilisable
par Claude Code et GitHub Copilot : demander par exemple « mets à jour EGM ».
L'action GitHub `EGM upstream check` lance la comparaison chaque lundi et ouvre
une issue par nouvelle version, sans rien modifier dans le dépôt.

## Encodage UTF-8

La documentation et les fichiers texte générés utilisent UTF-8 sans BOM.
Les accents sont conservés dans les livrables français, les noms de fichiers,
les chemins et les manifestes JSON. Les ressources EGM sont copiées octet pour
octet, sans conversion de leur encodage d'origine.

Le fichier `.editorconfig` fixe UTF-8 pour les éditeurs compatibles. Les règles
Git conservent les fins de ligne LF des scripts Bash et CRLF des scripts
PowerShell. Les scripts d'installation restent en ASCII, compatible UTF-8,
pour ne pas nécessiter de BOM sous Windows PowerShell 5.1.

## Distribution Python

Les scripts fonctionnent sans installation pip. Le projet est aussi un package
Python installable dans un environnement virtuel et distribuable en wheel :

```bash
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/egm-copilot install --scope user
```

Sous Windows, les exécutables du venv sont dans `.venv\Scripts\`.
Pour construire les distributions : `python -m pip install build` puis
`python -m build`. Aucun paquet n'est publié automatiquement sur PyPI.
La wheel contient l'installateur, pas EGM : utiliser le réseau ou `--source`.

## Vérification Et Limites

```bash
python3 -m unittest discover -s tests -v
bash -n install.sh
```

La CI exécute les tests sur Linux et Windows, valide le lanceur disponible et
construit une wheel et une archive source. Les tests utilisent des répertoires
temporaires, pas vos réglages personnels. Les tests hors ligne n'appellent aucun
modèle. PowerShell est testé par la CI Windows, pas nécessairement sur la machine
de développement Linux.

Après installation, vérifier dans `Chat: Open Customizations` la présence des
huit skills et des neuf profils d'agent, puis lancer un petit workflow.
Les huit reviewers sont cachés du sélecteur principal et disponibles seulement
comme sous-agents. Examiner les outils effectivement exposés : les reviewers
doivent être limités à `read` et `search`. S'ils manquent ou si la délégation
native n'est pas disponible, interrompre la revue plutôt que la simuler.

Un nouveau contexte n'exclut pas les instructions utilisateur/projet et ne
constitue pas un bac à sable de fichiers. L'exclusion de ces instructions et
l'isolation réelle ne sont pas garanties. Un workflow EGM et une revue ne
remplacent ni les tests ni l'approbation humaine.

EGM est distribué en amont sous Apache-2.0 ; sa licence accompagne chaque
runtime installé. Ce projet d'intégration n'est pas un produit officiel Google,
GitHub ou Microsoft. Voir les [instructions VS Code](https://code.visualstudio.com/docs/copilot/customization/custom-agents),
les [skills](https://code.visualstudio.com/docs/copilot/customization/agent-skills)
et les [limites de l'adaptateur amont](https://github.com/google/elephant-goldfish-model/blob/95a088f4348798a1e0053d026d27d9b4b81ec613/docs/copilot.md).

## Licence

Ce projet (installeur `egm-copilot` et extension EGM Office) est distribué sous la
[licence Apache 2.0](LICENSE) ; voir aussi [NOTICE](NOTICE). EGM, inclus dans
l'archive des releases, est distribué en amont sous la même licence, avec son propre
fichier `LICENSE`.
