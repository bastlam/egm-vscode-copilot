# Étude : une PWA « compagnon » pour piloter EGM Office depuis le téléphone

> **Statut :** étude, aucun code. Rien n'est décidé tant que les questions de la section 11 ne sont pas tranchées.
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
| Pont panneau | [`extension.cjs`](../office/extension.cjs) : `post()`, `onMessage()`, `current`, `transcript`, `pendingAsk` | Le panneau n'est qu'**un client** de messages (`event`, `restore`, `ask`, `askDone`, `answered`). Un second client est naturel. |
| Messages du panneau vers l'extension | `answer`, `approval`, `stop`, `resume`, `next.start`, `start`, `help.*`, `read`, `open` | Les « commandes » que le téléphone devra émettre existent déjà. |
| Reprise d'affichage | message `ready` → `restore` + `activity` + `pendingAsk` | Modèle exact de ce que le téléphone doit recevoir à la connexion. |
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
7. **Une seule vérité par question.** Panneau et téléphone voient la même question ; la première réponse gagne, l'autre client est informé (`askDone`).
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

Transport sans dépendance : **SSE sur `fetch`** pour le sens serveur vers poste, `POST` pour l'autre sens. À comparer à un WebSocket (section 11, question 3) : le `WebSocket` global de Node n'est pas garanti sur toutes les versions d'Electron couvertes par `vscode ^1.100.0`.

### 4.2 Serveur compagnon (Docker)

Un petit service, **dans ce dépôt** (`companion/`), sans état critique :

- **API** : appairage, sessions de téléphones, envoi d'événements, canal de commandes, abonnement Web Push ;
- **Relais** : une file par poste appairé, mémoire bornée et durée de vie courte (une commande non lue depuis N minutes expire) ;
- **Fichiers statiques** de la PWA ;
- **Stockage** : SQLite (volume Docker) pour appairages, abonnements push et clés publiques ; **aucun contenu en clair** de questions ou de documents.

Image publiée manuellement sur GHCR, avec sa propre version et son propre tag ; compatibilité du protocole suivie séparément (section 8).

### 4.3 PWA (téléphone)

HTML/JS sans framework ni bundler, comme le panneau, pour rester dans l'esprit du dépôt :

- `manifest.webmanifest`, copie de l'icône du goldfish ([`icon.png`](../office/media/icon.png)), `display: standalone` ;
- **service worker** : coque hors-ligne, réception des notifications push, mise en cache du dernier état ;
- reprend par copie dans `companion/` [`markdown.js`](../office/media/markdown.js), les textes [`locales/ui`](../office/media/locales/ui) et les thèmes de couleurs ; la **scène du bureau reste visible** (section 5.1) : son canvas autonome ([`scene.js`](../office/media/scene.js), sprites, thèmes) est également copié. Ces copies sont maintenues indépendamment, sans dépendance de construction ou d'exécution à `office/` ; les corrections, notamment de sécurité, doivent être reportées dans chaque copie concernée.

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
- Les droits par téléphone (section 6) restent réglés à part, depuis VS Code ; les activer suppose que le compagnon soit activé.
- Le réglage est **propre à l'utilisateur** (portée `machine`, non synchronisé), car il décrit un poste et non un projet ; il ne doit pas être posé dans un `.vscode/settings.json` partagé, qui pourrait rediriger vers un serveur tiers.
- Aucun secret dans ces réglages : la clé d'appairage vit dans le stockage secret de VS Code (`SecretStorage`).
- Le serveur n'est pas une valeur sûre par défaut : aucune URL préremplie.

## 5. Écrans et parcours

| Écran | Contenu | Source |
| --- | --- | --- |
| **Accueil** | Poste connecté ou non, action en cours (nom, cible, étape), dernière action terminée | `run.start`, `run.end`, état du canal |
| **Suivi** | Frise des étapes, goldfish (en cours / terminé / en erreur), durée, dernier livrable | `goldfish.*`, `deliverable`, [`activity.ts`](../office/engine/activity.ts) |
| **Question** | Énoncé en Markdown, options en boutons larges, réponse libre ; état « déjà répondu sur le poste » | `gate`, `question`, `askDone` |
| **Autorisation** | Commande demandée par l'éléphant, **toujours détaillée**, boutons Autoriser / Refuser (sans « toujours » par défaut) | `approval` |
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

### Modèle de messages

Réutiliser le vocabulaire existant plutôt que d'en inventer un :

- **poste vers téléphone** : `state` (instantané, équivalent de `restore`), `event` (événement projeté), `ask` / `askDone`, `approval`, `help.models`, `help.reply`, `next`, `actions`. Le message `answered` du panneau est converti en `askDone` mobile, avec l'identifiant de la question et la réponse retenue ;
- **téléphone vers poste** : `answer`, `approval`, `help.open`, `help.send`, `help.stop`, `help.close`, `start`, `next.start`, `stop`, `read`.

Chaque commande porte un `id` unique. Seules celles qui ciblent une question portent aussi son identifiant : les commandes indépendantes (`start`, `next.start`, `read`) n'en exigent pas. La commande `stop` porte en plus le `runId` de l'action visée ; l'extension refuse l'arrêt si aucun `runId` courant ne correspond à cette cible. Une réponse à une question déjà close est refusée (idempotence et protection contre la double réponse).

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
| Téléphone perdu ou volé | Réponses, autorisations, lancement d'actions | Appairage révocable depuis le poste ; verrouillage de la PWA ; durée de session limitée |
| Appairage détourné (QR intercepté, hameçonnage) | Un tiers pilote le poste | QR à secret aléatoire, à usage unique et expirant en 5 minutes ; confirmation sur le poste |
| Autorisation de commande à distance | **Exécution de code sur le poste** | Droit **séparé et désactivé par défaut** ; jamais de « toujours autoriser » depuis le téléphone ; détail complet de la commande |
| Lancement d'action à distance | Consommation de requêtes, écritures dans le projet | Droit séparé ; liste blanche des actions ; confirmation avec coût ; plafond d'actions par heure |
| Rejeu d'une commande | Double réponse ou double lancement | `id` unique, question visée, horodatage borné |
| Fuite par les notifications push | Texte de question sur l'écran verrouillé | Notification **neutre par défaut** (« l'éléphant attend ») ; contenu seulement si la personne le demande |
| Contenu hostile dans un document lu | Injection dans la PWA | Markdown assaini (copie de `markdown.js`), CSP stricte, pas de HTML brut |

### 6.2 Appairage

1. Sur le poste : **EGM Office : Appairer un téléphone** affiche un QR code à usage unique, valable 5 minutes.
2. Le téléphone l'ouvre : il génère une paire de clés (WebCrypto), puis envoie l'identifiant d'appairage, son nom, sa clé publique et une preuve HMAC-SHA-256 sur ces trois valeurs (encodage canonique et préfixe de domaine), avec une clé dédiée dérivée du secret du QR par HKDF-SHA-256.
3. Le relais transmet la demande sans connaître le secret. L'extension vérifie la preuve et l'expiration de l'identifiant d'appairage ; seulement après validation, elle **affiche le nom et l'empreinte de la clé publique du téléphone et demande confirmation** (VS Code).
4. Le secret aléatoire d'appairage est inclus **dans le fragment de l'URL** encodée par le QR (`#…`), qui n'est jamais envoyé au serveur ; dériver des clés distinctes pour l'authentification et le chiffrement.
5. Révocation : commande **EGM Office : Gérer les téléphones**, effet immédiat côté extension (elle ignore les commandes de la clé révoquée).

### 6.3 Droits

Réglages proposés (tous dans `egmOffice.companion.*`) :

| Droit | Par défaut |
| --- | --- |
| Activer le compagnon | **non** |
| Suivre l'action, lire les rapports | oui, une fois appairé |
| Répondre aux questions | oui |
| Demander de l'aide à Willy | oui |
| Autoriser des commandes de l'éléphant | **non** |
| Lancer des actions | **non** |
| Contenu dans les notifications push | **non** |

### 6.4 Chiffrement de bout en bout : option par défaut ou renoncer ?

Le coût est réel (clés, perte de l'appairage, pas de recherche côté serveur, débogage plus dur). En contrepartie, le relais ne voit pas le contenu en clair tant que les clients restent intacts. Mais le même serveur distribue la PWA et ses mises à jour : s'il est compromis, il peut servir un code malveillant qui lit les données après déchiffrement ou agit avec les droits du téléphone. Le chiffrement ne supprime donc pas la nécessité de faire confiance à l'hébergement et à la distribution du client. **Recommandation : l'avoir dès le lot 1**, car l'ajouter après casse le protocole. Voir question 1.

## 7. Cas limites

- **Poste en veille ou extension fermée :** le téléphone affiche « poste hors ligne depuis HH:MM » et grise les commandes ; les commandes en attente expirent au lieu de s'exécuter plus tard par surprise.
- **Fenêtre VS Code rechargée :** l'extension se reconnecte et renvoie un `state` complet.
- **Plusieurs fenêtres VS Code (plusieurs projets) :** un « poste » = une fenêtre ; le téléphone liste les projets connectés. La notification nomme le projet.
- **Réponse simultanée panneau et téléphone :** la première gagne ; l'autre reçoit `askDone`, et le téléphone affiche la réponse retenue.
- **Question relayée au chat (`askInChat`) :** non visible dans le compagnon (le chat est l'aide naturelle) ; l'indiquer clairement.
- **VS Code distant (Remote SSH, Codespaces, WSL) :** l'extension s'exécute sur la machine distante ; la connexion sortante part de là, ce qui convient. Vérifier le `extensionKind`.
- **Journal très long :** le téléphone ne reçoit qu'un résumé et les N derniers événements ; l'historique complet reste sur le poste.
- **Documents volumineux :** lecture paginée ou tronquée, plafond de taille ; jamais d'envoi de fichiers hors du projet. Pour la lecture distante, résoudre les chemins réels du projet et du fichier, puis vérifier que le fichier est contenu dans le projet réel, liens symboliques compris ; ne pas reprendre tel quel `allowedFile`, qui ne résout pas les liens. Éviter aussi qu'un lien soit remplacé entre la vérification et la lecture.
- **Version du protocole différente entre poste, serveur et PWA :** voir section 8.
- **iOS :** les notifications push exigent une PWA **ajoutée à l'écran d'accueil** (iOS 16.4 et plus) ; à documenter dans l'appairage.

## 8. Versions, livraison et maintenance

- Un **numéro de protocole** distinct de la version de l'extension. Le serveur refuse un poste ou une PWA trop anciens avec un message clair, plutôt que de mal interpréter.
- La PWA est servie par le serveur : elle se met à jour avec lui (le service worker vérifie la version à chaque ouverture).
- **Livraison :** l'image Docker est construite et publiée manuellement sur GHCR, avec une version et un préfixe de tag propres. Le workflow Release (`release.yml`) et le skill `egm-release` restent inchangés ; licence et attestation de l'image restent à trancher (section 11, question 10).
- **Suivi d'EGM amont :** un nouveau type d'événement ou d'action doit être connu du compagnon ; l'ajouter à la liste de contrôle de `egm-upstream-update`. Le piège habituel (lecture par texte, voir [`roadmap-decoupage.md`](roadmap-decoupage.md)) vaut aussi ici : un test doit comparer les types d'événements projetés à `OfficeEvent`.
- **Lien avec le découpage de `extension.cjs` :** le module `companion.cjs` doit se brancher sur un point d'entrée unique des événements. Si le lot de découpage touchant `post()` est en cours, **le faire d'abord** ou s'y accrocher, pour ne pas multiplier les points d'accroche.

## 9. Tests

Dans l'esprit des `fake-*.mjs` du dépôt :

- **Projection :** événements enregistrés (`events.jsonl`) vers modèle mobile ; table de correspondance complète ; un type inconnu est ignoré sans casse.
- **Serveur :** un faux poste et un faux téléphone qui parlent à un vrai serveur : appairage, relais, expiration, révocation, rejeu refusé.
- **Extension :** `companion.cjs` testé avec un faux serveur ; révocation immédiate et expirations vérifiées côté poste, y compris après reconnexion ; commandes refusées sans le droit correspondant ; file bornée. Pour la lecture distante, refuser notamment un lien symbolique vers un fichier hors projet.
- **Chiffrement :** vecteurs de test, enveloppe falsifiée refusée.
- **PWA :** mêmes méthodes que `panel.test.ts` (DOM factice écrit à la main, ou `jsdom` en dépendance de développement seulement, à décider avec le lot 0 du découpage).
- **Manuel :** parcours sur un vrai téléphone (iOS et Android), poste mis en veille, réseau coupé.

## 10. Découpage en lots

Un lot = une branche = une PR livrable seule. Chacun laisse l'extension inchangée tant que le compagnon n'est pas activé.

| Lot | Contenu | Résultat vérifiable |
| --- | --- | --- |
| **0. Cadrage** | Trancher la section 11 ; modèle de menaces relu (agent relecteur et personne) ; choix du transport ; maquettes | Décisions consignées dans ce fichier |
| **1. Socle** | Réglages `egmOffice.companion.enabled` (défaut `false`) et `egmOffice.companion.serverUrl`, serveur minimal (Docker), appairage confirmé et révocable immédiatement depuis le poste, expiration des codes d'appairage et des sessions, canal sortant de l'extension, **suivi en lecture seule** : accueil et suivi, état hors ligne | Voir l'avancement d'une vraie action sur un téléphone ; un téléphone révoqué ou une session expirée perd l'accès |
| **2. Notifications et réponses** | Web Push ; écran Question ; réponse ; gestion de la double réponse ; expiration des commandes en attente et contrôle de leur fraîcheur par l'extension, même après reconnexion | Répondre à une validation depuis le téléphone ; une réponse expirée ou issue d'un téléphone révoqué est refusée |
| **3. Autorisations** | Écran Autorisation, droit séparé, journal des décisions | Autoriser une commande à distance (option activée) |
| **4. Willy** | Conversation, modèle, coût, flux ; faire évoluer le moteur et le protocole `help.reply` pour transmettre les fragments de réponse au fil de l'eau | Poser une question à Willy depuis le téléphone et recevoir sa réponse en flux |
| **5. Lancer** | Actions, suites « Et maintenant ? », confirmation, plafond ; séparer la collecte locale des paramètres (sélecteurs VS Code) de l'entrée de lancement commune, puis transmettre à celle-ci les paramètres mobiles validés | Lancer un brainstorm ou une revue depuis le téléphone sans interaction supplémentaire sur le poste |
| **6. Lecture** | Rapports et livrables en lecture seule | Lire un rapport sur le téléphone |
| **7. Durcissement** | Limites de débit, audit de sécurité et durcissement complémentaires, documentation, publication de l'image | Prêt à publier |

Ordre indicatif : 0, 1, 2 forment le **minimum utile**. 3 et 5 sont les plus sensibles ; ne les livrer qu'après le durcissement des bases (revue de sécurité à la fin du lot 2 et du lot 7).

### 10.1 Lien avec le découpage de `extension.cjs` et `panel.js`

Voir [`roadmap-decoupage.md`](roadmap-decoupage.md). Le compagnon n'a besoin que d'une partie du découpage, et seulement de façon progressive.

| Étape du compagnon | Découpage conseillé avant | Pourquoi |
| --- | --- | --- |
| Lot 0 (cadrage) | Aucun, en parallèle de **lot 0 du découpage** (garde-fous) | Aucune ligne de code touchée ; les garde-fous rendent la suite sûre |
| Lots 1 et 2 (socle, réponses) | **A3** (`panel-host.cjs`) conseillé, pas obligatoire | Faire transiter l'activité utile par `post()`, même sans panneau ouvert, et fournir séparément l'instantané à chaque connexion du téléphone. L'instantané expose une borne de reprise commune au flux (dernier élément inclus) ; le téléphone reprend strictement après cette borne. Sans A3, brancher `companion.cjs` sur l'actuel `post()` avec une seule fonction `emit(event)`, puis rebrancher à la fin d'A3 |
| Lots 3 et 5 (autorisations, lancement) | **A5** (`runs.cjs`, risque élevé) **obligatoire** | A5 fournit un point d'entrée partagé pour les décisions d'autorisation du panneau et du lot 3, distinct du point d'entrée de lancement commun requis au lot 5 ; des tests de non-régression y sont indispensables |
| Lot 4 (Willy) | **A4** (`willy.cjs`, `opinions.cjs`) conseillé | Le flux `help.*` y est isolé |
| Tout le reste (A1, A2, partie B) | Indépendant | La PWA a sa propre interface ; avant ou après sans gêne |

Si le découpage n'est pas fait avant les lots 1 et 2 : **un seul point d'accroche** (`emit(event)` appelé depuis `post()`, y compris pour `postActivity()`), transmettre aussi l'instantané séparément à chaque connexion du téléphone avec une borne de reprise permettant de poursuivre strictement après son dernier élément, toute la logique dans `companion.cjs` avec une interface étroite (`onEvent`, `onCommand`), et ne rien disperser dans `extension.cjs`. Le coût est une réécriture de l'accroche plus tard et des conflits de fusion sur `extension.cjs`.

## 11. Questions à trancher

1. **Chiffrement de bout en bout dès le départ ?** Recommandé : **oui** (section 6.4).
2. **Où vit le serveur ? (tranché)** Dans ce dépôt, sous `companion/`, **isolé de l'extension** : `package.json` et lockfile propres (dépendances serveur incluses), aucune dépendance ajoutée à `office/package.json`, `companion/` exclu du VSIX et du paquet Python, CI à filtres de chemins, image Docker, version et préfixe de tag propres. Seule la spec du protocole est partagée ; les ressources PWA issues d'EGM Office sont copiées et maintenues indépendamment (section 4.3). L'image Docker est publiée manuellement : le skill `egm-release` et `release.yml` restent inchangés (le serveur garde son tag et sa version propres). Extraction vers un dépôt séparé possible plus tard si les cadences divergent.
3. **Transport poste vers serveur :** SSE + `POST` (sans dépendance, recommandé) ou WebSocket ?
4. **Langage du serveur :** Node (même langage que l'extension, recommandé) ou Python (comme l'installateur) ? La PWA reprend `markdown.js` et les locales par copie dans les deux cas (section 4.3).
5. **Authentification de la personne côté serveur :** appairage seul (recommandé) ou aussi un compte du fournisseur d'identité de l'hébergement existant ? Dépend de ce que l'infrastructure propose déjà.
6. **Scène sur le téléphone :** reprise du vrai canvas (`scene.js`) comme sur les maquettes (recommandé) ; reste à mesurer le coût en batterie et à prévoir une pause quand l'écran est masqué ou en économie d'énergie.
7. **Plusieurs postes ou projets par téléphone ?** Recommandé : oui dès le lot 1, c'est peu coûteux et change le modèle de données.
8. **Autoriser des commandes à distance : le faire du tout ?** Le risque est réel. Option : livrer le lot 3 plus tard, ou seulement pour des commandes déjà listées comme sûres.
9. **Notifications :** Web Push (VAPID, géré par le serveur) en remplacement ou en complément d'Apprise ? Recommandé : complément, Apprise restant pour qui l'utilise déjà.
10. **Licence et attestation de l'image Docker :** même traitement que le VSIX ?

## 12. Risques

| Risque | Gravité | Mitigation |
| --- | --- | --- |
| Accès distant à un poste qui écrit dans le projet | Élevée | Droits séparés, désactivé par défaut, revue de sécurité, lots 3 et 5 tardifs |
| Complexité du chiffrement et de l'appairage | Moyenne | Lot 0 consacré, vecteurs de test, pas de cryptographie maison (WebCrypto, `node:crypto`) |
| Web Push peu fiable sur iOS | Moyenne | Documenter l'ajout à l'écran d'accueil ; repli sur ouverture manuelle et Apprise |
| Dérive entre les événements du moteur et la projection | Moyenne | Test de couverture des types d'événements, suivi dans la mise à jour amont |
| Croissance de `extension.cjs` | Moyenne | Module `companion.cjs` isolé, point d'entrée unique des événements, lot de découpage en amont |
| Coût d'entretien d'un troisième artefact | Moyenne | Image minimale, procédure de publication manuelle documentée, protocole versionné |

## 13. Recommandation

Commencer par le **lot 0**, puis livrer **1 et 2** : suivre et répondre depuis le téléphone, avec chiffrement de bout en bout, appairage confirmé et révocable sur le poste, expiration des sessions et des commandes, et notifications neutres. C'est le besoin le plus fréquent, le moins risqué, et il valide l'architecture (canal sortant, relais, projection). Willy (lot 4) suit naturellement. Les **autorisations de commandes et le lancement d'actions** (lots 3 et 5) ne viennent qu'ensuite, derrière des droits désactivés par défaut et après une revue de sécurité.
