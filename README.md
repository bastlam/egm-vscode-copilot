<div align="right">

[English](README.en.md) | **Français**

</div>

<p align="center"><img src="office/media/icon.png" width="96" alt="EGM Office : un goldfish en pixel art"></p>

# EGM Office : EGM dans VS Code

[Elephant-Goldfish Model (EGM)](https://github.com/google/elephant-goldfish-model) aide à
explorer une idée, rédiger une spécification et la faire relire par des relecteurs qui
partent chacun d'un contexte neuf. **EGM Office** est une extension VS Code qui installe EGM
dans votre projet et montre le travail dans un bureau animé : l'éléphant mène l'action, les
goldfish relisent, et vous validez les étapes en un clic. Elle ne contient pas de modèle
d'IA : elle s'appuie sur GitHub Copilot CLI, Claude Code ou Codex CLI.

![Démo d'EGM Office, revue : l'éléphant attend la validation de l'étape 7, les goldfish ont laissé leurs constats et leurs enveloppes](docs/images/egm-office-review.png)

<details>
<summary>Le bureau pendant un brainstorm : les goldfish au travail, l'éléphant qui fait le tour</summary>

![Démo d'EGM Office, brainstorm : les goldfish à leur poste, le premier rapport arrivé, l'éléphant et Willy, le personnage au bonnet d'âne, qui se promènent](docs/images/egm-office-brainstorm.png)

</details>

Ces captures viennent de la **démo** intégrée : aucun modèle n'y est appelé.

> Installation sans l'extension, agent `egm` dans le chat Copilot, moteurs, réglages,
> fichiers installés et limites : voir le **[guide détaillé](GUIDE.md)**.

## Démarrage rapide

### 1. Vérifier les prérequis

- VS Code
- Python 3.10+
- Un moteur installé et connecté : **GitHub Copilot CLI** (`copilot`, par défaut),
  Claude Code (`claude`) ou Codex CLI (`codex`)

Sous Linux ou macOS :

```bash
python3 --version
code --version
copilot --version
```

Sous Windows, Python peut être détecté avec `py -3`.

### 2. Installer l'extension

Téléchargez `egm-office-<version>.vsix` depuis la
[dernière release](https://github.com/bastlam/egm-vscode-copilot/releases/latest), puis
installez-le dans VS Code :

- faites glisser le fichier `.vsix` dans la vue **Extensions**, puis confirmez ;
- ou, dans la vue Extensions, cliquez sur **…** › **Installer à partir du VSIX…** ;
- ou en ligne de commande :

  ```bash
  code --install-extension egm-office-<version>.vsix
  ```

L'extension installe ensuite EGM dans le projet ouvert : aucun script, clonage ni réglage
manuel, et sans connexion internet si Python 3.10+ est installé (EGM est livré dans le VSIX). Elle se met à jour toute seule depuis les releases (une fois par jour, ou avec
**EGM Office: Rechercher une mise à jour**).

### 3. Essayer sans modèle

Ouvrez la palette (`Ctrl+Maj+P`, `Cmd+Maj+P` sur macOS) et lancez **EGM Office: Démo** :
un brainstorm ou une revue joués dans le bureau, sans modèle ni jeton.

### 4. Lancer une action

1. Ouvrez le projet cible dans VS Code (si les commandes EGM Office n'apparaissent pas
   encore, exécutez **Developer: Reload Window**).
2. Lancez **EGM Office: Lancer une action EGM** depuis la palette, ou cliquez sur
   **Lancer une action** dans le bureau.
3. Choisissez l'action, le modèle de l'éléphant, celui des goldfish et la langue.
4. Donnez ce que l'action demande :
   - pour une **revue**, choisissez le document dans la liste des fichiers Markdown du projet ;
   - pour un **brainstorm**, tapez l'idée dans le bureau, sur autant de lignes que
     nécessaire (`Ctrl+Entrée` pour lancer).
5. Suivez le travail dans le bureau. Quand l'éléphant pose une question, répondez avec les
   boutons ou en texte libre ; **Demander à Willy** ouvre une conversation avec Willy, le
   personnage au bonnet d'âne, qui lit le projet et vous aide à répondre (chaque message
   coûte une requête) ; **Demander l'avis de quelqu'un** prépare un document à envoyer à la
   personne concernée. Cliquez sur un goldfish ou son poste pour lire ses constats.

### 5. Personnaliser

- **Thème du bureau** : **EGM Office: Changer le thème du bureau** propose « Aléatoire »
  (par défaut), trois bureaux (classique, moderne et clair, tamisé et sombre) et « Aucun
  thème », sans animation. « Plus de thèmes… » installe le
  [pack de thèmes](https://github.com/bastlam/egm-office-theme_pack) : forêt, vaisseau, navire pirate, Far West et une vingtaine
  d'autres pièces.
- **Moteur** : demandé à l'installation d'EGM dans un projet, puis **EGM Office: Changer le
  moteur** (GitHub Copilot CLI, Claude Code ou Codex CLI).
- **Langues** : `egmOffice.uiLanguage` pour l'interface, `egmOffice.language` pour les
  échanges et les livrables.
- **Réglages** : la **roue dentée** du bureau, à droite d'**Aide**, réunit les plus utiles :
  langues, thème, style de dessin, taille du texte, notifications.
- **Aide** : le bouton **Aide** du bureau résume les commandes, les personnages et les réglages.

## Pour aller plus loin

Le [guide détaillé](GUIDE.md) couvre notamment :

- l'[installation sans l'extension](GUIDE.md#installation-sans-clone-releases), par script ;
- l'[agent `egm` dans le chat Copilot](GUIDE.md#dans-vs-code) et ses commandes ;
- [EGM Office](GUIDE.md#egm-office-facultatif-expérimental) en détail : reprise, aide de Willy,
  avis d'une autre personne, commentaires pour l'éléphant, thèmes ;
- le [choix du moteur](GUIDE.md#choisir-le-moteur) (Copilot CLI, Claude Code, Codex CLI) ;
- la [mise à jour et la suppression](GUIDE.md#version-mise-à-jour-et-suppression) ;
- les [vérifications et limites](GUIDE.md#vérification-et-limites).

Les évolutions de chaque version sont dans le [journal des modifications](CHANGELOG.md).

## Licence

[Apache-2.0](LICENSE).
