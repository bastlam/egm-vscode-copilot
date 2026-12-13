# Audit technique complet du projet EGM VS Code Copilot

**Date :** 2026-12-12  
**Portée :** dépôt `bastlam/egm-vscode-copilot`, révision du workspace audité  
**Type :** audit architectural, sécurité, fiabilité, tests, installation et maintenabilité

## A. Synthèse exécutive

### État général

Le projet est techniquement cohérent et nettement plus mature qu'un prototype. Les principales parties sont séparées :

- l'extension VS Code en CommonJS ;
- le moteur d'orchestration en TypeScript ;
- les adaptateurs des moteurs IA ;
- les installateurs Python, PowerShell et Bash ;
- le runtime EGM épinglé à une révision amont.

Le dépôt contient beaucoup de tests ciblés autour de l'orchestration, des trois moteurs, des reprises, des permissions, du panneau et des installateurs. L'architecture reste compréhensible malgré une certaine concentration de responsabilités dans `office/extension.cjs` et `office/engine/engine.ts`.

### Principales qualités

- Isolation réelle des Goldfish par processus distincts.
- CSP restrictive et rendu Markdown sans `innerHTML`.
- Vérification SHA-256 des VSIX et archives.
- Détection des sessions perdues puis reconstruction depuis l'historique.
- Reprise de sessions et reprises après interruption.
- Permissions de commande humaines pour les moteurs compatibles.
- Manifestes d'installation vérifiant les modifications locales.
- Rollback partiel des fichiers installés en cas d'erreur.
- CI couvrant Linux, Windows, Python 3.10/3.13 et Node.

### Principaux risques

1. Les métadonnées de session ne sont pas écrites avec une transaction atomique.
2. Les arrêts brutaux peuvent laisser des processus fils ou des écritures partielles.
3. Certaines opérations persistantes utilisent des écritures directes non temporisées.
4. Les mises à jour se fondent sur un checksum hébergé sur la même origine que l'artefact.
5. Une suite Node échoue dans l'environnement Linux audité à cause d'un test dépendant de la machine.
6. Les intégrations avec les vrais Copilot, Claude et Codex ne sont pas vérifiées automatiquement.

### Défauts les plus importants

- Atomicité insuffisante de `run.json` et des fichiers de configuration.
- Absence de mesures réelles des performances et des intégrations externes.
- Détection des exécutables pouvant produire des faux positifs environnementaux.
- Propriété temporaire prévisible utilisée pour certaines mises à jour locales.

### Recommandations prioritaires

1. Ajouter des écritures atomiques avec répertoire temporaire et `fsync` où nécessaire.
2. Corriger les tests dépendants du système hôte.
3. Introduire un groupe ou une famille de processus pour l'annulation des CLI.
4. Étendre les tests aux vrais CLI dans un environnement temporaire.
5. Ajouter une provenance indépendante des artefacts de release.

---

# B. Évaluation par domaine

## Architecture générale

**Appréciation :** Bonne.  
**Niveau de confiance :** Élevé.

### Points forts

- Modules séparés : projets, moteurs, restauration, transcript, notifications, mises à jour.
- `OfficeRun` centralise l'orchestration sans contenir les workflows EGM.
- Les adaptateurs CLI sont testables indépendamment.

### Problèmes constatés

- `office/extension.cjs` dépasse 1 750 lignes et concentre commandes, panneau, lancement, reprise, notifications et pont Chat.
- `office/engine/engine.ts` dépasse 800 lignes et joue plusieurs rôles : persistance, récupération, sessions, vagues, permissions.
- Les dépendances sont principalement implicites via des objets globaux `current`, `shown` et `panel`.

### Recommandations

Conserver la structure. Extraire seulement une couche d'état run/panel si une nouvelle fonctionnalité la rend nécessaire.

## Orchestration multi-agents

**Appréciation :** Solide sur les cas critiques testés.  
**Niveau de confiance :** Élevé pour les faux moteurs, moyen pour les moteurs réels.

### Points forts

- Goldfish démarrés par processus séparés.
- Chaque Copilot Goldfish reçoit un `COPILOT_HOME` temporaire distinct.
- Claude utilise `--no-session-persistence`.
- Codex utilise `--ephemeral`.
- Deux tentatives maximum par Goldfish.
- Goldfish read-only : shell, écriture, MCP/sous-agents retirés selon le moteur.

### Limites

- L'indépendance dépend des garanties de chaque moteur ainsi que des flags.
- Elle n'est pas vérifiée contre les programmes réels.
- L'annulation globale doit être renforcée au niveau des processus.

### Recommandations

Conserver le dispatch direct par fichiers. Ajouter des identifiants de session strictement associés aux résultats et une relance uniquement après état terminal.

## Persistance et reprise

**Appréciation :** Correcte mais insuffisamment transactionnelle.  
**Niveau de confiance :** Élevé.

### Points forts

- `events.jsonl` ajoute les événements ligne par ligne.
- Les lignes invalides sont ignorées.
- Une question en attente peut être restaurée sans rejouer un tour.
- Les modifications du document invalident la restauration exacte de la question.
- Les sessions perdues peuvent être recréées depuis l'historique.

### Problèmes constatés

- `run.json` est écrit directement.
- Aucun `fsync`.
- `run.json` peut être présent avec un statut `running` après un crash.
- Les écritures de configuration VS Code ne sont pas atomiques.

### Recommandations

Écrire dans des fichiers temporaires proches de la destination, puis renommer. Ajouter un `run.json.tmp` nettoyé au démarrage.

## Interface EGM Office

**Appréciation :** Bonne.  
**Niveau de confiance :** Élevé sur les tests statiques, moyen sur l'exécution réelle.

### Points forts

- CSP restrictive.
- Messages textuels sans HTML non approuvé.
- Utilisation de `textContent`.
- États visuels synchronisés avec les événements.
- Mémoire de panneau limitée à 5 000 activités.
- Accès aux fichiers limité au projet et au dossier du run.

### Risques

- Le résultat réel du moteur reste partiellement indépendant de l'animation.
- Les animations sont arrêtées principalement par l'état JS `running`.
- En cas d'erreur hors `OfficeRun`, le panneau affiche une erreur explicite.

### Recommandations

Ajouter des états explicites `starting`, `running`, `waiting`, `stopping`, `finished`, `failed` plutôt que d'en déduire plusieurs à partir de `finished` et des événements.

## Sécurité

**Appréciation :** Bonne pour les vecteurs examinés.  
**Niveau de confiance :** Élevé sur les rendus Webview et les chemins locaux.

### Points forts

- Aucun `innerHTML` dans le lecteur Markdown.
- Script Webview chargé avec nonce.
- Aucun script ou connexion réseau autorisée par CSP.
- Les chemins de lecture sont confinés au projet et au dossier de run.
- Les opérations `child_process` utilisent `spawn` ou `execFile` sans shell pour les moteurs.
- Les scripts PowerShell échappent les données de notification.

### Limites

- Les notifications Apprise sont opt-in mais peuvent transmettre des questions ou commandes externes.
- Les checksums ne sont pas une signature.
- Les configurations du moteur peuvent appeler des exécutables locaux contrôlés par l'utilisateur.

### Recommandations

Conserver la CSP. Ajouter une confirmation explicite avant l'envoi de contenu sensible à Apprise.

## Installation et mises à jour

**Appréciation :** Bonne conception, atomicité locale partielle.  
**Niveau de confiance :** Élevé.

### Points forts

- Hash de l'archive intégrée au bootstrap.
- Hash du VSIX vérifié contre `SHA256SUMS`.
- Validation du dépôt EGM épinglé.
- Refus des fichiers installés modifiés ou remplacés.
- Rollback des fichiers installés sur erreur.
- Nettoyage des dossiers temporaires.

### Limites

- L'écriture de chaque fichier est indépendante.
- `settings.json` n'est pas écrit atomiquement.
- Le VSIX téléchargé utilise un nom temporaire prévisible.
- L'auto-mise à jour VSIX ne fournit pas de signature indépendante.

### Recommandations

Ajouter une signature ou une attestation indépendante avant toute diffusion grand public.

## Maintenabilité

**Appréciation :** Acceptable mais les modules centraux sont trop volumineux.  
**Niveau de confiance :** Élevé.

### Points forts

- Tests nombreux et proches des modules concernés.
- Commentaires utiles sur les invariants.
- Peu de dépendances externes.
- Lisibilité élevée des adaptateurs CLI.

### Dette constatée

- Couplage implicite via variables globales dans `extension.cjs`.
- États redondants `finished`, `running`, `panelReady`, `pendingAsk`.
- Plusieurs processus de reprise basés sur des fichiers partiellement dupliqués.

### Recommandations

Ne pas refondre. Préserver les contrats actuels et limiter les changements à l'état du run, l'annulation et la persistance.

## Tests

**Résultat observé :**

- 61 tests Python passent.
- 199 tests Node passent sur 200.
- 1 test échoue à cause d'une détection dépendante de l'environnement hôte.

### Bonnes couvertures

- Reprise, récupération de session perdue, interruption.
- Retries des Goldfish.
- Timeout et arrêt.
- ACP, app-server Codex et Claude.
- Résumé de rapports.
- Transcripts.
- Notifications.
- Installateurs.
- Mises à jour par SHA-256.
- Webview, thèmes, CSS et Markdown.

### Limites

- Les vrais CLI ne sont pas appelés dans la suite normale.
- Aucun test réel de VS Code Webview en navigateur.
- Aucun test macOS dans la CI.
- Peu de tests mesurant la charge mémoire ou le nombre de processus.
- Pas de test de coupure brutale pendant `run.json` ou `settings.json`.

---

# C. Liste des anomalies

## AUDIT-001

**Sévérité :** Haute  
**Statut :** Confirmé  
**Fichier :** `office/engine/engine.ts`  
**Lignes :** 363-370 (`record()`), appelée notamment aux lignes 519, 535, 554, 607

**Description :** `run.json` est écrit directement dans son emplacement final à chaque changement d'état.

**Preuve :** `writeFileSync(join(this.runDir, 'run.json'), JSON.stringify(record, null, 2) + '\n');`

**Impact :** Coupure pendant l'écriture, crash VS Code ou disque saturé peuvent laisser un JSON tronqué. `listRuns()` ignore alors potentiellement toute la session.

**Reproduction :** Créer un fake CLI, lancer une action, tuer brutalement `code` pendant `record('running')`.

**Correction recommandée :** Écriture dans `run.json.tmp`, flush puis `renameSync`, avec récupération de l'ancien fichier.

**Effort estimé :** Moyen  
**Risque de régression :** Faible

## AUDIT-002

**Sévérité :** Moyenne  
**Statut :** Confirmé (partiellement, description corrigée)  
**Fichier :** `egm_copilot/__main__.py`  
**Lignes :** 321-345

**Description :** `apply_files()` remplace chaque fichier de façon atomique (fichier temporaire puis `replace`) et restaure les contenus d'origine sur `OSError`, manifeste compris (`manifest.json` fait partie des fichiers appliqués, ligne 368). Il n'existe en revanche pas de commit atomique multi-fichiers : le rollback ne couvre que `OSError`.

**Preuve :** `except OSError:` (ligne 336) ; une autre exception, ou une coupure du processus, laisse des fichiers déjà remplacés sans restauration.

**Impact :** Une coupure brutale ou une exception non `OSError` peut laisser une installation mélangeant anciens et nouveaux fichiers, avec un `manifest.json` éventuellement ancien. Le risque est limité : la prochaine exécution détecte les fichiers modifiés (`check_managed`) au lieu d'écraser silencieusement.

**Reproduction :** Injecter une exception entre deux remplacements dans un test de l'outil d'installation.

**Correction recommandée :** Étendre le rollback à toute exception (`except BaseException`) et écrire `manifest.json` en dernier ; une transaction complète par répertoire temporaire n'est utile que si cela reste simple.

**Effort estimé :** Moyen  
**Risque de régression :** Moyen

## AUDIT-003

**Sévérité :** Moyenne  
**Statut :** Confirmé  
**Fichier :** `egm_copilot/office.py`  
**Lignes :** 173-203

**Description :** `settings.json` est modifié avec `path.write_text()` sans fichier temporaire ni renommage atomique.

**Preuve :** Le fichier est entièrement réécrit directement après l'édition du texte.

**Impact :** Crash pendant l'écriture peut rendre `settings.json` invalide.

**Reproduction :** Simuler un processus interrompu pendant `write_text()` ou remplir la mémoire/disque.

**Correction recommandée :** Écrire dans un fichier temporaire avec le même encodage, puis `replace()`.

**Effort estimé :** Faible  
**Risque de régression :** Faible

## AUDIT-004

**Sévérité :** Moyenne  
**Statut :** Risque démontré  
**Fichier :** `office/extension.cjs`  
**Lignes :** 140-155

**Description :** Le VSIX est écrit dans un chemin temporaire fixe construit avec le nom de l'actif.

**Preuve :** `path.join(os.tmpdir(), update.name)` (ligne 140), puis `fs.writeFileSync(file, …)` qui suit les liens symboliques.

**Impact :** Sur un système partagé, un lien symbolique préexistant pourrait faire suivre l'écriture vers un autre fichier accessible à l'utilisateur.

**Reproduction non destructive :** Créer temporairement un lien symbolique dans `/tmp` vers un fichier test, avec le nom exact du VSIX, puis appeler `downloadVerified` avec des octets connus. N'exécuter aucune installation.

**Correction recommandée :** Utiliser un répertoire temporaire unique créé avec des permissions restreintes puis supprimer récursivement ce répertoire.

**Effort estimé :** Faible  
**Risque de régression :** Faible

## AUDIT-005

**Sévérité :** Moyenne  
**Statut :** Risque démontré  
**Fichier :** `office/engine/copilot.ts`, `office/engine/acp.ts`, `office/engine/codex-server.ts`  
**Lignes :** `copilot.ts` 331 ; `acp.ts` 201, 233 ; `codex-server.ts` 178, 366, 399

**Description :** L'annulation appelle `child.kill()` sur le processus direct mais ne garantit pas la terminaison de son groupe de processus.

**Preuve :** Aucun `detached`/process group ni callback de terminaison progressive.

**Impact :** Un CLI peut avoir lancé des sous-processus ou conserver des ressources après l'arrêt apparent du run.

**Reproduction :** Faire exécuter un script CLI fictif qui lance un enfant puis vérifier après `OfficeRun.stop()` si l'enfant survit.

**Correction recommandée :** Terminer le groupe de processus Windows/Unix, ou demander un arrêt gracieux puis tuer le groupe avec délai.

**Effort estimé :** Moyen  
**Risque de régression :** Moyen

## AUDIT-006

**Sévérité :** Faible  
**Statut :** Confirmé  
**Fichier :** `office/engine/engines.test.ts`  
**Lignes :** `engines.test.ts` 24-37 ; `engines.cjs` 99

**Description :** Le test supposant qu'un moteur est absent ne contrôle pas les emplacements absolus codés en dur dans `findEngineBinary` (`/usr/local/bin/copilot`, `/opt/homebrew/bin/copilot`), qui dépendent de la machine hôte.

**Preuve :** Dans l'environnement audité, le test attend `undefined` mais reçoit `/usr/local/bin/copilot`, causant l'unique échec Node.

**Impact :** La suite n'est pas reproductible indépendamment de l'état de la machine.

**Reproduction :** Exécuter `node --test office/engine/*.test.ts` sur une machine contenant `copilot` hors du `PATH` fourni au test.

**Correction recommandée :** Injecter complètement les emplacements candidats ou masquer les chemins réels dans les options de test.

**Effort estimé :** Faible  
**Risque de régression :** Faible

## AUDIT-007

**Sévérité :** Moyenne  
**Statut :** Risque démontré  
**Fichier :** `office/update.cjs`, `release/build_release.py`  
**Lignes :** `office/update.cjs` 18-23 ; `release/build_release.py` 115

**Description :** La mise à jour repose sur `SHA256SUMS` hébergé avec les artefacts GitHub Release, sans signature indépendante ni attestations.

**Preuve :** Le VSIX et le fichier de sommes sont téléchargés depuis la même release.

**Impact :** Une release compromise permettrait de remplacer simultanément l'artefact et son checksum.

**Reproduction :** Fournir une release factice où VSIX et `SHA256SUMS` ont tous deux été remplacés : le moteur accepte les deux.

**Correction recommandée :** Ajouter des attestations Sigstore/provenance GitHub ou une signature minimale indépendante.

**Effort estimé :** Moyen  
**Risque de régression :** Faible

## AUDIT-008

**Sévérité :** Moyenne  
**Statut :** Potentiel  
**Fichier :** `office/notify.cjs`  
**Lignes :** 98-104

**Description :** Apprise peut recevoir les questions, options et commandes de l'éléphant vers un serveur externe.

**Preuve :** Le payload contient `title` et `body`, et `body` peut être une commande approuvée.

**Impact :** Le contenu peut inclure des chemins, paramètres ou secrets locaux.

**Reproduction :** Activer Apprise avec un serveur local fictif, puis déclencher une notification de commande contenant une chaîne test.

**Correction recommandée :** Masquer les champs de commande, demander une confirmation distincte ou documenter clairement les données exportées.

**Effort estimé :** Faible  
**Risque de régression :** Faible

## AUDIT-009

**Sévérité :** Moyenne  
**Statut :** Risque potentiel  
**Fichier :** `office/engine/engine.ts`, adaptateurs moteurs

**Lignes :** non applicable (absence de test réel ; faux CLI dans `office/engine/fake-*.mjs`)

**Description :** Les tests utilisent des faux CLI avec des sorties déterministes ; ils ne vérifient pas les changements récents des formats réels.

**Preuve :** Les suites couvrent Copilot, Claude et Codex avec `fake-*.mjs`, mais aucun smoke test réel n'est inclus en CI.

**Impact :** Une modification d'arguments, de JSON stream ou de sortie peut rester silencieuse jusqu'à une utilisation utilisateur.

**Reproduction :** Exécuter un tour réel avec un compte test pour chaque moteur.

**Correction recommandée :** Ajouter des tests manuels/scheduled avec sortie minimale, sans secret ni accès externe sensible.

**Effort estimé :** Moyen  
**Risque de régression :** Faible

---

# D. Points forts

- Séparation claire du moteur et des adaptateurs.
- Dispatcher de Goldfish indépendant du moteur utilisé.
- Contrat assez stable autour des sorties `CopilotResult` et `OfficeEvent`.
- Rétablissement partiellement automatique des sessions perdues.
- Reprise sans rejouer les Goldfish déjà terminés.
- Gestion des permissions humaine pour Copilot, Claude et Codex.
- CSP et rendu texte sûrs.
- Validation d'intégrité des artefacts.
- Protection contre les symboles et fichiers non gérés dans les installateurs.
- Nombreux tests proches des modules concernés.
- Réduction des sessions temporaires et nettoyage des fichiers temporaires.

---

# E. Plan de remédiation

## P0

Aucune vulnérabilité à exécution distante ou perte de données irréversible confirmée.

## P1

### AUDIT-001 — Atomicité de `run.json`

- Dépendances : aucune.
- Effort : moyen.
- Résultat : récupération fiable après crash.

### AUDIT-002 — Rollback complet des installations

- Dépendances : aucune (code Python indépendant d'AUDIT-001).
- Effort : faible à moyen.
- Résultat : pas d'installation partiellement incohérente.

### AUDIT-005 — Arrêt réel des processus

- Dépendances : aucune.
- Effort : moyen.
- Résultat : arrêt fiable des subprocessus.

## P2

- **AUDIT-003** — Atomicité de `settings.json`, effort faible.
- **AUDIT-004** — Répertoire temporaire sécurisé, effort faible.
- **AUDIT-006** — Test déterministe des moteurs, effort faible.
- **AUDIT-007** — Provenance des mises à jour, effort moyen.
- **AUDIT-009** — Smoke tests réels, effort moyen.

## P3

- **AUDIT-008** — Confidentialité des notifications externes, effort faible.

---

# F. Verdict final

1. **L'architecture actuelle est-elle adaptée ?**  
   Oui. Elle sépare correctement l'extension, le moteur, les adaptateurs CLI et les workflows installés.

2. **Existe-t-il une dette technique préoccupante ?**  
   Une dette existante, mais limitée et locale : `extension.cjs`, `engine.ts`, l'atomicité des écritures et l'arrêt des processus sont les principaux points.

3. **Le système multi-agents est-il fiable ?**  
   Oui dans les tests et pour l'isolation logique des Goldfish. La fiabilité des vrais CLI reste insuffisamment vérifiée automatiquement.

4. **Les mécanismes de sécurité sont-ils suffisants ?**  
   Globalement oui pour les XSS, les chemins, les shells et les mises à jour par checksum. Ils ne sont pas suffisants pour une chaîne d'approvisionnement à haute exigence, faute de signature indépendante.

5. **Les tests protègent-ils correctement le projet ?**  
   Ils protègent bien les transitions, les reprises et les formats. Ils protègent moins les intégrations réelles, les crashs brutaux et les processus restants.

6. **L'application peut-elle être diffusée plus largement ?**  
   Oui, avec les corrections P1 ou, au minimum, l'atomicité des sessions et l'arrêt des processus avant une diffusion grand public.

7. **Quels sont les trois problèmes à résoudre en premier ?**
   1. Atomicité de `run.json` et des écritures de session.
   2. Terminaison complète des processus lors de l'annulation.
   3. Provenance indépendante des mises à jour et smoke tests réels.

8. **Quelles parties ne faut-il surtout pas refondre inutilement ?**
   - Le dispatch des Goldfish par fichiers.
   - Les adaptateurs séparés Copilot/Claude/Codex.
   - Les sessions reprises par leur session ID.
   - Le modèle d'événements `run.json`/`events.jsonl`.
   - Le fonctionnement du panneau en mémoire avec export depuis les fichiers.
   - Les scripts d'installation vérifiés par manifeste.

## Limites de la vérification

- Aucun CLI IA réel n'a été exécuté avec authentification.
- Aucun test VS Code Webview réel n'a été lancé dans une instance complète.
- Les performances réelles n'ont pas été mesurées.
- Aucun artefact destructif ou opération Docker n'a été exécuté.
