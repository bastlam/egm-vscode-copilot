# Quickstart EGM Office

Ce parcours installe EGM et son bureau animé dans VS Code pour un seul projet.

## 1. Vérifier les prérequis

- Python 3.10+
- VS Code avec GitHub Copilot connecté
- GitHub Copilot CLI installé et connecté (`copilot`) — option par défaut

Sous Linux ou macOS :

```bash
python3 --version
code --version
copilot --version
```

Sous Windows, Python peut être détecté avec `py -3`.

## 2. Installer

Téléchargez `egm-office-<version>.vsix` depuis la [dernière release](https://github.com/bastlam/egm-vscode-copilot/releases/latest), puis installez-le dans VS Code :

- faites glisser le fichier `.vsix` dans la vue **Extensions** de VS Code, puis confirmez l'installation ;
- ou cliquez dans la vue Extensions sur **…** › **Installer à partir du VSIX…** et choisissez le fichier ;
- ou installez-le en ligne de commande :

  ```bash
  code --install-extension egm-office-<version>.vsix
  ```

L'extension installe ensuite automatiquement EGM dans le projet ouvert :
aucun script, clonage ni autre réglage manuel n'est nécessaire.

## 3. Lancer une action

1. Ouvrir le projet cible dans VS Code.
2. Exécuter **Developer: Reload Window**.
3. Ouvrir la palette avec `Ctrl+Maj+P` (`Cmd+Maj+P` sur macOS).
4. Rechercher **EGM Office: Lancer une action EGM**.
5. Choisir une action, puis saisir ses arguments.

Pour une première revue, choisissez `review` et donnez le chemin du document
à examiner, par exemple `docs/design.md`. EGM Office affiche l'avancement dans
son bureau animé et vous demande de valider les étapes demandées.

## 4. Essayer sans modèle

Depuis la palette, lancez **EGM Office: Démo** pour voir une revue ou un
brainstorm simulé. Aucun modèle ni jeton n'est utilisé.

La configuration complète, les autres moteurs et les options hors Office sont
dans le [README](README.md).
