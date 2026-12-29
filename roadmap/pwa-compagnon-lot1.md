# Compagnon : plan du lot 1 (socle)

> Plan **validé le 29 décembre 2026**, écarts avec l'étude compris. Étapes 1 à 4 écrites ; le jalon A reste à passer sur un vrai téléphone. Suite de l'[étude](pwa-compagnon-etude.md) (section 10) et du [protocole des clés](pwa-compagnon-cles.md). Une étape = une branche partie de `dev` = une PR vers `dev`.

## Résultat attendu

Avant de quitter son poste, la personne active le compagnon, scanne le QR code et **suit l'action en cours sur son téléphone Android, en lecture seule**. Elle le désactive quand elle veut. Compagnon éteint, l'extension se comporte exactement comme aujourd'hui.

**Pas dans ce lot :** répondre, autoriser une commande, arrêter une action, lire les documents, notifications push (lot 2) ; Willy (lot 4) ; lancer (lot 5).

## Étapes

| # | PR | Contenu | Vérifiable par |
| --- | --- | --- | --- |
| **1** | Protocole | Noise (`KK`, `IKpsk1`), enveloppes, numéros, découpage, battement, jalons. Un seul fichier, sans réseau ni VS Code | Vecteurs publiés ; tests de la section 11 du protocole qui ne demandent ni relais, ni VS Code |
| **2** | Serveur | Relais SSE + `POST`, boîte de création, jetons, limites de débit, fichiers de la PWA, `Dockerfile`, CI propre à `companion/` | Faux poste et faux téléphone à travers un vrai serveur ; un relais qui note tout ne voit aucun contenu |
| **3** | Lien, côté extension | Réglages, **Activer / Désactiver le compagnon**, QR code, code à six chiffres, secret et `link.json`, barre d'état, reconnexion | Banc d'essai de l'extension ; compagnon éteint : les scénarios actuels passent sans changement |
| **4** | Lien, côté téléphone | PWA minimale : scanner ou coller, code, « Connecté à *projet* », hors ligne, fin du lien | **Jalon A**, sur un vrai téléphone |
| **5** | Suivi | Projection des événements, `state` et flux ; écran Suivi : étape, goldfish, durée, dernier livrable, question en attente **affichée sans réponse possible** | **Jalon B** : une vraie action suivie du début à la fin |
| **6** | Scène | La vraie scène, dessin vectoriel, pause quand l'écran est masqué, plein écran paysage | **Jalon C** : fluidité et batterie sur le téléphone |
| **7** | Livraison | Relecture de sécurité, documentation, image, essai au bureau, suppression de `companion/trial/` | Liste de contrôle ci-dessous |
| **V** | Veille | Option `egmOffice.preventSleep` | Indépendante : à tout moment, utile sans téléphone |

**Ordre :** 1, puis 2 et 3 (indépendantes l'une de l'autre), puis 4, 5, 6, 7. Le jalon A arrive volontairement tôt : le vrai téléphone est la plus grande inconnue restante (version de Chrome, mise en veille, réseau mobile).

## Où va le code

```text
office/companion/protocol.js     étape 1, chargé par l'extension et copié dans la PWA
office/companion/link.cjs        étape 3, secret et link.json, sans VS Code (stockage reçu en paramètre)
office/companion/qr.cjs          étape 3, générateur de QR code
office/companion/relay.cjs       étape 3, connexion au relais
office/companion/page.cjs        étape 3, page du QR code
office/companion/window.cjs      étape 3, tout ce qui touche à VS Code
office/companion/companion.cjs   étapes 3 et 5, connexion, session, abonnement au journal
office/companion/project.cjs     étape 5, événements du moteur vers le modèle du téléphone
companion/server/                étape 2
companion/pwa/phone.js           étape 4, lien et sessions du téléphone, sans interface
companion/pwa/                   étapes 4 à 6, écrans, stockage, installation
```

- **`protocol.js` existe en deux exemplaires**, car `companion/` ne dépend pas d'`office/`. Un test compare les deux fichiers : ils doivent être identiques.
- **`extension.cjs` ne gagne que des points d'accroche :** deux commandes, la barre d'état, un appel au démarrage. Le module n'est chargé que si le réglage est actif.
- Une règle de CI par dossier : les tests de `companion/` ne tournent que s'il change, ou si `protocol.js` change.

## Jalon A : à essayer sur le téléphone

- [ ] La page s'ouvre en HTTPS et s'installe ; version de Chrome notée.
- [ ] QR code lu depuis la page, puis depuis l'appareil photo ; lien collé.
- [ ] Même code des deux côtés ; « Connecté à *projet* ».
- [ ] Écran éteint 10 minutes, puis rallumé : la connexion revient seule.
- [ ] Passage du Wi-Fi au réseau mobile.
- [ ] VS Code fermé puis rouvert : hors ligne, puis connecté sans nouveau QR code.
- [ ] Désactivation depuis le téléphone, puis depuis l'ordinateur.

## Ce que le code actuel impose

1. **`journal.load()` ne prévient pas ses abonnés.** Quand la personne ouvre une ancienne action, `showRun` recharge le journal et prévient lui-même le panneau : le téléphone ne le saurait pas. L'étape 5 ajoute un avis aux abonnés, et vérifie avec le banc que le panneau reçoit toujours les mêmes messages.
2. **La dernière action n'est relue que si le panneau s'ouvre** (`lastRun`, au message `ready`). Après un rechargement de VS Code, le compagnon doit déclencher cette lecture lui-même, sans qu'elle soit faite deux fois.
3. **Borne de reprise :** les éléments du journal n'ont pas de numéro. L'étape 5 en ajoute un, pour que le flux reprenne juste après l'instantané, sans trou ni doublon.
4. **L'action affichée est toujours celle qui tourne**, s'il y en a une : l'extension refuse d'en montrer une autre pendant ce temps. Le téléphone suit donc simplement ce que montre le panneau.
5. **L'activité détaillée des agents** peut atteindre 5 000 éléments. Le téléphone ne reçoit que l'état courant de chacun, pas l'historique.
6. **La scène se pilote par événements** (`handle`, `leadActivity`, `fishActivity`), avec les mêmes types que le moteur. La projection garde donc ces types tels quels, réduits aux champs utiles, plutôt que d'en inventer d'autres.

## Écarts avec l'étude (validés)

1. **Pas de base de données au lot 1.** Le poste présente à chaque connexion son jeton et l'empreinte de celui du téléphone : après un redémarrage du serveur, tout se rétablit seul, sans volume Docker. SQLite n'arrive qu'au lot 2a, pour les abonnements push. Pendant la coupure, un tiers qui connaîtrait `linkId` pourrait occuper la place : il gênerait la connexion, sans rien pouvoir lire.
2. **Dessin vectoriel seulement sur le téléphone**, le rendu par défaut de l'extension. Le pixel art et les thèmes supplémentaires ne sont pas copiés.
3. **Réglage marqué « expérimental »** tant que le lot 2 n'est pas livré : suivre sans pouvoir répondre ne remplit que la moitié du besoin.

## Non-régression

À chaque étape :

- [ ] Tests du moteur, tests Python et banc de l'extension : aucun échec, aucun scénario retiré.
- [ ] Compagnon éteint : aucun module chargé, aucune connexion, mêmes messages au panneau. Un scénario du banc le vérifie à partir de l'étape 3.
- [ ] VSIX : les fichiers de `office/companion/` y sont, rien de `companion/`.
- [ ] Textes en français et en anglais.

Le réglage reste éteint par défaut : `dev` peut donc être fusionnée dans `main` entre deux étapes sans montrer un compagnon inachevé.

## Livraison (étape 7)

- [ ] Relecture de sécurité par un agent indépendant : code du protocole, serveur, stockage du lien.
- [ ] Vrai téléphone : écran éteint 10 minutes, passage du Wi-Fi au réseau mobile, page fermée par Android.
- [ ] Fin du lien : depuis une autre fenêtre, depuis le téléphone, serveur arrêté, VS Code rechargé.
- [ ] Fenêtre locale et fenêtre WSL, si la personne utilise WSL.
- [ ] Essai du canal au bureau.
- [ ] Une vraie action suivie en entier, **avec l'accord de la personne** (elle consomme des requêtes).

## Ce qu'il faudra de la personne

| Quand | Quoi |
| --- | --- |
| Étape 1 | L'accord pour télécharger un fichier de vecteurs de test publics (environ 1,7 Mo), dont seuls deux seront gardés |
| Étape 4 | Le serveur déployé derrière un reverse proxy, une adresse en HTTPS, et le téléphone Android |
| Étape 5 | L'accord pour une vraie action |
| Étape 7 | L'essai au bureau et la publication manuelle de l'image |

## Risques du lot

| Risque | Parade |
| --- | --- |
| Chrome pour Android sans X25519, ou trop ancien | Vérifié dès le jalon A ; message clair, sans repli |
| Android coupe la connexion écran éteint | Attendu : au retour, nouvelle session et `state` complet. Prévenir écran éteint relève du push (lot 2a) |
| Générateur de QR code fautif | Comparé à des QR connus, puis lu par le vrai téléphone. Le lien à coller sert de secours |
| Scène trop gourmande | Étape séparée : le suivi fonctionne sans elle |
| Copies qui divergent (`protocol.js`, scène) | Test d'égalité pour le protocole ; report manuel pour la scène, noté dans les deux dossiers |
