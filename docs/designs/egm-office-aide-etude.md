# Étude : demander de l'aide au bonnet d'âne pendant une question de l'éléphant

**Statut :** terminé et publié dans la version 0.13.0 : étape 1 (prototype dans la démo, #64)
et étape 2 (moteur et extension, #65). Option A retenue (section 4) ; décisions
en section 8, intégrées aux propositions des sections 5 à 7.
**Base :** EGM Office 0.12.0 ([egm-office.md](egm-office.md)).

## 1. Besoin

Quand l'éléphant pose une question (validation à options ou question ouverte), il arrive
souvent d'ouvrir à côté une session d'agent pour réfléchir à la réponse : relire le document,
comparer les options, comprendre un constat de goldfish. Ce va-et-vient sort du bureau et
oblige à recopier le contexte.

Idée : donner ce rôle au **personnage au bonnet d'âne**, aujourd'hui décoratif.

- Pendant une question, un bouton **« Demander de l'aide »** (« Demander à Willy » depuis) ouvre une zone de conversation ;
  la question de l'éléphant se replie en panneau extensible (« expansion panel »).
- On y pose sa question, avec un **modèle au choix**.
- Le bonnet d'âne **se lève** et affiche une bulle **« ? »**.

## 2. Ce qui existe aujourd'hui

| Élément | Où | Constat |
| --- | --- | --- |
| Question de l'éléphant | [`panel.js`](../../office/media/panel.js) `showGate()`, `#gate` dans [`office.html`](../../office/media/office.html) | Énoncé en Markdown, boutons d'options, réponse libre (« Répondre » désactivé tant qu'elle est vide), lien « Ma réponse est en commentaires ». La zone a la hauteur de la scène, à côté d'elle. |
| Bonnet d'âne | [`scene.js`](../../office/media/scene.js) `makeDunce()`, `updateDunce()`, `pokeDunce()` | Décoratif : occupe une chaise libre, en change, cède la sienne à un goldfish, montre des émoticônes, dort sans action. Le clic (chute, ronchonnement) est un easter egg absent de l'aide. |
| Bulles | [`sprites.js`](../../office/media/sprites.js) `bubble()` | `question` (le « ? » jaune de l'éléphant), `thinking`, `idea`, etc. : tout ce qu'il faut existe. |
| Lancer un agent | [`copilot.ts`](../../office/engine/copilot.ts) | `runCopilot()` et les droits par rôle (`leadFlagsFor`, `goldfishFlagsFor`) pour Copilot, Claude et Codex. Les goldfish sont en lecture seule mais sans session réutilisable. |
| Choix du modèle | [`extension.cjs`](../../office/extension.cjs) `pickModel()` | Listes par moteur (API de modèles de VS Code pour Copilot, listes dédiées pour Claude et Codex, saisie libre), dernier choix mémorisé par rôle. Aujourd'hui dans des QuickPick, pas dans le panneau. |
| Questions relayées dans le chat | `askInChat` (skill `egm-office`) | Quand l'action est pilotée depuis le chat, le panneau ne montre pas la question : le chat est déjà l'aide naturelle. |

Pendant une question, le lead est arrêté (aucun tour en cours) et aucune vague de goldfish ne
tourne : un agent d'aide ne gêne pas l'action.

## 3. Principes à respecter

1. **La validation reste humaine.** L'aide conseille ; elle ne répond jamais à l'éléphant.
   Seule la personne envoie la réponse (bouton « Répondre » ou option). C'est la règle d'EGM
   (« ne jamais répondre à la place de la personne ») et celle du skill `egm-office`.
2. **Pas de fuite vers le processus EGM.** L'aide ne lit pas la session de l'éléphant et
   n'écrit rien dans `dispatch/` ni dans les livrables. Ce qu'elle dit n'atteint l'éléphant que
   si la personne le recopie dans sa réponse.
3. **Lecture seule.** L'aide lit le projet, comme un goldfish (pas d'écriture, pas de shell,
   pas de sous-agent).
4. **Coût visible.** Chaque message consomme une requête du moteur : le modèle et le coût
   s'affichent avant l'envoi, comme pour `#egmGoldfish`.
5. **Rien ne change si on ne s'en sert pas.** Sans clic sur « Demander de l'aide », le bureau
   se comporte comme aujourd'hui.

## 4. Options

### A. Aide dans le bureau, par la CLI du moteur (retenue)

Un agent « aide » lancé par le moteur avec la même CLI que l'action (`egmOffice.engine`), en
lecture seule, mais **avec une session** pour pouvoir enchaîner les questions.

- Contexte donné au premier message, tel que la personne le voit : workflow et cible de
  l'action, question et options de l'éléphant, dernier texte de l'éléphant, chemins des
  rapports des goldfish et des livrables de l'action. Pas l'historique de la session de
  l'éléphant.
- Droits : ceux des goldfish, en gardant la session :
  - Copilot : `goldfishFlags()` (sans écriture, sans shell, sans mémoire), mais dans le
    `COPILOT_HOME` de la personne (ou un dossier dédié) et **sans** `forgetCopilotSession`
    tant que l'aide est ouverte ;
  - Claude : `claudeGoldfishFlags()` **sans** `--no-session-persistence` ;
  - Codex : bac à sable `read-only`, **sans** `--ephemeral`, puis `exec resume`.
- Réponses en Markdown, affichées avec [`markdown.js`](../../office/media/markdown.js).

Avantages : marche avec les trois moteurs, reste dans le bureau (animation, thème), même
modèle de sécurité que les goldfish, aucune dépendance au chat.
Inconvénients : une petite conversation à construire dans le panneau ; le choix du modèle doit
passer dans le panneau.

### B. Ouvrir le chat de VS Code avec le contexte

Le bouton ouvre Copilot Chat avec une invite préremplie (commande
`workbench.action.chat.open` avec `query`, à vérifier) ; le modèle se choisit dans le chat.

Avantages : presque rien à construire, modèles et historique natifs.
Inconvénients : sort du bureau (l'expansion panel et l'animation perdent leur sens), Copilot
seulement, le chat n'a pas les droits en lecture seule, et la réponse ne revient pas dans le
bureau.

### C. Les deux

A par défaut, avec un lien « Continuer dans le chat » qui ouvre B avec la même invite. Utile
mais à garder pour plus tard.

## 5. Interface proposée (option A)

```
┌ Scène ──────────────────────┐ ┌ Question de l'éléphant ───────────────────────┐
│                             │ │ ▸ Étape 7 : garder la portée actuelle ?  (3)  │  ← repliée
│   🐘 ?                      │ ├ Aide du bonnet d'âne ─────────────────────────┤
│                             │ │ Modèle [ GPT-5 mini ▾ ]   ~1 requête/message  │
│        🎓 ?  (debout)       │ │                                               │
│                             │ │ Vous : l'option 2 casse-t-elle la section 4 ? │
│                             │ │ Bonnet d'âne : oui, car… (Markdown)           │
│                             │ │   [ Utiliser dans ma réponse ]                │
│                             │ │ ┌───────────────────────────────────────────┐ │
│                             │ │ │ votre question…                           │ │
│                             │ │ └───────────────────────────────────────────┘ │
│                             │ │ [ Envoyer ]  [ Fermer l'aide ]                │
└─────────────────────────────┘ └───────────────────────────────────────────────┘
```

- **Bouton** « Demander de l'aide » dans le formulaire de la question, à côté de « Répondre »
  et du lien « Ma réponse est en commentaires ».
- **Question repliée** : une ligne (début de la question et nombre d'options) avec un chevron ;
  un clic la déplie au-dessus de l'aide. Les boutons d'options et « Répondre » restent
  accessibles une fois dépliée : on peut répondre sans fermer l'aide.
- **Zone d'aide**, dans la même colonne et la même hauteur que la question aujourd'hui :
  - sélecteur de modèle : liste du moteur fournie par l'extension (le code de `pickModel()`
    devient une fonction qui renvoie la liste), « comme les goldfish » par défaut, dernier choix
    mémorisé (`egmOffice.lastModel.<moteur>.helper`) ;
  - fil de la conversation, avec un indicateur pendant la réponse et un bouton « Arrêter » ;
  - **« Utiliser dans ma réponse »** sous chaque réponse de l'aide : copie le texte (ou la
    sélection) dans la réponse libre, sans l'envoyer ;
  - **« Fermer l'aide »** : replie l'aide et déplie la question ; la conversation reste
    jusqu'à la réponse à l'éléphant.
- **À la réponse à l'éléphant** : l'aide se ferme, l'agent est arrêté s'il tourne, la
  conversation est gardée dans le journal (`.egm-office/runs/<id>/help/<n>.md`, avec
  l'identifiant de session) et un lien apparaît dans le journal du bureau.
- **Question suivante** : « Demander de l'aide » ouvre une aide **neuve** (nouvelle session,
  contexte à jour). Si une conversation précédente existe dans l'action, un bouton
  **« Reprendre la conversation précédente »** la continue sur son ancienne session : le
  premier message rappelle alors la nouvelle question et signale que le document et les
  rapports ont pu changer depuis.
- **Action pilotée depuis le chat** (`askInChat`) : pas de bouton, le chat sert déjà d'aide.

## 6. Animation proposée

| Moment | Bonnet d'âne |
| --- | --- |
| Clic sur « Demander de l'aide » | Se lève de sa chaise (ou s'arrête s'il marchait), se tourne vers la personne, bulle `question` « ? ». S'il dormait, il se réveille. |
| Message envoyé, réponse en cours | Debout, bulle `thinking` (les points qui s'animent). |
| Réponse reçue | Bulle `idea` un court instant, puis « ? » tant que l'aide est ouverte. |
| Erreur ou arrêt | Bulle `sweat` un court instant. |
| Aide fermée ou réponse envoyée | Retour à la chaise libre la plus proche, comportement habituel. |

- Pendant l'aide, il ne change plus de chaise, ne cède plus la sienne et ne tombe plus au clic.
  Un clic sur lui pendant l'aide déplie la zone d'aide (l'easter egg reprend ensuite).
- Rendu : une variante « debout » de `S.dunce()` (posture droite, face à l'écran) ; le
  costume du thème s'applique comme pour les autres poses (`dressed('dunce')`).
- Option : le faire marcher jusqu'au bureau de l'éléphant, comme s'il allait lire la question.
  Plus vivant, mais il faut un chemin libre et un retour : à garder si la version simple plaît.

## 7. Découpage proposé

Le prototype **est la démo** : la démo ([`demo.js`](../../office/media/demo.js)) est jouée par
le panneau, envoie les mêmes événements qu'une vraie action et attend vraiment la réponse aux
questions ; le panneau répond déjà lui-même, pendant une démo, aux messages destinés à
l'extension ([`demoAnswers()`](../../office/media/panel.js)). Les messages d'aide y passent
aussi : la démo joue le rôle de l'extension et répond avec des textes scriptés. Le code du
panneau et de la scène écrit pour le prototype est le code définitif ; seule la réponse change
de source ensuite.

**Étape 1 — prototype dans la démo (sans modèle)**

1. **Messages d'aide** fixés dès maintenant, car la démo puis l'extension y répondront :
   panneau → extension `help.open`, `help.models`, `help.send` (texte, modèle, reprise ou non),
   `help.stop`, `help.close` ; extension → panneau `help.models` (liste), `help.reply`
   (Markdown ou erreur), `help.busy`.
2. **Panneau** : bouton, question repliable, zone d'aide, sélecteur de modèle, « Utiliser dans
   ma réponse », « Reprendre la conversation précédente », i18n (en, fr, es, de),
   accessibilité (focus, `aria-expanded`).
3. **Scène** : pose debout, états de l'aide, clic pendant l'aide.
4. **Démo** : `demoAnswers()` traite les messages d'aide. Modèle proposé : « démo, aucun
   jeton ». La première question d'aide reçoit une réponse scriptée qui porte sur la question
   de la démo (conséquences de chaque option sur le brief ou sur la revue), les suivantes une
   réponse générique qui dit qu'en démo rien n'est lu. Textes en français et en anglais (les
   autres langues de l'interface retombent sur l'anglais, comme le reste de la démo).
5. **Aide du bureau, GUIDE, CHANGELOG** : le bonnet d'âne n'est plus « décoratif », il aide à
   répondre aux questions de l'éléphant (sans parler du clic) ; une ligne sur le bouton.

Vérification : aperçu `dev/preview.html?demo=…` (tous les thèmes et « Aucun thème »), puis
VS Code. Ce que l'étape 1 ne juge pas : la qualité des réponses, seulement l'ergonomie et
l'animation.

**Étape 2 — l'aide réelle**

6. **Moteur** : `runHelper()` (premier message avec contexte, messages suivants sur la même
   session, reprise d'une session précédente, arrêt), droits « aide » par moteur, tests avec
   les faux CLI.
7. **Extension** : réponse aux mêmes messages d'aide, liste des modèles du moteur (le code de
   `pickModel()` devient une fonction qui renvoie la liste), coût affiché, enregistrement de la
   conversation dans `.egm-office/runs/<id>/help/`.

## 8. Décisions (7 décembre 2026)

1. **Moteur** : celui de l'action (`egmOffice.engine`) ; seul le modèle se choisit dans la
   zone d'aide. Pas de réglage de moteur propre à l'aide.
2. **Contexte** : tout ce que la personne voit — question et options, dernier texte de
   l'éléphant, document ciblé, chemins des rapports des goldfish et des livrables de
   l'action ; l'aide les lit si c'est utile.
3. **D'une question à l'autre** : une aide neuve à chaque question (contexte à jour, pas
   d'ancrage sur les avis précédents, coût stable), avec un bouton « Reprendre la
   conversation précédente » pour la continuité quand on la veut. Raisons : entre deux
   questions l'éléphant modifie le document et les goldfish produisent de nouveaux rapports ;
   une session gardée risquerait de raisonner sur une version ancienne, de s'ancrer sur ses
   propres avis et de grossir jusqu'à saturer son contexte.
4. **Nom** : « Willy », le personnage au bonnet d'âne (`p.dunce` ; « le bonnet d'âne » dans
   le prototype) ; il gagne un rôle, l'aide du bureau ne le dit
   plus décoratif. Le clic reste un easter egg non documenté.
5. **Quand** : seulement pendant une question de l'éléphant (action à l'arrêt, aucun conflit
   avec le lead ou les goldfish). Pas d'aide à tout moment pour l'instant.
6. **Prototype** : construit directement dans la démo, qui répond aux messages d'aide avec
   des textes scriptés ; l'aide réelle (moteur et extension) vient ensuite, derrière les mêmes
   messages.
