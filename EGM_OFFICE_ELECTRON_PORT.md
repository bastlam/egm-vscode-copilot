# Portage d'EGM Office sous Electron

**Date :** 2026-12-13  
**Statut :** proposition technique  
**Portée :** application Electron desktop permettant de lancer, suivre, reprendre et arrêter les actions EGM Office.

## 1. Objectif

Le port Electron doit conserver le moteur EGM Office actuel tout en remplaçant uniquement la couche hôte VS Code.

Le port doit conserver :

- `OfficeRun` ;
- les adaptations Copilot CLI, Claude Code et Codex CLI ;
- les processus Goldfish ;
- les vagues de relecture ;
- les sessions de l'éléphant ;
- les questions humaines ;
- les approbations de commande ;
- Willy ;
- les fichiers de journal ;
- les rapports ;
- la reprise après interruption ;
- l'interface HTML/CSS/JavaScript du panneau ;
- les workflows EGM installés.

Le port ne doit pas :

- réimplémenter les workflows EGM ;
- modifier les contrats principaux des agents ;
- porter les outils Copilot Chat ;
- porter `egmOffice_start`, `egmOffice_resume`, `egmOffice_answer`, `egmOffice_status` et `egmOffice_stop` ;
- conserver `@egm-office` ou les participants VS Code ;
- porter `egmGoldfish` comme outil du chat ;
- ouvrir une intégration Electron dans Copilot Chat.

La première version peut être Electron uniquement. Copilot Chat reste disponible dans VS Code indépendamment de cette application.

## 2. Résultat attendu

La nouvelle application fournit :

- une fenêtre principale ;
- la sélection d'un dossier projet ;
- le choix du workflow ;
- la saisie des arguments ;
- le choix du moteur ;
- le choix des modèles ;
- le choix de la langue ;
- le lancement d'une action ;
- les états Goldfish en temps réel ;
- les questions de l'éléphant ;
- les approbations de commande ;
- Willy pendant les questions ;
- la reprise d'une action ;
- l'arrêt d'une action ;
- l'export du journal ;
- l'ouverture des documents dans l'éditeur configuré ;
- les notifications desktop ;
- les mises à jour Electron ;
- la restauration de la dernière action du projet.

## 3. Architecture proposée

```text
Electron main process
  |
  +-- Project/session manager
  +-- OfficeRun adapter
  +-- Copilot/Claude/Codex process manager
  +-- Secure filesystem API
  +-- Notifications
  +-- Auto-update
  |
  +-- IPC
          |
          +-- Electron preload
                  |
                  +-- Renderer / existing EGM Office panel
```

### 3.1 Processus principal

Le processus principal Electron doit posséder :

- les instances `OfficeRun` ;
- les processus CLI enfants ;
- les accès au système de fichiers ;
- les fenêtres Electron ;
- les notifications ;
- les mises à jour ;
- les dialogues natifs ;
- les sessions et configurations persistantes ;
- la supervision du cycle de vie.

Le renderer ne doit jamais recevoir de Node intégré ni obtenir un accès direct aux modules Electron sensibles.

### 3.2 Preload

Le preload expose une API minimale au renderer.

Exemple conceptuel :

```ts
window.egm = {
  start(request),
  resume(request),
  answer(answer),
  stop(),
  status(),
  pickProject(),
  pickFile(request),
  exportJournal(request),
  openFile(request),
  askHelper(request),
};
```

Chaque méthode IPC doit être déclarée avec une validation stricte de son entrée.

### 3.3 Renderer

Le renderer peut reprendre l'essentiel de :

- `office/media/panel.js`
- `office/media/office.html`
- `office/media/office.css`
- `office/media/scene.js`
- `office/media/themes/`
- `office/media/sprites.js`
- `office/media/i18n.js`
- `office/media/markdown.js`

Il faut remplacer la mécanique `acquireVsCodeApi()` par un client IPC Electron.

### 3.4 Adaptateur de moteur

Créer une interface d'hôte pour isoler Electron de `OfficeRun` :

```ts
interface OfficeHost {
  emitEvent(event): void;
  emitActivity(activity): void;
  askAnswer(prompt): Promise<string>;
  askApproval(request): Promise<ApprovalAnswer>;
  openPanel(run): void;
  notify(event): void;
}
```

Cette abstraction reste optionnelle si le premier port peut appeler directement `OfficeRun`. Elle devient utile si l'application Electron doit rester indépendante de VS Code.

## 4. Modules à conserver

Les modules suivants peuvent être réutilisés avec peu ou pas de modification :

| Module | Réutilisation |
|---|---|
| `office/engine/engine.ts` | Directe |
| `office/engine/copilot.ts` | Directe |
| `office/engine/acp.ts` | Directe |
| `office/engine/codex-server.ts` | Directe |
| `office/engine/claude` | Directe |
| `office/engine/helper.ts` | Directe |
| `office/engine/protocol.ts` | Directe |
| `office/engine/activity.ts` | Directe |
| `office/restore.cjs` | Directe |
| `office/transcript.cjs` | Directe |
| `office/media/markdown.js` | Directe |
| `office/media/panel.js` | Avec remplacement du bridge |
| `office/media/office.html` | Avec remplacement du bridge |
| `office/media/office.css` | Directe |

## 5. Modules à remplacer

| Surface VS Code | Remplacement Electron |
|---|---|
| `vscode.window.createWebviewPanel` | `BrowserWindow` |
| `webview.postMessage` | IPC `main -> renderer` |
| `onDidReceiveMessage` | handlers IPC `renderer -> main` |
| `vscode.workspace.workspaceFolders` | dossier principal sélectionné |
| `vscode.workspace.getConfiguration` | store Electron ou JSON local |
| `vscode.window.showQuickPick` | composants React/HTML ou native menus |
| `vscode.window.showOpenDialog` | `dialog.showOpenDialog` |
| `vscode.window.showSaveDialog` | `dialog.showSaveDialog` |
| `vscode.window.showInformationMessage` | notifications native ou panneau |
| `vscode.env.openExternal` | `shell.openExternal` |
| `vscode.Uri` | chemins Node |
| `vscode.commands.executeCommand` | menus Electron ou IPC |
| `vscode.lm.registerTool` | supprimé |
| `vscode.LanguageModelTool` | supprimé |
| VS Code configuration `egmOffice.*` | configuration Electron avec migration optionnelle |

## 6. Pont IPC

Remplacer les messages du panneau par des IPC nommés.

### Événements vers le renderer

- `egm:event`
- `egm:activity`
- `egm:reset`
- `egm:restore`
- `egm:usage`
- `egm:helper.reply`
- `egm:notification`
- `egm:version`

### Actions depuis le renderer

- `egm:start`
- `egm:resume`
- `egm:answer`
- `egm:stop`
- `egm:approval`
- `egm:pick-project`
- `egm:pick-file`
- `egm:open-file`
- `egm:export`
- `egm:helper.start`
- `egm:helper.follow`
- `egm:helper.stop`

Tous les chemins reçus doivent être résolus et validés dans le processus principal.

## 7. Sécurité Electron

La configuration minimale recommandée est :

```js
new BrowserWindow({
  webPreferences: {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    preload: join(__dirname, 'preload.cjs'),
  },
});
```

Contraintes obligatoires :

- aucune `shell: true` ;
- aucun accès Node intégré dans le renderer ;
- aucun chemin arbitraire retourné au renderer ;
- aucun `executeJavaScript` alimenté par les données ;
- aucune commande IPC acceptant directement des arguments shell ;
- validation des modèles, workflows, chemins et longueurs ;
- journalisation sans contenu sensible ;
- CSP compatible avec les scripts locaux ;
- notifications sans secret ni contenu externe par défaut ;
- timeout sur les IPC potentiellement bloquants ;
- séparation explicite des chemins autorisés.

Les commandes du moteur suivent les règles existantes :

- `elephantCommands = ask` : approbation humaine ;
- `elephantCommands = never` : aucune commande ;
- Claude/Copilot/Codex : les flags actuels restent obligatoires ;
- Goldfish : toujours read-only.

## 8. Configuration

Créer un fichier utilisateur Electron, par exemple :

```text
<electron-user-data>/config.json
```

Ou utiliser `electron-store`, uniquement si le bénéfice est démontré.

La configuration minimale contient :

- `engine`
- `language`
- `uiLanguage`
- `elephantModel`
- `goldfishModel`
- `maxParallel`
- `elephantCommands`
- `theme`
- `fontSize`
- `notifications`
- `lastProject`
- `skippedUpdate`

Migration optionnelle des paramètres `egmOffice.*` provenant de VS Code :

- lire les paramètres existants ;
- importer uniquement les clés reconnues ;
- ne pas écraser les valeurs Electron existantes ;
- annoncer explicitement les réglages migrés.

## 9. Persistance

Conserver le format actuel :

```text
<projet>/.egm-office/
  runs/
    <run-id>/
      run.json
      events.jsonl
      dispatch/
      results/
      lead-turn-*.md
      help/
  chat/
```

Étendre uniquement si nécessaire :

- `app.json` pour les préférences Electron ;
- `projects.json` pour les projets récents ;
- un index local des sessions ;
- une table d'état temporaire pour les processus actifs.

Avant la correction des écritures atomiques, le port doit au minimum :

- écrire `run.json` via fichier temporaire puis renommage ;
- écrire les fichiers de configuration via fichier temporaire puis renommage ;
- ajouter un identifiant unique aux mises à jour d'état ;
- détecter les événements incomplets ;
- afficher les runs `running` comme interrompus après redémarrage.

## 10. Gestion du cycle de vie

### Fermeture normale

À la fermeture demandée :

1. avertir si une action est active ;
2. demander stop/reprendre/quitter ;
3. appeler `OfficeRun.stop()` ;
4. arrêter les procès fils ;
5. attendre les terminaux déjà actifs ;
6. enregistrer l'état ;
7. fermer les fenêtres.

### Fermeture inattendue

Au démarrage suivant :

- lire `run.json` ;
- marquer les runs `running` comme interrompus ;
- afficher la question en attente si elle reste valide ;
- proposer Reprendre ou seulement Consulter ;
- ne jamais annoncer un run terminé comme actif.

### Relance

La relance Electron doit :

- retrouver le dossier projet ;
- retrouver `runDir` ;
- appeler la reprise existante ;
- réutiliser la session de l'éléphant ;
- réutiliser les mêmes modèles ;
- ne pas rejouer les Goldfish déjà terminés.

## 11. Annulation des processus

Electron doit gérer explicitement les processus enfants avec des groupes ou familles de processus.

Comportement recommandé :

1. envoyer un signal d'arrêt au processus direct ;
2. attendre une période courte ;
3. terminer les enfants restants ;
4. nettoyer les fichiers temporaires ;
5. supprimer les sessions temporaires Copilot Goldfish ;
6. enregistrer l'état `stopped`.

Sur Windows, utiliser un mécanisme adapté aux processus Job Object ou `taskkill /T` uniquement si testé dans l'isolat Electron.

Sur Linux/macOS, utiliser un groupe de processus propre au run plutôt que `pkill`.

## 12. Notifications

Réutiliser les règles actuelles de notification :

- notifier les questions ;
- notifier les approbations ;
- notifier la fin d'action ;
- respecter `onlyWhenUnfocused` ;
- masquer les commandes sensibles ;
- ne pas envoyer de contenu à Apprise avant confirmation.

Electron peut remplacer `notify-send`, gdbus, osascript et les toasts Windows par `Notification` en conservant les notifications externes optionnelles.

## 13. Mises à jour

La mise à jour Electron peut utiliser `electron-updater` uniquement si un avantage réel est démontré.

Exigences minimales :

- canal stable ;
- artefact signé ;
- checksum indépendant ;
- provenance GitHub ;
- mise à jour désactivée pendant une action active ;
- proposition de rechargement ;
- conservation du journal ;
- mise à jour silencieuse de découverte, installation explicite.

Ne pas réutiliser aveuglément `office/update.cjs`, conçu pour télécharger et installer un VSIX.

## 14. Installation des runtimes

La première version peut appeler les installateurs EGM existants :

- `install.ps1` ;
- `install.sh` ;
- `egm_copilot` ;
- les scripts release.

L'application Electron doit :

- proposer le scope projet ou utilisateur ;
- afficher les logs ;
- demander les prérequis ;
- gérer les codes de sortie ;
- ne pas installer sans confirmation ;
- vérifier les exécutables Claude, Copilot ou Codex ;
- permettre une réinstallation ou mise à jour manuelle.

La fonctionnalité VSIX ne doit pas être portée.

## 15. Hors périmètre

Les éléments suivants ne sont pas inclus dans cette proposition :

- outils Copilot Chat ;
- participants Copilot Chat ;
- participant `@egm-office` ;
- outils `egmOffice_*` ;
- `egmGoldfish` comme outil Chat ;
- intégration VS Code dans l'application Electron ;
- écriture dans les fichiers VS Code ;
- synchronisation avec les sessions VS Code ;
- remplacement de Copilot Chat ;
- support des autres IDE.

Les sessions Copilot créées hors Electron ne sont pas reprises par l'application Electron sauf si elles appartiennent aux fichiers EGM Office compatibles.

## 16. Plan d'implémentation

### Phase 1 — POC

Objectif : lancer une action avec Copilot CLI sur un projet temporaire.

Livrables :

- fenêtre Electron ;
- preload minimal ;
- lancement `OfficeRun` ;
- affichage des événements ;
- arrêt ;
- persistance minimale.

### Phase 2 — Panneau complet

Objectif : restituer EGM Office sans VS Code.

Livrables :

- scènes ;
- thèmes ;
- journal ;
- reports ;
- fichiers deliverables ;
- export Markdown ;
- Willy ;
- approbations ;
- reprise.

### Phase 3 — Claude et Codex

Objectif : conserver les trois moteurs.

Livrables :

- sélecteur de moteur ;
- sélecteur de modèle ;
- intégration ACP Copilot ;
- app-server Codex ;
- MCP Claude ;
- smoke tests des trois CLI.

### Phase 4 — Installation et mise à jour

Livrables :

- sélection projet ;
- installer EGM ;
- installer les runtimes ;
- mise à jour Electron ;
- mise à jour EGM ;
- uninstall Electron/EGM.

### Phase 5 — Durcissement

Livrables :

- écriture atomique ;
- annulation des groupes de processus ;
- redémarrage ;
- reprise après crash ;
- tests de sécurité IPC ;
- packaging Windows, macOS et Linux ;
- signature des binaires.

## 17. Effort estimé

| Livrable | Complexité | Estimation |
|---|---|---|
| POC Electron | Moyenne | 3 à 7 jours |
| Panneau et IPC | Moyenne | 1 à 2 semaines |
| Moteurs et approbations | Moyenne | 1 à 2 semaines |
| Willy, reprises, exports | Moyenne | 1 semaine |
| Packaging et mise à jour | Moyenne | 1 à 2 semaines |
| Durcissement et tests | Moyenne à élevée | 1 à 3 semaines |

**Estimation globale :** 4 à 8 semaines pour une application complète, selon les précédents Electron et les contraintes de packaging.

Une preuve de concept limitée peut être réalisée en quelques jours.

## 18. Fichiers de départ recommandés

Pour un nouveau dépôt ou répertoire :

```text
electron/
  main/
    index.ts
    office-host.ts
    process-manager.ts
    project-manager.ts
    update-manager.ts
  preload/
    preload.cjs
  renderer/
    index.html
    panel.js
    office.css
  config/
    schema.json
electron-builder.yml
package.json
```

Les fichiers du moteur EGM peuvent être déplacés ou importés depuis `office/engine/`, sans réécrire leurs contrats.

## 19. Tests

### Unitaires

- validation IPC ;
- lancement du run ;
- annulation ;
- reprise ;
- récupération de session perdue ;
- écriture atomique ;
- reprise après crash ;
- chemins autorisés ;
- exports ;
- notifications ;
- migration de configuration.

### Intégration

- fake Copilot CLI ;
- fake Claude CLI ;
- fake Codex CLI ;
- commandes approuvées/refusées ;
- plusieurs Goldfish ;
- arrêt pendant une vague ;
- arrêt pendant une attente humaine ;
- fermeture pendant un tour ;
- relance de l'application ;
- session perdue ;
- sauvegarde tronquée.

### Smoke tests réels

- Copilot CLI authentifié ;
- Claude Code authentifié ;
- Codex CLI authentifié ;
- une action courte ;
- un Goldfish ;
- une question ;
- une réponse ;
- un arrêt ;
- une reprise.

Les secrets ne doivent pas être placés dans le dépôt, les logs ou les captures.

## 20. Critères d'acceptation

Le port est acceptable quand :

- une action peut être lancée depuis Electron ;
- chaque moteur peut terminer une action ;
- chaque Goldfish est isolé ;
- une question attend correctement ;
- une approbation refuse ou autorise une commande ;
- Willy utilise une session séparée ;
- un arrêt termine les processus ;
- une relance restaure correctement le run ;
- un crash ne laisse pas un état ambigu ;
- les fichiers sont confinés au projet ;
- aucune commande IPC n'autorise une écriture hors périmètre ;
- l'interface ne peut pas accéder à Node directement ;
- les outils Copilot Chat ne sont pas présents.

## 21. Risques principaux

| Risque | Niveau | Mitigation |
|---|---|---|
| IPC trop permissive | Élevé | API limitée et validation |
| Processus restant après arrêt | Élevé | groupes de processus |
| Écriture JSON tronquée | Moyen | atomicité |
| Divergence des formats CLI | Moyen | smoke tests |
| Chemins hors projet | Moyen | résolution canonique |
| Secrets dans les logs | Moyen | redaction |
| Mise à jour concurrente d'une action | Moyen | bloquer les mises à jour |
| Complexité des packages OS | Moyen | Electron Builder |

## 22. Décision

Un port Electron est techniquement réalisable sans réécrire le moteur EGM.

La meilleure stratégie est :

1. extraire ou adapter le bridge VS Code ;
2. conserver `OfficeRun` ;
3. conserver les adaptateurs CLI ;
4. reprendre le panneau existant ;
5. remplacer les outils Copilot Chat par l'interface Electron ;
6. durcir les IPC ;
7. ajouter les tests de crash et d'annulation ;
8. ne pas porter les outils VS Code hors périmètre.
