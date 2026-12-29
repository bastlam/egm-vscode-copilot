# Étude : une PWA « compagnon » pour piloter EGM Office depuis le téléphone

> **Statut :** étude, aucun code. Décisions du 29 décembre 2026 consignées en section 11 ; les questions encore ouvertes y sont à trancher au lot 0.
>
> **Base :** EGM Office 0.58.1 (`main`, 28 décembre 2026). Les références de fichiers valent pour cette révision : les revérifier avant de commencer un lot.
>
> **Études voisines :** [aide de Willy](../docs/designs/egm-office-aide-etude.md), [EGM Office](../docs/designs/egm-office.md), [découpage de `panel.js` et `extension.cjs`](roadmap-decoupage.md).

## 1. Besoin

Une action EGM dure de quelques minutes à plus d'une heure, et l'éléphant s'arrête à chaque
validation. Aujourd'hui, il faut rester devant l'ordinateur ou revenir y voir. La personne veut,
**depuis son téléphone** :

1. **suivre** la progression de l'action en cours (étape, goldfish au travail, fin) ;
2. **répondre** aux questions de l'éléphant (validations à options, questions ouvertes) et
   autoriser ou refuser une commande ;
3. **demander de l'aide à Willy** (le bonnet d'âne) pendant une question ;
4. **lancer de nouvelles actions** : celles de l'extension, ou les suites proposées par « Et maintenant ? ».

L'extension continue de tourner **sur l'ordinateur** (elle seule a le projet, le moteur et les
droits). Le téléphone n'est qu'une télécommande et un écran.

### Cadre donné

- Un serveur (PWA + API) tourne dans **un conteneur Docker**. L'hébergement existe : hors étude.
- Cette étude ne couvre donc que : le protocole, la sécurité, l'extension, le serveur, la PWA et le découpage en lots.

### Hors périmètre

- Héberger ou exposer le serveur (DNS, TLS, reverse proxy) : l'infrastructure existe.
- Faire tourner le moteur ou l'éléphant sur le serveur ou le téléphone.
- Éditer le projet depuis le téléphone (pas d'éditeur de fichiers).
- Une application native (iOS, Android) ; la PWA suffit.
- Plusieurs personnes sur un même poste, ou un travail collaboratif.

## 2. Ce qui existe aujourd'hui

| Élément | Où | Ce que ça apporte au compagnon |
| --- | --- | --- |
| Événements du moteur | [`engine.ts`](../office/engine/engine.ts) (`emitEvent`, type `OfficeEvent`), `events.jsonl` du run | Flux déjà structuré : `run.start`, `gate`, `question`, `approval`, `goldfish.*`, `deliverable`, `run.end`… C'est la matière du suivi. |
| Pont panneau | [`extension.cjs`](../office/extension.cjs) : `post()`, `onMessage()`, `current`, `transcript`, `pendingAsk` | Le panneau n'est qu'**un client** de messages (`event`, `restore`, `answered`…). Un second client est naturel. Attention : `ask` / `askDone` / `pendingAsk` servent à la saisie **avant un lancement** (l'idée d'un brainstorm…), pas aux questions de l'éléphant, qui sont des événements `gate` ou `question` **sans identifiant** (section 5, « Modèle de messages »). |
| Messages du panneau vers l'extension | `answer`, `approval`, `stop`, `resume`, `next.start`, `start`, `help.*`, `read`, `open` | Les « commandes » que le téléphone devra émettre existent déjà. |
| Reprise d'affichage | message `ready` → `restore` + `activity` | Modèle de ce que le téléphone doit recevoir à la connexion. Attention : après un rechargement de VS Code, la dernière action n'est relue (`lastRun`) qu'au `ready` du panneau. |
| Willy | [`helper.ts`](../office/engine/helper.ts) (`helperContext`, session, lecture seule), `help.models`, `help.reply` | Conversation avec session, modèle au choix, coût affiché : à relayer, pas à réécrire. |
| Actions et suites | `ACTIONS` dans `extension.cjs`, [`next.cjs`](../office/next.cjs) (« Et maintenant ? ») | Liste d'actions et propositions calculées sans requête : idéal pour un écran mobile. |
| Notifications | [`notify.cjs`](../office/notify.cjs) : notification système et serveur Apprise | Prévient déjà d'une question et de la fin ; le compagnon ajoute le lien et la réponse. |
| Réglages | `egmOffice.*` dans [`package.json`](../office/package.json) | Aucun réglage réseau ni appairage aujourd'hui. |
| Dépendances | `office/package.json` : aucune dépendance d'exécution (règle du dépôt) | À conserver côté extension : `fetch` et `node:crypto` suffisent. |

Deux contraintes de fond :

- **L'ordinateur est derrière un NAT** (ou un VPN d'entreprise) : le serveur ne peut pas l'appeler. Seule la **connexion sortante** de l'extension est fiable.
- **La validation reste humaine** (principe de l'étude de Willy) : le compagnon ne doit jamais répondre à la place de la personne, et l'aide de Willy ne répond pas à l'éléphant.

## 3. Principes

1. **L'ordinateur reste l'autorité.** Le serveur n'exécute rien ; il relaie et mémorise le minimum. Toute commande est revalidée par l'extension avant d'agir.
2. **Sortant uniquement.** L'extension ouvre la connexion vers le serveur ; aucun port ouvert sur le poste.
3. **Désactivé par défaut, opt-in explicite.** Le mode compagnon est un **réglage de l'extension, éteint par défaut** (section 4.4) : tant qu'il n'est pas activé et que l'URL du serveur n'est pas renseignée, l'extension ne se connecte à rien et se comporte comme aujourd'hui.
4. **Le moins de pouvoir possible.** Chaque capacité du téléphone (répondre, autoriser une commande, lancer une action) est un droit à part, réglable, révocable.
5. **Le serveur ne doit pas pouvoir lire le projet.** Chiffrement de bout en bout du contenu (section 6) ; le serveur ne voit que des enveloppes.
6. **Dégradation propre.** Poste éteint, extension fermée ou réseau coupé : le téléphone l'affiche clairement et n'invente rien.
7. **Une seule vérité par question.** Panneau et téléphone voient la même question ; la première réponse gagne, l'autre client est informé (`question.done`). Chaque question porte un identifiant : une réponse tardive ne vaut jamais pour la suivante.
8. **Pas de dépendance à l'exécution côté extension ; peu côté serveur.**

## 4. Architecture proposée

```text
  Téléphone (PWA)  ⇄  HTTPS  ⇄  Serveur compagnon (Docker)  ⇄  HTTPS sortant  ⇄  Extension (poste)
   écran + commandes              relais + push + stockage min.                    engine, Willy, actions
```

### 4.1 Extension (poste)

Un module **`office/companion.cjs`** (nouveau), isolé comme `notify.cjs` :

- reçoit les événements déjà produits (le même point que `post()` / `notifyEvent`) et les **projette** en un modèle réduit pour mobile (section 5) ;
- ouvre vers le serveur un **canal descendant** (commandes) et envoie les **états montants** par `POST` ;
- exécute les commandes en appelant les **mêmes fonctions** que `onMessage` (`answerCurrent`, `answerApproval`, `start`, `stop`, aide de Willy). Aucune seconde logique métier ;
- gère l'appairage, la reconnexion avec attente croissante, la file des événements non envoyés (bornée).

Transport sans dépendance : **SSE sur `fetch`** pour le sens serveur vers poste, `POST` pour l'autre sens. À vérifier tôt à travers un proxy d'entreprise, qui peut bloquer ou retenir le flux (section 11, question 11). À comparer à un WebSocket (section 11, question 3) : le `WebSocket` global de Node n'est pas garanti sur toutes les versions d'Electron couvertes par `vscode ^1.100.0`.

### 4.2 Serveur compagnon (Docker)

Un petit service, **dans ce dépôt** (`companion/`), sans état critique :

- **API** : appairage, sessions de téléphones, envoi d'événements, canal de commandes, abonnement Web Push ;
- **Limites de débit** dès le lot 1 sur tous les points d'accès publics, l'appairage étant la seule authentification ;
- **Relais** : une file par connexion fenêtre–téléphone, mémoire bornée et durée de vie courte (une commande non lue depuis 2 minutes expire) ;
- **Fichiers statiques** de la PWA ;
- **Stockage** : SQLite (volume Docker) pour appairages, abonnements push et clés publiques ; **aucun contenu en clair** de questions ou de documents.

Image publiée manuellement sur GHCR, avec sa propre version et son propre tag ; compatibilité du protocole suivie séparément (section 8).

### 4.3 PWA (téléphone)

HTML/JS sans framework ni bundler, comme le panneau, pour rester dans l'esprit du dépôt :

- `manifest.webmanifest`, copie de l'icône du goldfish ([`icon.png`](../office/media/icon.png)), `display: standalone` ;
- **service worker** : coque hors-ligne, réception des notifications push, mise en cache du dernier état ;
- reprend par copie dans `companion/` [`markdown.js`](../office/media/markdown.js), les textes [`locales/ui`](../office/media/locales/ui) et les thèmes de couleurs ; la **scène du bureau reste visible** (section 5.1) : son canvas autonome ([`scene.js`](../office/media/scene.js), sprites, thèmes) est également copié. Une partie de son pilotage (reprise, courrier, état de Willy) est dans `panel.js` : elle est à réécrire pour la PWA. Ces copies sont maintenues indépendamment, sans dépendance de construction ou d'exécution à `office/` ; les corrections, notamment de sécurité, doivent être reportées dans chaque copie concernée.

### 4.4 Réglages de l'extension

Le compagnon se pilote depuis les paramètres de VS Code, comme les autres réglages `egmOffice.*` :

| Réglage | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `egmOffice.companion.enabled` | booléen | `false` | Active le mode compagnon. À `false`, aucun module n'est chargé, aucune connexion n'est ouverte, aucun écran n'apparaît. |
| `egmOffice.companion.serverUrl` | chaîne | vide | URL du serveur compagnon (relais et PWA), par exemple `https://compagnon.example.org`. Obligatoirement en `https` (le `http` n'est accepté que pour `localhost`, en développement). |

Règles :

- **Les deux sont nécessaires** : activé mais sans URL valide, l'extension n'ouvre rien et le dit (message dans le panneau et dans les réglages).
- **Effet immédiat, sans rechargement** : activer ouvre la connexion sortante ; désactiver la ferme proprement et prévient les téléphones appairés (« poste indisponible »). Les appairages sont conservés, pas supprimés.
- **Changer l'URL** invalide les appairages existants (clé et poste liés à un serveur) : une confirmation le précise, et les téléphones doivent être appairés de nouveau.
- Les droits sont propres à **chaque téléphone** (section 6.3) et réglés à part, par la commande **EGM Office : Gérer les téléphones**, pas dans les paramètres ; les activer suppose que le compagnon soit activé.
- Le réglage est **propre à l'utilisateur** (portée `machine`, non synchronisé), car il décrit un poste et non un projet ; il ne doit pas être posé dans un `.vscode/settings.json` partagé, qui pourrait rediriger vers un serveur tiers.
- Aucun secret dans ces réglages : les clés du poste et des appairages vivent dans le stockage secret de VS Code (`SecretStorage`).
- Le serveur n'est pas une valeur sûre par défaut : aucune URL préremplie.

### 4.5 Empêcher la mise en veille pendant une action

Un poste en veille interrompt l'action et coupe le compagnon. Une option de l'extension l'évite :

| Réglage | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `egmOffice.preventSleep` | booléen | `false` | Empêche la mise en veille automatique du poste tant qu'une action est en cours, **y compris quand l'éléphant attend une réponse ou un accord**. |

- **Indépendante du compagnon :** utile aussi à qui laisse travailler l'éléphant sans téléphone. Elle a sa propre PR, dans le lot 1. L'appairage propose de l'activer.
- **Portée limitée :** active au lancement ou à la reprise, levée à la fin, à l'arrêt, en cas d'échec et à la fermeture de VS Code. Si VS Code s'arrête brutalement, le blocage doit tomber avec lui. L'écran peut s'éteindre et la session se verrouiller.
- **Sans dépendance**, par un processus auxiliaire comme le fait déjà [`notify.cjs`](../office/notify.cjs) : `SetThreadExecutionState` via PowerShell sous Windows, `caffeinate` sous macOS, `systemd-inhibit` sous Linux. Si le système refuse, l'extension le dit une fois et l'action continue.
- **Limites à documenter :** elle n'empêche ni la veille demandée par la personne, ni en général celle de la fermeture du capot, ni celle qu'imposent la batterie ou une règle d'entreprise. Hors action, le poste peut s'endormir : on ne peut alors rien lancer depuis le téléphone (lot 5).
- **VS Code distant :** l'option agit sur la machine où s'exécute l'extension.

## 5. Écrans et parcours

| Écran | Contenu | Source |
| --- | --- | --- |
| **Accueil** | Poste connecté ou non, action en cours (nom, cible, étape), dernière action terminée | `run.start`, `run.end`, état du canal |
| **Suivi** | Frise des étapes, goldfish (en cours / terminé / en erreur), durée, dernier livrable | `goldfish.*`, `deliverable`, [`activity.ts`](../office/engine/activity.ts) |
| **Question** | Énoncé en Markdown, **documents à lire avant de répondre**, options en boutons larges, réponse libre ; état « déjà répondu sur le poste » | `gate`, `question`, `answered` |
| **Autorisation** | Commande demandée par l'éléphant, **toujours détaillée**, boutons Autoriser cette fois / Refuser. « Toujours autoriser » n'existe pas sur le téléphone, et l'extension refuse `always` s'il en vient | `approval`, `approval.done` |
| **Willy** | Conversation, choix du modèle, **coût affiché avant l'envoi**, réponses en flux | `help.models`, `help.reply` |
| **Lecture** | Rapport ou livrable en lecture seule, taille plafonnée | `read` / `sendFile` |
| **Lancer** | Actions (`ACTIONS`), suites proposées (`next.cjs`), modèle, langue, texte de la cible ; **confirmation obligatoire** | `start`, `next.start` |
| **Appairage** | Scanner ou saisir le code, nommer le téléphone, révoquer | section 6 |

Parcours type : notification « L'éléphant attend votre accord » → ouverture sur l'écran **Question** → lecture → un tap sur une option → confirmation → l'action reprend sur le poste, le téléphone repasse sur **Suivi**.

### 5.1 Maquettes

Les maquettes sont dans [`maquettes/`](maquettes/) (source : [`maquettes.html`](maquettes/maquettes.html)). La scène y est la **vraie scène d'EGM Office**, capturée depuis la prévisualisation du dépôt.

Règles d'écran retenues :

- **La scène reste visible** sur le suivi, la question en attente, le lancement et l'état hors ligne (grisée). Un tap sur ⛶ l'ouvre en **plein écran paysage**. Dans les écrans plein écran (question, Willy), **seul le personnage concerné reste affiché**, comme dans l'extension : de face, en grand, **sans décor**, dans un cadre jaune avec sa bulle « ? » et une légende (l'éléphant pour une question, **Willy** quand c'est lui qui répond). Pas de scène entière ; un tap la rouvre.
- **Les questions sont en plein écran**, options en larges boutons, avec confirmation pour une réponse libre.
- **Les documents sont en plein écran** (lecteur et liste), en lecture seule.
- **Barre d'onglets : Suivi, Lancer, Réglages.** Pas d'onglet Willy : comme dans l'extension, Willy n'aide que **pendant une question** de l'éléphant, et on y accède par le bouton « Demander de l'aide à Willy » des écrans 4 et 5. Si Willy devient un jour disponible à tout moment, on ajoutera alors un onglet (ou un bouton) dédié.
- Les **feuilles** (autorisation, confirmation) recouvrent l'écran sans le quitter.

| Maquette | Écran |
| --- | --- |
| <img src="maquettes/01-suivi.png" width="160" alt="Suivi : scène en direct, étape, goldfish, dernier livrable"> | **1.** Suivi : scène en direct, étape, goldfish, dernier livrable |
| <img src="maquettes/02-suivi-question.png" width="160" alt="Suivi avec question en attente"> | **2.** Suivi avec question en attente |
| <img src="maquettes/03-scene-plein-ecran.png" width="160" alt="Scène plein écran (paysage)"> | **3.** Scène plein écran (paysage) |
| <img src="maquettes/04-question.png" width="160" alt="Question plein écran, options"> | **4.** Question plein écran, options |
| <img src="maquettes/05-reponse-confirmation.png" width="160" alt="Réponse libre et confirmation"> | **5.** Réponse libre et confirmation |
| <img src="maquettes/06-willy.png" width="160" alt="Willy"> | **6.** Willy |
| <img src="maquettes/07-document.png" width="160" alt="Document plein écran"> | **7.** Document plein écran |
| <img src="maquettes/08-documents.png" width="160" alt="Documents de l'action"> | **8.** Documents de l'action |
| <img src="maquettes/09-autorisation.png" width="160" alt="Autorisation de commande"> | **9.** Autorisation de commande |
| <img src="maquettes/10-lancer.png" width="160" alt="Lancer une action"> | **10.** Lancer une action |
| <img src="maquettes/11-confirmation-lancement.png" width="160" alt="Confirmation de lancement"> | **11.** Confirmation de lancement |
| <img src="maquettes/12-hors-ligne.png" width="160" alt="Poste hors ligne"> | **12.** Poste hors ligne |
| <img src="maquettes/13-appairage.png" width="160" alt="Appairage"> | **13.** Appairage |
| <img src="maquettes/14-reglages.png" width="160" alt="Réglages et droits"> | **14.** Réglages et droits |

Écarts connus des maquettes, à reprendre avec le lot concerné : l'écran 13 montre un QR code sur le téléphone, alors qu'il s'affiche **sur l'ordinateur** (le téléphone n'a que le viseur) ; l'écran 14 ne montre pas le droit d'arrêter une action (section 6.3).

### Modèle de messages

Réutiliser le vocabulaire existant, sauf là où il prêterait à confusion :

- **poste vers téléphone** : `state` (instantané, équivalent de `restore`), `event` (événement projeté), `question` / `question.done`, `approval` / `approval.done`, `help.models`, `help.reply`, `next`, `actions`. Les événements `gate` et `question` deviennent un `question` mobile, et `answered` un `question.done`, avec l'identifiant de la question et la réponse retenue. `ask` / `askDone` ne sont pas repris : ils désignent autre chose dans l'extension ;
- **téléphone vers poste** : `answer`, `approval`, `help.open`, `help.send`, `help.stop`, `help.close`, `start`, `next.start`, `resume` (lot 5), `stop`, `read`.

Chaque commande porte un `id` unique. Seules celles qui ciblent une question portent aussi son identifiant : les commandes indépendantes (`start`, `next.start`, `read`) n'en exigent pas. Une commande `approval` porte le `runId` et l'identifiant de la demande, qui existe déjà dans le moteur. La commande `stop` porte en plus le `runId` de l'action visée ; l'extension refuse l'arrêt si aucun `runId` courant ne correspond à cette cible. Une réponse à une question déjà close est refusée (idempotence et protection contre la double réponse).

**À ajouter à l'extension (lot 2) : l'identifiant de question.** Aujourd'hui `answerCurrent` répond à la question en attente, quelle qu'elle soit : une réponse partie du téléphone pendant que la personne répond sur le poste pourrait valider la question **suivante**. L'extension crée donc un `questionId` aléatoire chaque fois que l'éléphant pose une question (une question reposée après une reprise en reçoit un nouveau), le joint à l'instantané et à l'événement, et `answerCurrent` refuse toute réponse dont l'identifiant n'est pas celui de la question en attente. Le panneau l'envoie aussi.

**Validité d'une réponse envoyée.** Il s'agit du temps laissé à une réponse **déjà envoyée** pour atteindre le poste, pas du temps laissé à la personne pour répondre : **la question, elle, n'expire jamais**. Exemple : à 10 h 00, la personne choisit « Valider » alors que le poste est injoignable.

- Le poste revient à 10 h 01 : la réponse est appliquée, si la question attend toujours.
- Le poste revient à 11 h 00 : la réponse est abandonnée. Le téléphone affiche « Réponse non transmise », garde le texte saisi et propose de la renvoyer si la question attend encore.

Sans cette limite, un choix oublié s'appliquerait des heures plus tard, sans que la personne s'y attende. La règle vaut pour toutes les commandes du téléphone, et surtout pour l'autorisation d'une commande. Le téléphone affiche « envoyée » puis « reçue par le poste », pour qu'on sache où elle en est. Durée retenue : **2 minutes** (question 15), vérifiée par l'extension à la réception.

### 5.2 Thèmes

Oui, c'est prévu, avec les mêmes thèmes que l'extension (`office/media/themes/` : bureau classique, moderne, tamisé, aléatoire, **aucun thème**) et les deux rendus (vectoriel, pixel art) :

- **Le thème suit celui du poste** : il est envoyé dans l'état (`config`) et appliqué à la scène ; la personne peut en choisir un autre dans les réglages de la PWA (écran 14), mémorisé sur le téléphone.
- **Sans thème, pas de scène** : la PWA fait comme l'extension et affiche l'icône d'état (personnage de face, bulle, cadre coloré) à la place de la pièce, avec la même règle pour les questions plein écran.
- **Couleurs de l'interface** : clair/sombre selon le téléphone (`prefers-color-scheme`), avec les mêmes variables que le panneau.
- **Thèmes d'entreprise** ([`COMPANY-THEMES.md`](../office/media/themes/COMPANY-THEMES.md)) : à servir par le serveur seulement s'ils sont embarqués dans l'état ; question ouverte à trancher au lot 0.
- Coût à surveiller : le rendu vectoriel est plus gourmand que le pixel art ; pause quand l'écran est masqué ou en économie d'énergie.

## 6. Sécurité (le sujet central)

Le compagnon ajoute un **accès distant à un poste qui exécute un agent avec des droits d'écriture**. C'est la partie la plus risquée de l'étude.

### 6.1 Menaces

| Menace | Conséquence | Parade |
| --- | --- | --- |
| Relais curieux ou compromis, avec client intact | Lecture des questions, extraits de documents ; envoi de fausses commandes | Chiffrement de bout en bout ; commandes signées par le téléphone et vérifiées par l'extension |
| Distribution de la PWA compromise | Code malveillant accédant aux données déchiffrées et aux commandes sur le téléphone | Hébergement et distribution du client de confiance, mises à jour comprises ; le chiffrement des échanges ne protège pas contre un client compromis |
| Faux poste présenté par le relais | Le téléphone envoie ses réponses à un tiers ou affiche de fausses questions | Empreinte de la clé du poste dans le QR, vérifiée par le téléphone (section 6.2) |
| Appels abusifs au serveur public | Saturation, essais d'appairage en masse | Limites de débit dès le lot 1, identifiants aléatoires longs, expiration |
| Téléphone perdu ou volé | Réponses, autorisations, lancement d'actions | Appairage révocable depuis le poste ; verrouillage de la PWA ; durée de session limitée |
| Appairage détourné (QR intercepté, hameçonnage) | Un tiers pilote le poste | QR à secret aléatoire, à usage unique et expirant en 5 minutes ; confirmation sur le poste |
| Autorisation de commande à distance | **Exécution de code sur le poste** | Droit **séparé et désactivé par défaut** ; jamais de « toujours autoriser » depuis le téléphone ; détail complet de la commande |
| Lancement d'action à distance | Consommation de requêtes, écritures dans le projet | Droit séparé ; liste blanche des actions ; confirmation avec coût ; plafond d'actions par heure |
| Rejeu d'une commande | Double réponse ou double lancement | `id` unique, question visée, horodatage borné |
| Fuite par les notifications push | Texte de question sur l'écran verrouillé | Notification **neutre par défaut** (« l'éléphant attend ») ; contenu seulement si la personne le demande |
| Contenu hostile dans un document lu | Injection dans la PWA | Markdown assaini (copie de `markdown.js`), CSP stricte, pas de HTML brut |

### 6.2 Appairage et clés

**Le poste est la machine** (plus exactement l'hôte où s'exécute l'extension), pas la fenêtre. On appaire un téléphone une fois par poste ; chaque fenêtre VS Code ouvre ensuite sa propre connexion, avec un `windowId` aléatoire et le nom de son projet.

**Clés durables :**

| Détenteur | Clés | Où |
| --- | --- | --- |
| Poste | Une paire pour signer, une paire pour l'échange de clés, communes à toutes les fenêtres | `SecretStorage` |
| Téléphone | Une paire pour signer, une paire pour l'échange de clés, propres à chaque poste | IndexedDB, clés privées non exportables (WebCrypto) |

**Appairage :**

1. Sur le poste : **EGM Office : Appairer un téléphone** affiche un QR code à usage unique, valable 5 minutes. Il encode l'URL du serveur et, **dans le fragment** (`#…`, jamais envoyé au serveur), l'identifiant d'appairage, un secret aléatoire et l'**empreinte des clés publiques du poste**.
2. Le téléphone l'ouvre, génère ses clés, puis envoie l'identifiant d'appairage, son nom, ses deux clés publiques et une preuve HMAC-SHA-256 sur l'ensemble (encodage canonique et préfixe de domaine), avec une clé dédiée dérivée du secret du QR par HKDF-SHA-256.
3. Le relais transmet la demande sans connaître le secret. L'extension vérifie la preuve et l'expiration ; seulement après validation, elle **affiche le nom et l'empreinte des clés du téléphone et demande confirmation** (VS Code).
4. Le poste renvoie ses clés publiques, avec une preuve de même forme. Le téléphone les compare à l'empreinte lue dans le QR : **chacun a authentifié l'autre**, sans se fier au relais. Le secret du QR est alors effacé des deux côtés et ne sert à aucun chiffrement ultérieur.

**Échanges :**

- **Une session par connexion fenêtre–téléphone.** Ses clés, une par sens, viennent d'un échange de clés éphémère authentifié par les clés durables. Deux fenêtres ne partagent donc jamais une clé ni un compteur.
- **Contenu chiffré et authentifié** (AES-256-GCM), nonce jamais réutilisé. La version du protocole, le poste, la fenêtre, le téléphone, le sens et le numéro du message sont authentifiés avec lui.
- **Un chiffrement par téléphone :** pas de clé de groupe. Un message destiné à deux téléphones est chiffré deux fois.
- Une session perdue ne se reprend pas : on en ouvre une nouvelle, et le poste renvoie un `state` complet.

**Révocation :** commande **EGM Office : Gérer les téléphones**. Le poste supprime les clés du téléphone, ferme ses sessions et refuse aussitôt ses commandes. Les autres téléphones ne changent pas de clés. Toutes les fenêtres doivent l'appliquer : chacune relit la liste des appairages avant d'exécuter une commande. La révocation n'efface pas ce que le téléphone a déjà lu. Remplacer les clés du poste oblige à appairer de nouveau tous les téléphones.

**À valider au lot 0 :** le protocole exact d'échange, en préférant un schéma publié et relu à un assemblage maison ; les algorithmes, selon ce qu'offrent WebCrypto sur les versions d'Android visées et `node:crypto`. L'extension n'ayant aucune dépendance d'exécution, il faut aussi écrire ou embarquer un **générateur de QR code** ; le serveur ne doit pas le produire, il verrait le secret.

### 6.3 Droits

`egmOffice.companion.*` ne contient que l'activation et l'URL (section 4.4). Les droits ci-dessous appartiennent à **chaque téléphone** ; ils sont conservés avec son appairage, se modifient seulement depuis VS Code et sont vérifiés par l'extension à chaque commande :

| Droit | Par défaut |
| --- | --- |
| Suivre l'action, lire les rapports | oui, une fois appairé |
| Répondre aux questions | oui |
| Arrêter l'action en cours | oui, avec confirmation (proposé, question 14) |
| Demander de l'aide à Willy | oui |
| Décider des commandes de l'éléphant (autoriser **ou** refuser, à chaque demande) | **non** |
| Lancer ou reprendre une action | **non** |
| Contenu dans les notifications push | **non** |

**Commandes : comme sur le poste.** Avec ce droit, le téléphone pose la question à chaque commande et propose les deux choix, « Autoriser cette fois » et « Refuser », avec un mot facultatif pour l'éléphant en cas de refus. Il n'y a pas de droit de refuser seul : ne pouvoir que refuser gênerait le déroulé du workflow. Sans ce droit, le téléphone signale la commande en attente, sans bouton. Rien n'est jamais refusé d'office : sans décision, la demande **reste en attente**.

### 6.4 Chiffrement de bout en bout : retenu dès le lot 1

Le coût est réel (clés, perte de l'appairage, pas de recherche côté serveur, débogage plus dur). En contrepartie, le relais ne voit pas le contenu en clair tant que les clients restent intacts. Mais le même serveur distribue la PWA et ses mises à jour : s'il est compromis, il peut servir un code malveillant qui lit les données après déchiffrement ou agit avec les droits du téléphone. Le chiffrement ne supprime donc pas la nécessité de faire confiance à l'hébergement et à la distribution du client. **Décision : l'avoir dès le lot 1**, car l'ajouter après casserait le protocole (question 1).

**Risque résiduel à accepter :** avec l'autorisation des commandes au lot 2, un serveur compromis pourrait servir une PWA piégée qui autorise des commandes sur le poste d'un téléphone ayant ce droit. D'où un droit désactivé par défaut, et une revue de sécurité avant la livraison du lot 2.

## 7. Cas limites

- **Poste en veille ou extension fermée :** le téléphone affiche « poste hors ligne depuis HH:MM » et grise les commandes ; les commandes en attente expirent au lieu de s'exécuter plus tard par surprise.
- **Ordinateur qui se met en veille pendant une action :** l'action s'interrompt avec lui, et le téléphone n'y peut rien. L'option `egmOffice.preventSleep` l'évite dans la plupart des cas (section 4.5).
- **Fenêtre VS Code rechargée :** l'extension se reconnecte et renvoie un `state` complet. Le compagnon doit charger lui-même la dernière action, sans attendre l'ouverture du panneau.
- **Plusieurs fenêtres VS Code (plusieurs projets) :** un seul poste, plusieurs connexions (`windowId`) ; le téléphone liste les projets connectés, et chaque commande vise une fenêtre. La notification nomme le projet seulement si le contenu y est autorisé.
- **Réponse simultanée panneau et téléphone :** la première gagne ; l'autre reçoit `question.done`, et le téléphone affiche la réponse retenue.
- **Commande en attente d'un accord :** par défaut, chaque commande de l'éléphant attend la personne (`egmOffice.elephantCommands` à `ask`). Sans le droit d'autoriser, le téléphone le montre et précise qu'il faut revenir au poste. Cette attente ne compte pas dans le délai du tour de l'éléphant.
- **Action arrêtée ou en échec :** la reprise à distance (`resume`) arrive au lot 5. Avant, le téléphone indique qu'elle se fait sur le poste.
- **VS Code distant (Remote SSH, Codespaces, WSL) :** l'extension s'exécute sur la machine distante ; la connexion sortante part de là, ce qui convient ; cette machine est un poste distinct, à appairer à part. Vérifier le `extensionKind`.
- **Journal très long :** le téléphone ne reçoit qu'un résumé et les N derniers événements ; l'historique complet reste sur le poste.
- **Documents volumineux :** lecture paginée ou tronquée, plafond de taille ; jamais d'envoi de fichiers hors du projet. Pour la lecture distante, résoudre les chemins réels du projet et du fichier, puis vérifier que le fichier est contenu dans le projet réel, liens symboliques compris ; ne pas reprendre tel quel `allowedFile`, qui ne résout pas les liens. Éviter aussi qu'un lien soit remplacé entre la vérification et la lecture.
- **Version du protocole différente entre poste, serveur et PWA :** voir section 8.
- **iOS : hors de la première version** (section 11, question 13). Une PWA ajoutée à l'écran d'accueil n'y partage pas le stockage de Safari : un appairage fait dans Safari par le QR serait perdu dans l'application installée. Il faudra installer d'abord, puis appairer dans l'application (scanner intégré ou code à saisir). Les notifications push y exigent aussi l'ajout à l'écran d'accueil (iOS 16.4 et plus).

## 8. Versions, livraison et maintenance

- Un **numéro de protocole** distinct de la version de l'extension. Le serveur refuse un poste ou une PWA trop anciens avec un message clair, plutôt que de mal interpréter.
- La PWA est servie par le serveur : elle se met à jour avec lui (le service worker vérifie la version à chaque ouverture).
- **Livraison :** l'image Docker est construite et publiée manuellement sur GHCR, avec une version et un préfixe de tag propres. Le workflow Release (`release.yml`) et le skill `egm-release` restent inchangés ; licence et attestation de l'image restent à trancher (section 11, question 10).
- **Suivi d'EGM amont :** un nouveau type d'événement ou d'action doit être connu du compagnon ; l'ajouter à la liste de contrôle de `egm-upstream-update`. Le piège habituel (lecture par texte, voir [`roadmap-decoupage.md`](roadmap-decoupage.md)) vaut aussi ici : un test doit comparer les types d'événements projetés à `OfficeEvent`.
- **Lien avec le découpage de `extension.cjs` :** `companion.cjs` s'abonne au journal (`journal.cjs`, lot **A3a** du découpage), seul point d'entrée des événements, plutôt que de s'accrocher à plusieurs endroits (section 10.1).

## 9. Tests

Dans l'esprit des `fake-*.mjs` du dépôt :

- **Projection :** événements enregistrés (`events.jsonl`) vers modèle mobile ; table de correspondance complète ; un type inconnu est ignoré sans casse.
- **Serveur :** un faux poste et un faux téléphone qui parlent à un vrai serveur : appairage, relais, expiration, révocation, rejeu refusé.
- **Extension :** `companion.cjs` testé avec un faux serveur ; révocation immédiate et expirations vérifiées côté poste, y compris après reconnexion ; commandes refusées sans le droit correspondant ; file bornée. Pour la lecture distante, refuser notamment un lien symbolique vers un fichier hors projet.
- **Questions :** une réponse portant l'identifiant d'une question close est refusée, même si une autre question attend ; un `always` venu du téléphone est refusé.
- **Veille :** blocage posé au lancement, gardé pendant une question, levé à la fin, à l'arrêt, en cas d'échec et si VS Code s'arrête brutalement.
- **Chiffrement :** vecteurs de test, enveloppe falsifiée ou rejouée refusée, clés du poste ne correspondant pas au QR refusées, deux fenêtres ouvertes ensemble, révocation vue par toutes les fenêtres.
- **PWA :** mêmes méthodes que `panel.test.ts` (DOM factice écrit à la main, ou `jsdom` en dépendance de développement seulement, à décider avec le lot 0 du découpage).
- **Manuel :** parcours sur un vrai téléphone Android, poste mis en veille, réseau coupé.

## 10. Découpage en lots

Un lot = une branche = une PR livrable seule. Chacun laisse l'extension inchangée tant que le compagnon n'est pas activé.

| Lot | Contenu | Résultat vérifiable |
| --- | --- | --- |
| **0. Cadrage** | Trancher les questions ouvertes de la section 11 ; **protocole des clés** spécifié (section 6.2) ; essai du canal SSE + `POST` depuis le réseau réel du poste ; modèle de menaces relu (agent relecteur et personne) | Décisions consignées dans ce fichier ; canal essayé avec un faux poste |
| **1. Socle** | Réglages `egmOffice.companion.enabled` (défaut `false`) et `egmOffice.companion.serverUrl`, serveur minimal (Docker) avec **limites de débit**, chiffrement de bout en bout, appairage confirmé et révocable immédiatement depuis le poste, expiration des codes d'appairage et des sessions, canal sortant de l'extension, plusieurs fenêtres, option `egmOffice.preventSleep` (PR à part), **suivi en lecture seule** : accueil et suivi, état hors ligne | Voir l'avancement d'une vraie action sur un téléphone ; un téléphone révoqué ou une session expirée perd l'accès |
| **2. Répondre et autoriser** | **2a :** identifiant de question ; écran Question ; **lecture des rapports et livrables** ; réponse, gestion de la double réponse ; arrêt de l'action ; Web Push ; expiration des commandes en attente et contrôle de leur fraîcheur par l'extension, même après reconnexion. **2b :** écran Autorisation, droit séparé désactivé par défaut, journal des décisions. **Revue de sécurité avant la livraison** | Lire le document puis répondre à une validation depuis le téléphone ; autoriser une commande (droit activé) ; une réponse expirée, visant une question close ou issue d'un téléphone révoqué est refusée |
| **4. Willy** | Conversation, modèle, coût, flux ; faire évoluer le moteur et le protocole `help.reply` pour transmettre les fragments de réponse au fil de l'eau (aujourd'hui, `helper.ts` ne rend que la réponse complète) | Poser une question à Willy depuis le téléphone et recevoir sa réponse en flux |
| **5. Lancer** | Actions, suites « Et maintenant ? », **reprise d'une action**, confirmation, plafond ; remplacer les sélecteurs VS Code (modèles, efforts, langue, documents, session à continuer) par des écrans mobiles, puis transmettre à `launch` les paramètres validés | Lancer un brainstorm ou une revue depuis le téléphone sans interaction supplémentaire sur le poste |
| **7. Durcissement** | Audit de sécurité et durcissement complémentaires, documentation, publication de l'image | Prêt à publier |

Les numéros d'origine sont conservés : l'ancien lot 3 (autorisations) et l'ancien lot 6 (lecture) sont **fusionnés dans le lot 2**. Le premier, parce que sans lui une action qui demande une commande reste bloquée ; le second, parce qu'on ne doit pas valider un document sans pouvoir le lire. 2a et 2b sont deux PR.

Ordre indicatif : 0, 1, 2 forment le **minimum utile**. 2b et 5 sont les plus sensibles : une revue de sécurité précède la livraison de chacun, puis une autre a lieu au lot 7.

### 10.1 Lien avec le découpage de `extension.cjs` et `panel.js`

Voir [`roadmap-decoupage.md`](roadmap-decoupage.md). Le compagnon n'a besoin que d'une partie du découpage, et seulement de façon progressive.

| Étape du compagnon | Découpage à faire avant | Pourquoi |
| --- | --- | --- |
| Lot 0 (cadrage) | Aucun, en parallèle du **lot 0 du découpage** | Le code de l'extension n'est pas touché |
| Lot 1 (socle) | **Banc d'essai de l'extension** (lot 0 du découpage) **obligatoire**, puis **A3a** (`journal.cjs`) | Les tests actuels n'exécutent presque rien d'`extension.cjs`. Le compagnon a besoin de l'historique, de l'activité et de leur diffusion, pas de la fenêtre VS Code : A3b (`panel-host.cjs`) est indépendant |
| Lot 2a (réponses) | **Test du panneau** (lot 0 du découpage), au moins pour la question et la réponse | L'identifiant de question touche `extension.cjs` et `panel.js`. Le défaut est reproduit : une réponse destinée à la question 1 est acceptée pour la question 2 |
| Lot 2b (autorisations) | Aucun de plus | `answerApproval` (moteur) ignore déjà une seconde décision |
| Lot 4 (Willy) | **A4** (`willy.cjs`, `opinions.cjs`) optionnel | L'essentiel du travail est dans le moteur (réponse en flux) |
| Lot 5 (lancement, reprise) | Séparer les choix du lancement dans `start` et `resumeRun`, **sans faire tout A5** | `launch` est déjà séparé, mais une suite « Et maintenant ? » complète pose encore quatre questions sur le poste (modèles et efforts des deux rôles). A5 est le lot le plus risqué, et le compagnon n'en a pas besoin |
| Tout le reste (A1, A2, partie B) | Indépendant | La PWA a sa propre interface |

**Le journal partagé (A3a).** Il reçoit tout ce qui passe par `post()` et `postActivity()`, même sans panneau ouvert, et a deux abonnés : le panneau et le compagnon. À la connexion d'un téléphone, il donne un instantané avec une **borne de reprise** (le dernier élément inclus) ; le flux continue strictement après elle. A3a est un déplacement seul ; la borne et le second abonné arrivent avec le lot 1. Le compagnon garde une interface étroite (`onEvent`, `onCommand`) et ne disperse rien dans `extension.cjs`.

**Non-régression.** Compagnon éteint, l'extension doit se comporter comme avant : le banc d'essai passe sans changement à chaque lot. Il ne remplace ni la vérification du panneau, ni un essai réel court pour les lots 2 et 5, avec l'accord de la personne.

## 11. Décisions et questions ouvertes

**Décidé le 29 décembre 2026 :** chiffrement de bout en bout dès le lot 1 (1), appairage seul (5), autorisation des commandes dès le lot 2 (8), option contre la mise en veille (12), Android seulement au départ (13), commandes demandées comme sur le poste (14), validité de 2 minutes pour une réponse envoyée (15). **Encore ouvert :** 3, 4, 6, 7, 9, 10, 11 et l'arrêt d'une action (14) ; quand une recommandation est donnée, elle vaut par défaut.

1. **Chiffrement de bout en bout dès le départ ? (tranché)** **Oui**, dès le lot 1 (sections 6.2 et 6.4).
2. **Où vit le serveur ? (tranché)** Dans ce dépôt, sous `companion/`, **isolé de l'extension** : `package.json` et lockfile propres (dépendances serveur incluses), aucune dépendance ajoutée à `office/package.json`, `companion/` exclu du VSIX et du paquet Python, CI à filtres de chemins, image Docker, version et préfixe de tag propres. Seule la spec du protocole est partagée ; les ressources PWA issues d'EGM Office sont copiées et maintenues indépendamment (section 4.3). L'image Docker est publiée manuellement : le skill `egm-release` et `release.yml` restent inchangés (le serveur garde son tag et sa version propres). Extraction vers un dépôt séparé possible plus tard si les cadences divergent.
3. **Transport poste vers serveur :** SSE + `POST` (sans dépendance, recommandé) ou WebSocket ?
4. **Langage du serveur :** Node (même langage que l'extension, recommandé) ou Python (comme l'installateur) ? La PWA reprend `markdown.js` et les locales par copie dans les deux cas (section 4.3).
5. **Authentification de la personne côté serveur (tranché) :** **appairage seul**, sans compte ni fournisseur d'identité. En conséquence, limites de débit dès le lot 1.
6. **Scène sur le téléphone :** reprise du vrai canvas (`scene.js`) comme sur les maquettes (recommandé) ; reste à mesurer le coût en batterie et à prévoir une pause quand l'écran est masqué ou en économie d'énergie.
7. **Plusieurs postes ou projets par téléphone ?** Recommandé : oui dès le lot 1, c'est peu coûteux et change le modèle de données.
8. **Autoriser des commandes à distance (tranché) :** **oui, dès le lot 2**, avec un droit par téléphone désactivé par défaut, sans « toujours autoriser », et après une revue de sécurité. Risque résiduel en section 6.4.
9. **Notifications :** Web Push (VAPID, géré par le serveur) en remplacement ou en complément d'Apprise ? Recommandé : complément, Apprise restant pour qui l'utilise déjà.
10. **Licence et attestation de l'image Docker :** même traitement que le VSIX ? Recommandé : oui.
11. **Réseau du poste :** peut-il joindre le serveur en HTTPS sans proxy qui bloque ou retienne le flux SSE ? À essayer en premier, au lot 0 : la réponse conditionne la question 3. Outil : [`companion/trial/`](../companion/trial/README.md). **Essai local du 29 décembre 2026** (VS Code 1.151.1, serveur dans Docker Desktop sur le même poste, sans proxy) : les sept contrôles passent, dont 2 minutes de silence et 10 minutes de flux sans coupure. SSE sur `fetch` fonctionne donc dans VS Code. **Essai distant du même jour** (serveur en HTTPS derrière Traefik, aucun proxy déclaré sur le poste, depuis le domicile) : les sept contrôles passent, aller-retour de 25 ms en médiane et 122 ms au plus, 10 minutes sans coupure. SSE + `POST` est donc retenu pour ce réseau. **Au bureau**, la personne indique que les adresses sont autorisées ; l'outil n'y a pas été lancé, ce qui reste utile avant de livrer le lot 1, car une adresse autorisée n'exclut pas un proxy qui retient le flux.
12. **Veille de l'ordinateur (tranché) :** une **option de l'extension** l'empêche pendant une action (section 4.5).
13. **Téléphones de la première version (tranché) :** **Android seulement**. iOS plus tard, avec un autre parcours d'appairage (section 7).
14. **Droits sur les commandes (tranché) et sur l'arrêt :** le téléphone demande comme sur le poste, autoriser ou refuser, sous un seul droit (section 6.3). Reste à confirmer : l'arrêt d'une action, proposé actif par défaut avec confirmation.
15. **Validité d'une réponse envoyée (tranché)** quand le poste est injoignable (définition et exemple en section 5, « Modèle de messages »). **2 minutes**, puis la personne la renvoie. La question elle-même n'expire pas.

## 12. Risques

| Risque | Gravité | Mitigation |
| --- | --- | --- |
| Accès distant à un poste qui écrit dans le projet | Élevée | Droits séparés, désactivé par défaut, revue de sécurité avant la livraison des lots 2 et 5 |
| Complexité du chiffrement et de l'appairage | Moyenne | Lot 0 consacré, vecteurs de test, pas de cryptographie maison (WebCrypto, `node:crypto`) |
| Push retardé par l'économie d'énergie d'Android | Moyenne | Essai sur un vrai téléphone ; repli sur ouverture manuelle et Apprise |
| Poste en veille | Moyenne | Option `egmOffice.preventSleep` (section 4.5), limites documentées |
| Canal bloqué par un proxy | Élevée | Essai au lot 0 (question 11) |
| Dérive entre les événements du moteur et la projection | Moyenne | Test de couverture des types d'événements, suivi dans la mise à jour amont |
| Croissance de `extension.cjs` | Moyenne | Module `companion.cjs` isolé, abonné à `journal.cjs` (lot A3a du découpage) |
| Coût d'entretien d'un troisième artefact | Moyenne | Image minimale, procédure de publication manuelle documentée, protocole versionné |

## 13. Recommandation

Commencer par le **lot 0**, avec deux préalables : essayer le canal depuis le réseau réel du poste et spécifier le protocole des clés. Côté extension, fusionner le banc d'essai puis extraire `journal.cjs` (section 10.1). Livrer ensuite **1 et 2** : suivre, lire, répondre et, si le droit est activé, autoriser une commande depuis un téléphone Android. Ces lots comprennent le chiffrement de bout en bout, l'appairage confirmé et révocable sur le poste, l'expiration des sessions et des commandes, et des notifications neutres. C'est le besoin le plus fréquent, et il valide l'architecture (canal sortant, relais, projection). L'autorisation des commandes rend le lot 2 sensible : il ne sort qu'après une **revue de sécurité**. Willy (lot 4) suit naturellement ; le **lancement d'actions** (lot 5) vient en dernier, derrière un droit désactivé par défaut.
