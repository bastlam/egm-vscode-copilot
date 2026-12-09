# Étude : interface animée pour piloter EGM (fork de Munder ou moteur dédié)

**Statut :** étude close, 2 décembre 2026 ; option B retenue (voir section 8) et réalisée.
Ce document garde le raisonnement et la phase 1 tels qu'ils étaient ; il ne décrit pas le
code actuel. Pour EGM Office tel qu'il est construit, voir [egm-office.md](egm-office.md)
(notamment : modèle distinct pour l'éléphant et les goldfish, moteur Codex CLI, fichiers de
travail sous `.egm-office/runs/<id>/`, VSIX construit par l'installateur et mis à jour depuis
les releases, phases 2 et 3 livrées).
**Base :** essai du 2 décembre 2026 (Munder v0.6.0, Copilot CLI 1.0.118,
Claude Code 2.1.334) et lecture du code de Munder (`main`, commit `c0ec112`).

## 1. Objectif

Offrir une seconde façon d'utiliser EGM, à côté du mode classique (VS Code, agent
`egm`, skills `/egm-*`) :

- une interface **animée et interactive** où l'on voit l'éléphant (le lead) et chaque
  goldfish (relecteur) travailler ;
- **préconfigurée pour EGM** : rien à régler à la main (agents, permissions, limites) ;
- **GitHub Copilot CLI par défaut**, Claude Code en option ;
- **installée à la demande** par `install.ps1` / `install.sh` ;
- les **mêmes fichiers de projet** que le mode classique (runtime EGM, livrables dans
  `docs/designs/`), pour passer d'un mode à l'autre sans conversion.

## 2. Ce que l'essai a établi

| Point | Constat |
| --- | --- |
| Relecteurs visibles à contexte neuf | Faisable : un processus CLI neuf par relecteur et par étape. |
| Lecture seule Copilot | `--deny-tool=shell "--deny-tool=write(<projet>/**)"` bloque le projet et laisse écrire ailleurs (testé). |
| Lecture seule Claude | `"Edit(//d/…/**)" "Write(//d/…/**)"` ; `Write(**)` bloque aussi la réponse du relecteur (bug de l'essai). |
| Durée | Relecteurs Copilot : 8 à 14 min ; relecteurs Claude : environ 40 s. |
| Délégation par l'orchestrateur | Michel → Oscar → skill chargée seule : OK. Mais la mission des relecteurs s'est perdue : 2 réponses « pas de travail », 1 bloqué. |
| Validations humaines EGM | Perdues dès qu'un moteur reçoit `--no-ask-user` (défaut de Munder pour Copilot). |
| Dossier de confiance Copilot | Requis et mémorisé, sinon tout agent bloque au premier lancement. |
| Compilation Windows | Deux correctifs locaux (node-gyp ne connaît pas VS 2026, bibliothèques Spectre absentes). |

Copilot reste un moteur « de second rang » dans Munder : pas de réception de messages
(ordres de travail tapés dans le terminal), pas d'accès au hive, skills Munder
non chargées.

## 3. Option A — Forker Munder

### Ce qu'il faudrait modifier

- **Équipe préconfigurée.** Munder n'en a pas : l'assistant de premier lancement ne
  crée que le dossier et les réglages, et l'orchestrateur est lancé par le
  renderer (`useHive.ts:520-626`). Il faudrait créer le lead EGM au même endroit, ou
  étendre les manifestes d'embauche (`hire.ts`), qui refusent aujourd'hui `copilot`.
- **Réglages par défaut** (`config.ts:546-560` et `OnboardingWizard.tsx:117`) :
  moteur Copilot, `maxConcurrentWorkers` ≥ 8, plafond par agent relevé
  (`responder.ts:65`), mode automatique compatible avec les validations EGM.
- **Moteur Copilot** (`agentProvider.ts`) : `--add-dir` vers le hive, pas de
  `--no-ask-user` pour le lead, skills EGM visibles (rien n'existe pour `.github/`).
- **Validations EGM** dans le tableau « Demandez-moi » (`humanQA` dans `tasks.json`,
  `hive.ts:207`, `humanAsk.ts`) au lieu du seul terminal.
- **Rebaptiser** : `appId`, `productName`, protocole `munderdifflin://`, icônes,
  identité git (`git.ts:608`), textes des prompts.
- **Rediriger ou couper** les accès réseau vers l'amont : vérification de mise à jour
  (`updateState.ts:32`, toutes les 6 h), `hero.json` et `model-catalog.json`
  (`raw.githubusercontent.com/chaitanyagiri/…`).
- **Compilation Windows** : corriger durablement node-gyp/VS 2026 et Spectre.

### Coût

- Taille : 584 fichiers, environ 125 000 lignes TypeScript ; `hive.ts` 5 595 lignes,
  `index.ts` 8 415 lignes. Les changements tombent dans ces deux fichiers.
- Rythme de l'amont : **98 commits en 30 jours**, **50 commits et 300 fichiers
  modifiés depuis v0.6.0** (même jour). Chaque reprise de l'amont réapplique nos
  changements dans les fichiers les plus mouvants.
- Dépendances natives (`node-pty`, `better-sqlite3`, Electron 32) : compilation
  C++ sur chaque poste, ou binaires à publier et signer.
- Assets : décors LimeZu sous licence propre (crédit obligatoire dans le README,
  l'application et le site ; pas de revente), achetée par l'amont : la
  redistribution par un fork est à vérifier. Personnages et univers « The Office »
  en parodie.
- Le fork reste un outil généraliste (Slack, webhooks, mémoire, 12 moteurs) dont EGM
  n'utiliserait qu'une petite partie.

**Verdict : trop complet pour notre besoin.** Le coût de maintenance dépasse vite
la valeur, et Copilot y resterait mal intégré.

## 4. Option B — Moteur dédié « EGM Office » (recommandée)

Garder les idées de Munder qui ont marché, sans son poids :

- un processus CLI neuf par goldfish (contexte neuf garanti) ;
- un échange par fichiers entre le lead et le moteur ;
- une scène animée qui montre qui travaille.

### 4.1 Forme : extension VS Code avec panneau animé

- **Dans VS Code**, à côté du mode classique : même projet, même fenêtre, même
  compte Copilot. Pas d'application à part, pas d'Electron, pas de module natif.
- Panneau webview : la scène (éléphant au bureau, goldfish dans leurs bocaux), le
  fil du lead, les validations EGM en **boutons**, les rapports cliquables.
- Distribution : un `.vsix` publié avec les versions de ce dépôt (somme SHA-256
  vérifiée), installé par le script avec `code --install-extension`.

À noter : le README annonce « pas d'extension VSIX ». Le mode classique reste
sans extension ; EGM Office est un **ajout facultatif**.

Variante écartée pour l'instant : une application autonome (Tauri ou Electron).
Plus libre visuellement, mais elle remet un second outil, une installation native
et une authentification Copilot hors de VS Code.

### 4.2 Architecture

```
 Panneau EGM Office (webview)  ◄──── événements ────┐
   scène animée · fil du lead · boutons de          │
   validation · rapports                            │
        │ actions (message, choix)                  │
        ▼                                           │
 Moteur (extension, Node)  ───────────────────────────┘
   ├─ Lead : `copilot -p … --resume=<session>`, un tour à la fois
   │    lit le runtime EGM (skills officielles + surcouche « office »)
   │    écrit .egm-office/dispatch/<run>/<goldfish>.json
   ├─ Répartiteur : surveille dispatch/, lance chaque goldfish
   │    `copilot -p "<mission>" --allow-all-tools --no-ask-user
   │       --deny-tool=shell "--deny-tool=write(<projet>/**)" -s`
   │    réponse = sortie standard → .egm-office/results/<run>/<goldfish>.md
   └─ Quand tous ont répondu (ou échoué 2 fois) : relance le lead
        avec la liste des résultats ; il synthétise et écrit le rapport EGM
```

Différences clés avec Munder :

- **Les goldfish n'ont rien à envoyer.** Leur réponse est leur sortie standard,
  capturée par le moteur. Plus de boîte d'envoi, plus de règle de permission à
  ajuster pour la réponse, plus de mission perdue en route.
- **Pas de terminal à piloter.** Le lead tourne en mode non interactif, un tour
  à la fois (`-p` et `--resume`) ; à tester, c'est le principal risque technique.
  (Depuis, les commandes de l'éléphant passent par un cadre « Autoriser » du panneau :
  [egm-office.md §3.5](egm-office.md).)
- **Validations EGM** : la surcouche demande au lead de terminer son tour sur la
  question (EGM prévoit déjà « poser en clair puis rendre la main ») ; le panneau
  l'affiche en boutons et renvoie le choix au tour suivant.
- **Pas de plafond** : les 7 goldfish du brainstorm partent ensemble (limite
  réglable, défaut 8).
- **Mêmes livrables** que le mode classique, dans le même dossier ; les fichiers de
  travail vont dans `.egm-office/` (ignoré par git, purgeable).
- **Moteurs** : Copilot par défaut ; Claude (`claude -p`, règles `Edit/Write(//…)`)
  sélectionnable par projet ou par goldfish (Claude est environ 10 fois plus rapide
  dans l'essai).

### 4.3 Interface animée

- **Bureau RPG en pixel art vu de dessus** (décision de la section 8), avec des
  visuels créés pour le projet : l'éléphant (le lead) à son bureau et un goldfish par
  lentille, reconnaissable d'une revue à l'autre, qui arrive à son poste, travaille
  puis repart. Aucune reprise des décors ou personnages de Munder, LimeZu ou « The
  Office ».
- États visibles : arrivée du goldfish, lecture, rédaction, réponse, échec ou
  relance, départ ; étape EGM en cours ; attente d'une validation.
- Interaction : cliquer un goldfish ouvre ses constats ; cliquer l'éléphant ouvre
  le fil ; les validations sont des boutons ; « Pause » et « Arrêter » à tout moment.
- Technique : canvas 2D ou PixiJS dans la webview ; images SVG ou pixel art
  dessinées pour le projet.

### 4.4 Installation à la demande

```powershell
.\install.ps1 --scope project --project "C:\Projets\mon-projet" --with-office
```

1. Installe EGM comme aujourd'hui (portée projet ou utilisateur).
2. Vérifie `code` et `copilot` (version minimale, connexion) ; signale ce qui
   manque sans rien installer d'autre.
3. Télécharge le `.vsix` épinglé, vérifie sa somme SHA-256 et l'installe.
4. Rappelle d'ajouter le projet aux dossiers de confiance de Copilot.
5. `uninstall` retire l'extension et `.egm-office/` ; `status` les vérifie.

Aucun Node, compilateur ni module natif à installer chez l'utilisateur.

### 4.5 Coût

- Taille estimée du MVP : 2 000 à 4 000 lignes TypeScript (moteur, panneau, scène),
  plus la surcouche EGM et les tests. Aucune dépendance native.
- Dépend de l'amont seulement par le runtime EGM (déjà épinglé) et l'interface en
  ligne de commande de Copilot CLI (à épingler et tester en CI).

## 5. Comparaison

| Critère | A — Fork Munder | B — EGM Office |
| --- | --- | --- |
| Intégration Copilot | Partielle (ordres tapés au terminal) | Native (`-p`, sortie capturée) |
| Validations EGM | À reconstruire dans « Demandez-moi » | Boutons du panneau |
| 7 goldfish en parallèle | Patch du plafond | Par conception |
| Installation | Compilation C++ ou binaires à signer | Un `.vsix` vérifié |
| Maintenance | Suivre ~100 commits/mois dans 2 fichiers géants | Code à nous, petit |
| Côté ludique | Riche, immédiat, mais univers emprunté | À créer, univers EGM original |
| Fonctions hors EGM (Slack, mémoire…) | Oui | Non (hors sujet) |
| Délai d'un premier résultat | Court pour un essai, long pour un produit propre | Moyen |

## 6. Recommandation

Option B, en trois phases :

1. **Preuve technique (sans interface)** : lead Copilot en `-p`/`--resume`,
   répartiteur, étape 7 avec 3 goldfish, puis brainstorm avec 7. Valide le
   principal risque (tours non interactifs et validations).
2. **MVP EGM Office** : panneau, scène animée, validations en boutons, étapes 5 à 9
   et brainstorm, choix du moteur, option `--with-office` du script.
3. **Finitions** : reprise d'une session, historique des revues, réglages par
   projet, Claude par goldfish.

## 7. Questions ouvertes

1. **Coût Copilot** : chaque goldfish consomme des requêtes premium ; un brainstorm
   complet en lance 7, une revue complète environ 10. Acceptable ?
2. **Lenteur Copilot** (8 à 14 min par vague dans l'essai) : à remesurer avec le
   modèle choisi ; Claude en option si besoin.
3. **Personnages** : qui dessine les sprites (génération par code comme les portraits
   de Munder, ou dessin à la main) ?

## 8. Décisions (2 décembre 2026)

- **Forme : extension VS Code** (option B).
- **Choix du modèle à chaque action** : au lancement d'un brainstorm, d'une revue,
  etc., le panneau demande le modèle Copilot (`auto` ou un modèle précis) ; ce
  modèle sert à toute l'action (lead et goldfish, `--model <id>`).
  - Copilot CLI n'a pas de commande qui liste ses modèles ; un identifiant inconnu
    est refusé (`Model "…" is not available`). La liste proposée vient de l'API
    de modèles de VS Code (`vscode.lm.selectChatModels({ vendor: 'copilot' })`),
    plus `auto` et une saisie libre ; le moteur vérifie l'identifiant au démarrage
    de l'action. La correspondance entre identifiants VS Code et CLI est à
    vérifier en phase 1.
- **Style graphique : RPG en pixel art vu de dessus, dans l'esprit de Munder**
  (bureau, personnages à leur poste, animations d'état). Tous les visuels sont
  **créés pour le projet** : ni les décors LimeZu, ni les personnages ou l'univers
  de Munder ou de « The Office ».
- **Dépôt : celui-ci.** L'extension vit dans un sous-dossier (`office/`) ; le même
  installateur l'ajoute avec `--with-office`.

## 9. Phase 1 — preuve technique (2 décembre 2026)

Prototype sans interface : `office/engine/` (moteur TypeScript sans dépendance,
exécuté par Node 26) et `office/engine/cli.ts` (réponses scriptées). Copilot CLI
1.0.118, modèle `auto`, EGM v0.2.0 installé en portée projet.

| Action | Durée | Lead | Goldfish | Résultat |
| --- | --- | --- | --- | --- |
| Revue, étapes 7 → 8 → 9 (validations en boutons) | 7 min 36 | 8 tours, 5 min 25 | 10, tous complétés, 39 s au plus | 3 rapports EGM ; le lead a relancé seul l'étape 9 sur une plage corrigée |
| Brainstorm, 7 goldfish en parallèle | 3 min 06 | 9 tours, 2 min 37 | 7, tous complétés, 27 s au plus | `concepts_brief.md` complet, en français |
| Revue, étape 7 seule, puis pause | ~1 min 30 | 3 tours | 3 en 15 s | `critic_report.md` dans le projet |

Constats :

- **Le principal risque est levé.** Le lead Copilot enchaîne ses tours en mode non
  interactif (`--session-id` puis `--resume`) sans perdre le contexte, et suit les
  workflows officiels avec la surcouche (dispatch par fichiers, `egm-gate`,
  `EGM-OFFICE: WAIT/DONE`).
- **Les goldfish Copilot sont rapides** (12 à 40 s) : la lenteur vue sous Munder
  (8 à 14 min) venait de sa mécanique de terminal, pas de Copilot. Claude n'est
  pas nécessaire pour la vitesse.
- **Les validations EGM tiennent** : questions et options en français, et le lead
  refuse une réponse qui ne correspond pas (il a rejeté un « 0 » donné à une
  question ouverte).
- **Corrigé pendant l'essai** : rapports écrits d'abord dans la zone de travail du
  moteur (consigne précisée) ; nom d'auteur demandé faute de shell (le moteur le
  fournit désormais depuis `git config user.name`).
- **À traiter en phase 2** : choix du modèle et correspondance des identifiants
  VS Code/CLI ; une validation et une requête de goldfish dans le même tour (la
  requête passe d'abord, la validation est perdue) ; certaines questions restent
  en anglais quand EGM les impose mot pour mot ; arrêt et reprise d'une action ;
  tests de bout en bout avec un faux `copilot`.
