# Compagnon : protocole des clés

> Spécification du lot 0 de l'[étude du compagnon](pwa-compagnon-etude.md) (section 6.2), version 1 du protocole. Statut : **choix validés par la personne le 29 décembre 2026** (section 12). Relue deux fois par un agent indépendant, la seconde après le passage au lien unique (choix 6) ; ses remarques sont prises en compte. Aucun code n'est écrit. Les durées et plafonds marqués † sont les valeurs de départ, à ajuster à l'usage.

## 1. En bref

- **Un seul lien à la fois :** un téléphone, un projet. La personne l'active quand elle quitte son poste et le désactive quand elle veut. Relier un autre projet détruit le lien précédent.
- **Un protocole publié, pas un assemblage maison :** [Noise](https://noiseprotocol.org/noise.html) (révision 34), avec X25519, AES-256-GCM et SHA-256.
- **Deux poignées de main :** `IKpsk1` pour créer le lien, avec le secret du QR ; `KK` pour ouvrir chaque session, entre deux clés déjà connues.
- **Une paire de clés par appareil et par lien :** elles naissent et disparaissent avec lui. Noise authentifie par l'échange de clés, sans signature.
- **Tout tient dans WebCrypto**, sans dépendance, avec le même code dans l'extension et dans la PWA.
- **Le relais ne voit** que des identifiants, des tailles, des horaires, et le signal « prévenir ce téléphone ».
- **La validité de 2 minutes se vérifie sans comparer les horloges** des deux appareils (section 6.4).

## 2. Objectifs et limites

**Garanti face à un relais malveillant, tant que la PWA exécutée est intacte :**

1. Il ne lit ni ne modifie aucun message, et n'en fabrique aucun.
2. Il ne peut se faire passer ni pour le poste, ni pour un téléphone.
3. Un message rejoué, déplacé ou envoyé à une autre fenêtre est refusé.
4. Une commande retenue plus de 2 minutes est refusée.
5. Une clé du lien volée **plus tard** ne permet pas de lire les sessions passées.
6. Une fois le lien désactivé ou remplacé, le téléphone ne reçoit plus aucun contenu et ne fait plus exécuter aucune commande, même si le relais ne coopère pas.

**Non garanti :**

- **Une PWA piégée par le serveur.** Il distribue le client : s'il est compromis, il peut servir un code qui agit avec les droits du téléphone. Une clé créée par une PWA intacte ne peut pas être copiée ensuite, mais elle peut être utilisée. Une PWA **déjà** piégée à l'appairage peut tout fausser, y compris le code affiché (étude, section 6.4).
- **La disponibilité :** le relais peut toujours bloquer, retarder ou couper.
- **Les métadonnées :** qui parle à qui, quand, la taille des messages et les notifications. Une validation se devine à son rythme. Un relais malveillant peut aussi envoyer de fausses notifications neutres.
- **Un téléphone déverrouillé dans d'autres mains**, jusqu'à la désactivation du lien, ou un programme malveillant sur le poste, qui a déjà les droits de la personne.
- **Un ordinateur quantique futur :** X25519 n'y résiste pas.

## 3. Primitives

| Rôle | Choix | Pourquoi |
| --- | --- | --- |
| Échange de clés | X25519 | Le choix de Noise ; présent dans WebCrypto |
| Chiffrement | AES-256-GCM | ChaCha20-Poly1305, l'autre choix de Noise, est absent de WebCrypto |
| Empreinte, dérivation | SHA-256, HKDF au sens de Noise | Présents partout |
| Hasard | `crypto.getRandomValues` | |

Noms exacts : `Noise_IKpsk1_25519_AESGCM_SHA256` et `Noise_KK_25519_AESGCM_SHA256`. **Aucune négociation :** une version du protocole fixe tout, ce qui interdit de forcer un choix plus faible.

**Téléphones :** Chrome pour Android **133 ou plus récent**. Ce numéro vient des tables de compatibilité de MDN, par déduction de la version de bureau : à confirmer sur le vrai téléphone. Au démarrage, la PWA essaie de créer une clé et, en cas d'échec, demande de mettre le navigateur à jour. Aucun repli.

### Ce qui a été essayé

Un prototype jetable, non conservé dans le dépôt, avec le même fichier partout et WebCrypto seul :

| Contrôle | Node 26 | VS Code 1.151 (Electron 43) | Chromium du panneau de Claude |
| --- | --- | --- | --- |
| `KK` : vecteur publié de [snow](https://github.com/mcginty/snow/blob/main/tests/vectors/cacophony.txt) retrouvé à l'octet près | oui | oui | oui |
| `IKpsk1` : aller-retour ; autre secret ou autre prologue refusé | oui | oui | oui |
| Clé privée non exportable ; clé publique nulle refusée | oui | oui | oui |
| Clé non exportable rangée dans IndexedDB, relue, utilisable | sans objet | sans objet | oui |

**Depuis, au lot 1 :** le protocole est écrit dans `office/companion/protocol.js`. Les vecteurs publiés de `KK` **et** d'`IKpsk1` y sont retrouvés à l'octet près, dans Node 26, avec le moteur de VS Code 1.151 et dans Chromium.

**Pas encore vérifié :** un vrai téléphone Android, et VS Code 1.100, la plus ancienne version acceptée.

## 4. Clés, identifiants et lien

| Élément | Taille | Origine | Où il vit |
| --- | --- | --- | --- |
| Clé du poste | X25519 | Créée **pour chaque lien** | Secret du lien, dans `SecretStorage` |
| Clé du téléphone | X25519 | Créée pour chaque lien | IndexedDB, **non exportable** |
| `linkId` | 16 octets | Début de SHA-256(`"egm-companion/1 id"` ‖ clé publique du poste) | Non secret |
| `windowId` | 16 octets | Aléatoire, à chaque chargement de la fenêtre | Mémoire ; annoncé au relais |
| `sessionId` | 16 octets | Aléatoire, choisi par le téléphone | Mémoire |
| Jetons d'accès au relais | 32 octets | Aléatoires, un pour le poste et un pour le téléphone | Secret du lien ; IndexedDB. Relais : empreintes seules |
| Clé du fichier | 32 octets | Aléatoire | Secret du lien |

Les octets sont écrits en base64url sans remplissage. Dans les prologues, les champs ont une taille fixe et se suivent dans l'ordre indiqué : aucune ambiguïté d'encodage.

**Le lien est décrit à deux endroits, qui doivent concorder :**

| Endroit | Contenu | Portée |
| --- | --- | --- |
| **Secret du lien**, sous **un nom fixe** dans `SecretStorage` | `linkId`, paire de clés du poste, jetons et adresse du relais, clé du fichier, nom du projet | L'ordinateur de la personne : partagé par ses fenêtres locales **et** distantes |
| **`link.json`**, dans le dossier `globalStorageUri` de l'extension | `linkId`, adresse du serveur, projet, clé publique et nom du téléphone, droits, date | L'hôte où s'exécute l'extension |

- **Le nom fixe garantit un lien unique :** en créer un écrase le secret du précédent, même entre une fenêtre locale et une fenêtre WSL ou SSH.
- **Avant chaque commande et chaque envoi,** la fenêtre relit les deux. Un `linkId` ou une adresse de serveur qui diffère, un élément manquant ou une erreur de lecture valent refus.
- **`link.json` est écrit une seule fois**, à la confirmation, de façon atomique (fichier temporaire, puis renommage), et n'est jamais modifié. Pour changer un droit, on recrée le lien. La dernière session est notée à part, dans un fichier qui ne donne aucun droit.
- **Il est authentifié :** le fichier contient `{ body, mac }`, où `body` est le JSON sous forme de texte et `mac` le HMAC-SHA-256 de ses octets UTF-8, vérifié avant toute lecture du JSON. Il ne contient aucun secret, mais il donne des droits : un agent amené à écrire hors du projet ne doit pas pouvoir en fabriquer un, ni en remettre un ancien.

**Créer :** écrire le secret, puis `link.json`. **Détruire :** effacer le secret **d'abord**, puis le fichier, et signaler tout échec à la personne. Dans les deux cas, un arrêt en route, ou deux confirmations simultanées, laissent au pire aucun lien utilisable.

**Projet :** l'adresse du fichier d'espace de travail s'il y en a un, sinon celle de l'unique dossier ouvert. Une fenêtre sans dossier ne peut pas créer de lien.

**Après un rechargement de VS Code,** la fenêtre de ce projet reprend le lien sans nouveau QR. Si une seconde fenêtre ouvre le même projet, la plus récente sert le lien ; l'autre devient passive et propose de le reprendre.

**Si le compagnon a été désactivé dans les réglages pendant que VS Code était fermé,** un court contrôle au démarrage, hors du module du compagnon, détruit le lien.

**Limite :** deux ordinateurs différents ne voient pas leurs liens respectifs. Un projet distant rouvert depuis un autre ordinateur n'y trouve pas le secret : le lien y est inutilisable, et l'extension propose d'en créer un.

**À vérifier au lot 1 :** le délai avant qu'une fenêtre, locale ou distante, voie un secret changé par une autre. Le contrôle de `link.json` reste nécessaire dans tous les cas.

## 5. Créer le lien

### 5.1 L'adresse à scanner

```text
https://<serveur>/#p=1.<clé publique du poste>.<secret>
```

- `secret` : 32 octets aléatoires. Le téléphone calcule `linkId` à partir de la clé publique.
- **La clé publique entière**, et non son empreinte comme le prévoyait l'étude : elle ne fait que 43 caractères, et le téléphone peut ainsi chiffrer dès son premier message.
- Tout est dans le fragment, que le navigateur n'envoie pas au serveur. La PWA l'efface de la barre d'adresse et de l'historique avant toute autre chose.
- Usage unique, valable 5 minutes, en mémoire de la fenêtre qui l'affiche : la fermer annule tout. **Le lien précédent continue de fonctionner jusqu'à la confirmation du nouveau.**
- **Scanner ou coller le lien.** Pas de code court à saisir : il faudrait un protocole de plus (PAKE) pour qu'il résiste aux essais.
- Le QR est dessiné par l'extension. Ni le serveur ni un service en ligne ne doivent le produire.

### 5.2 L'échange

Le téléphone commence. Prologue : `"egm-companion/1 pair"` ‖ `linkId`. `psk` = `secret`.

```text
Téléphone                         Relais                          Poste
   |-- 1. e, es, s, ss, psk { nom, engagement } ----------------->|  secret et échéance vérifiés
   |<-- 2. e, ee, se { } -----------------------------------------|
   |== 3. { aléa } ==============================================>|  le téléphone est bien là, maintenant
   |   affiche 482 913                                            |  affiche le nom et 482 913
   |                                                              |  la personne confirme, dans VS Code
   |<= 4. { relié, nom du projet, droits, jeton du relais } =====|
```

1. Le poste ignore tout message 1 qui ne se déchiffre pas : seul le QR donne le secret. Au premier valide, l'identifiant est consommé et le secret effacé.
2. Le poste ne demande rien à la personne **avant le message 3**. Un message 1 rejoué par le relais n'affiche donc aucune question.
3. **L'engagement :** le téléphone tire 32 octets, l'`aléa`, et n'en donne que le SHA-256 dans le message 1. Il révèle l'aléa dans le message 3, et le poste vérifie la correspondance.
4. **Le code à six chiffres** vient de l'empreinte finale `h` de la poignée de main : les 8 premiers octets de HMAC-SHA-256(clé `h`, `"egm-companion/1 code"` ‖ `aléa`), lus comme un entier gros-boutiste, modulo 1 000 000. La personne compare les deux écrans.
5. **La confirmation crée le lien** et choisit ses droits (étude, section 6.3). Si un autre projet était relié, VS Code le nomme et prévient que son lien sera perdu. Refus, fermeture ou 5 minutes écoulées : rien n'est gardé, et le lien précédent demeure.

**À quoi sert le code.** Il protège du QR photographié. Un tiers qui l'utilise le premier obtient un code, mais le téléphone de la personne n'en affiche aucun : le QR est déjà consommé. Il ne peut pas non plus lui en faire afficher un, faute de la clé privée du poste. Et s'il lui fait ouvrir une **autre** adresse, la sienne, l'engagement l'empêche de chercher par essais une clé qui donnerait le même code : une chance sur un million. La question dans VS Code est donc : « **Votre téléphone affiche-t-il 482 913 ?** », avec **Refuser** par défaut.

**Échec en route.** Si le message 2 ne se déchiffre pas ou n'arrive pas, par exemple parce que deux téléphones ont scanné le même QR, le téléphone affiche « QR déjà utilisé ou invalide ». Si le message 3 est faux, le poste annule sans afficher de code.

**Message 4 perdu.** Sans jeton de relais, le téléphone ne peut pas se connecter : il propose de recommencer. Le poste montre un lien jamais utilisé, que le nouveau remplacera.

**Côté téléphone,** un seul lien aussi. S'il en a déjà un, il demande avant de commencer : « Remplacer le lien avec *projet* ? ». Le nouveau reste à part jusqu'à un message 4 valide ; alors seulement, les clés, les données et les commandes en attente du précédent sont effacées. Si la personne refuse dans VS Code, l'ancien lien fonctionne toujours. S'il venait d'un autre ordinateur, celui-ci garde un lien que plus aucun téléphone ne peut utiliser.

## 6. Sessions

### 6.1 Ouverture

Une session relie **le téléphone et la fenêtre du projet**. Le téléphone commence, avec `KK`. Prologue : `"egm-companion/1 session"` ‖ `linkId` ‖ `windowId` ‖ `sessionId`.

```text
   |-- 1. e, es, ss { } ---------------->|  lien toujours actif ? (section 4)
   |<-- 2. e, ee, se { } ----------------|
   |== 3. { bonjour } ==================>|  session ouverte ici, pas avant
   |<= 4. { state, jalon } ==============|
```

- Les messages 1 et 2 sont vides : le premier peut être rejoué, et le contenu n'est pleinement protégé qu'ensuite.
- Le poste considère la session ouverte **au message 3**. D'ici là, elle ne remplace aucune session active et expire en 10 secondes†.
- Si le lien, la fenêtre ou la version diffère, les prologues diffèrent et la poignée de main échoue.
- Noise donne deux clés, une par sens. Une nouvelle session a toujours de nouvelles clés : rien ne se reprend, le poste renvoie un `state` complet.

### 6.2 Enveloppes

Trois formes, distinguées par `t`. Les champs en clair servent à l'aiguillage : le récepteur ne s'y fie pas, car le prologue fait échouer la poignée de main si l'un d'eux est faux.

| `t` | Champs en clair | Contenu `c` |
| --- | --- | --- |
| `pair` | `v`, `linkId`, `step` (1 à 4) | Messages de la section 5.2 |
| `hs` | `v`, `linkId`, `windowId`, `s`, `step` (1 ou 2) | Messages 1 et 2 de `KK` |
| `msg` | `v`, `s`, `n` | Message chiffré |

- `s` est le `sessionId`, `n` le numéro. Le message 3 de la section 6.1 est le premier `msg`, avec `n` = 0 ; les messages 3 et 4 de la section 5.2 utilisent de même les clés finales, à partir de 0 dans chaque sens.
- **Fenêtre :** le relais donne au téléphone le `windowId` connecté pour ce lien, le plus récent s'il y en a deux. Ce n'est qu'une indication. Le nom du projet ne circule que chiffré.

### 6.3 Messages

- **Numéro :** à partir de 0 dans chaque sens, il sert de nonce Noise. Le récepteur n'accepte que le numéro attendu. Plus petit : doublon, ignoré. Plus grand : un message manque, la session est fermée et rouverte.
- **Un envoi répété renvoie les mêmes octets.** On ne chiffre jamais deux contenus avec le même numéro. Tant qu'un `POST` n'a pas abouti, le suivant attend.
- **Un déchiffrement qui échoue** avec le numéro attendu ferme la session.
- **Battement dans les deux sens :** le poste en envoie un toutes les 15 secondes†, et le téléphone répond avec le dernier numéro reçu. Chacun détecte ainsi un message perdu, même le dernier.
- **Accusé de réception :** chaque commande en reçoit un, chiffré. Sans lui au bout de 10 secondes†, le téléphone rouvre une session et renvoie la commande avec le même `id`. Une réponse du relais ne vaut jamais accusé.
- **Découpage :** Noise limite un message à 65 535 octets. Le premier octet du clair vaut `1` si un morceau suit, `0` pour le dernier. Plafonds après réassemblage† : 2 Mo vers le téléphone, 64 Ko vers le poste.
- **Fin :** 12 heures† après l'ouverture, après 60 secondes† sans rien recevoir, à la fin du lien, ou au rechargement de la fenêtre. Une seule session à la fois : la plus récente l'emporte. Sur le téléphone, un verrou du navigateur (Web Locks) réserve la session à un seul onglet ; les autres affichent « Ouvert ailleurs ». Les clés éphémères sont effacées après la poignée de main, celles de session à la fin.

La limite de 12 heures renouvelle les clés. Elle n'arrête pas un voleur : une nouvelle session s'ouvre sans la personne. **Seule la désactivation du lien l'arrête.**

### 6.4 Commandes : validité et doublons

Comparer l'heure du téléphone à celle du poste serait fragile. À la place, chaque battement du poste porte un **jalon** : un numéro dont il retient l'heure d'émission. Chaque commande porte :

- `id` : 16 octets aléatoires, tirés au moment du geste ;
- `mark` : le dernier jalon reçu dans cette session ;
- `age` : le temps écoulé sur le téléphone entre le geste de la personne et **ce** chiffrement, recalculé à chaque nouvel envoi dans une autre session.

Le poste accepte si `age` + (maintenant − émission de `mark`) ≤ **2 minutes**. Le jalon a été émis avant le chiffrement : l'attente au relais est donc toujours comptée, et l'erreur va dans le sens du refus (une quinzaine de secondes au plus en temps normal). Un jalon inconnu ou un `age` négatif est refusé.

**Des deux côtés, une durée se mesure avec deux horloges**, la murale et la monotone, et on garde la plus grande : la seconde peut s'arrêter pendant une mise en veille. Si l'horloge murale recule, le poste refuse et le téléphone abandonne la commande. Une page rechargée ne renvoie jamais une commande. Mais Android ferme volontiers une page en arrière-plan : avant chaque envoi, le téléphone note donc l'`id`, le type et « partie sans accusé » dans IndexedDB, et affiche « Résultat inconnu » au retour.

**Le relais ne garde aucune commande pour un poste absent.** Sans session, rien ne peut être chiffré. C'est le téléphone qui garde la commande et l'envoie dans la session suivante, si elle s'ouvre avant 2 minutes, avec le même `id`. Il ne la renvoie jamais vers un autre `windowId`.

**Avant chaque commande**, le poste vérifie dans cet ordre :

1. **Lien :** secret et `link.json` relus et concordants (section 4) ; droit accordé.
2. **Doublon :** la fenêtre retient pendant 10 minutes† les `id` et leur résultat, ou « en cours ». Un `id` déjà vu renvoie ce résultat sans rien exécuter, **même après 2 minutes** : une commande exécutée n'est jamais annoncée comme expirée.
3. **Validité**, puis **cible** (`questionId`, `runId`).
4. L'`id` est noté, puis la commande exécutée.

**Ce que voit la personne :**

| État | Quand |
| --- | --- |
| Envoyée | Partie du téléphone, pas encore d'accusé |
| Reçue par le poste | Accusé de réception chiffré |
| Non transmise | Refus chiffré du poste, ou jamais partie du téléphone |
| **Résultat inconnu** | Partie sans accusé, et 2 minutes passées ou fenêtre rechargée |

Après un résultat inconnu, le téléphone attend un nouveau `state` avant de proposer quoi que ce soit. Pour un lancement ou une reprise, qu'aucun identifiant de question ne protège d'un doublon, il redemande une confirmation.

## 7. Fin du lien

- **Désactiver :** commande **EGM Office : Désactiver le compagnon**, depuis n'importe quelle fenêtre de cet ordinateur. Le téléphone peut aussi le demander, par la commande chiffrée `end` : retirer un accès n'exige aucun droit.
- **Relier un autre projet :** le premier lien est perdu ; pour revenir à ce projet, il faut un nouveau QR.
- **Effet :** la fenêtre reliée le constate avant d'exécuter une commande ou d'envoyer quoi que ce soit, battement compris. La sécurité ne dépend ni d'un signal entre fenêtres, ni du relais.
- **Dernier message :** dans une session ouverte, la fenêtre reliée envoie `ended`, chiffré, puis ferme et demande au relais d'oublier le lien. C'est le seul envoi permis ensuite. À sa réception, le téléphone efface les clés et les données **de ce `linkId` seulement**.
- **Ménage au relais :** la fenêtre qui désactive lit d'abord le jeton du relais, et fait la même demande 30 secondes† plus tard, au cas où la fenêtre reliée serait fermée. Une demande répétée réussit.
- **Téléphone absent à ce moment :** il ne voit que des poignées de main sans réponse et affiche « Poste injoignable ou lien désactivé ». Il **n'efface jamais rien sur la parole du relais**.
- **Pas d'extinction automatique au retour de la personne :** elle désactive quand elle le veut. En contrepartie, VS Code affiche **en permanence** que le compagnon est actif et pour quel projet, dans toutes les fenêtres, d'après le secret du lien. Un lien resté **30 jours†** sans session est désactivé.
- **Changer l'adresse du serveur** suspend le lien, sans le détruire : un réglage se saisit lettre par lettre. La barre d'état propose de le désactiver ; remettre l'ancienne adresse le rétablit.
- Ce qu'un téléphone volé a déjà reçu peut y rester.

## 8. Accès au relais

L'appairage reste la seule authentification des personnes. Les jetons ci-dessous protègent le relais et l'aiguillage, **pas le contenu**.

- **Poste :** en affichant le QR, il présente `linkId` et son jeton ; le relais en garde l'empreinte et exige le même ensuite.
- **Téléphone :** le poste crée son jeton, en donne l'empreinte au relais, et le remet au téléphone dans le message 4.
- **Pendant la création :** `linkId` donne accès à une boîte de quelques messages, effacée au bout de 5 minutes.
- **Conséquence de « l'appairage seul » :** qui connaît l'adresse du serveur peut s'en servir comme relais pour son propre poste. Limites de débit, plafonds de sessions et de taille sont donc obligatoires dès le lot 1.

## 9. Notifications push

Au lot 2a, la notification est **neutre** : « L'éléphant attend ». Le poste envoie au relais un signal en clair, « prévenir le téléphone de `linkId` », sans motif. Le relais apprend donc que la personne est attendue, rien de plus.

Le droit « Contenu dans les notifications » demande un chiffrement vers un téléphone **hors session**. La piste est le schéma à sens unique de Noise, `Noise_K_25519_AESGCM_SHA256`, déchiffré par le service worker. Il protège moins bien : une clé de téléphone volée permettrait de lire les anciennes notifications. À spécifier à part, avant de proposer ce droit.

## 10. Pièges à éviter

- **`IKpsk1` se perd facilement en route :** avec un `psk`, chaque clé éphémère passe aussi par `MixKey`. L'oublier donne un code qui fonctionne avec lui-même, mais n'est plus Noise. D'où les vecteurs publiés.
- **Ne jamais journaliser** lien, secret, jeton ou clé, ni dans la sortie de l'extension, ni dans les traces du serveur.
- **Les numéros repartent de 0** après la poignée de main ; ceux de la poignée de main sont internes à Noise.
- **Messages d'erreur identiques** vers le relais, quelle que soit la cause.
- **Aucune clé privée exportable** dans la PWA, même « pour déboguer ».

## 11. Tests à écrire au lot 1

Les cases cochées, et la partie des autres qui ne demande ni relais, ni VS Code, sont dans `office/engine/companion-protocol.test.ts` et `companion.test.ts`.

- [x] Vecteurs publiés de `KK` et d'`IKpsk1`, dans Node et dans un navigateur (ce dernier à la main).
- [x] Création du lien : secret faux, QR expiré, QR utilisé deux fois, engagement qui ne correspond pas à l'aléa, message 1 rejoué sans question affichée, refus, fermeture avant la confirmation (l'ancien lien tient toujours).
- [x] Session : prologue différent (lien, fenêtre, version), message 1 rejoué, message dupliqué, sauté, modifié, dernier message perdu, venu d'une autre session.
- [ ] Commandes : retenue 2 minutes par le relais, **téléphone mis en veille entre le geste et l'envoi** (à essayer aussi sur un vrai téléphone), accusé perdu puis renvoi après 2 minutes, `age` négatif, jalon inconnu, horloge reculée, même `id` dans deux sessions, fenêtre rechargée.
- [x] Fin du lien pendant une session, depuis une autre fenêtre, sans coopération du relais ; lien créé sur un autre projet : le premier ne reçoit ni n'exécute plus rien.
- [x] `link.json` modifié, fabriqué, ou ancien fichier remis en place : refusé.
- [x] Deux fenêtres qui confirment un lien au même moment ; arrêt brutal entre le secret et le fichier ; rechargement de VS Code sans nouveau QR.
- [ ] Une fenêtre locale et une fenêtre WSL : le second lien détruit le premier.
- [ ] Téléphone déjà relié qui scanne un nouveau QR : refus dans VS Code, puis `ended` de l'ancien lien reçu après le message 4.
- [ ] Réglage ou adresse du serveur changés pendant que VS Code est fermé ; page du téléphone tuée après l'envoi d'une commande ; deux onglets.
- [ ] Un relais de test qui enregistre tout : ni secret, ni nom, ni contenu en clair.

## 12. Choix validés

1. **Un seul schéma, sans signature** (sections 1 et 3). Une signature servirait à prouver à un tiers qui a envoyé une commande ; ce besoin n'existe pas ici.
2. **Lien à scanner ou à coller**, sans code court (5.1).
3. **Durées et plafonds** marqués †, surtout : session de 12 heures, lien inutilisé désactivé après 30 jours.
4. **Téléphone volé et déverrouillé :** l'empreinte ou le code du téléphone est redemandé avant d'autoriser une commande, au lot 2b, pour ce seul droit. La vérification se fait dans la PWA : elle gêne un voleur, pas une PWA piégée.
5. **Implémentation :** environ 150 lignes à nous sur WebCrypto, plutôt qu'une bibliothèque Noise embarquée, pour rester sans dépendance. Elles sont vérifiées par les vecteurs publiés, et une **relecture de sécurité** a lieu avant la livraison du lot 1.
6. **Un seul lien**, un téléphone et un projet, activé et désactivé à la demande. Relier un autre projet détruit le premier. Ce choix retire la clé durable du poste, la liste des téléphones et leur révocation un par un.
