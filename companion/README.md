# Compagnon d'EGM Office : serveur et page du téléphone

> **En construction** (lot 1, [plan](../roadmap/pwa-compagnon-lot1.md)). Un téléphone Android peut être relié à un projet ouvert dans VS Code ; il n'affiche encore que l'état de la connexion.

Ce serveur fait passer des messages chiffrés entre VS Code et un téléphone, et sert la page du téléphone. Il ne détient aucune clé, n'écrit rien sur le disque et ne journalise rien sur personne. Aucune dépendance.

| Dossier | Contenu |
| --- | --- |
| `server/` | Le relais et ses tests |
| `pwa/` | La page du téléphone, installable, et la **copie** de [`office/companion/protocol.js`](../office/companion/protocol.js) |
| `trial/` | L'outil d'essai du canal (lot 0), retiré à la fin du lot 1 |

## Lancer

```shell
node server/main.mjs                       # http://localhost:8080
node --test "server/*.test.mjs"
docker build -t egm-office-companion:0.1.0 .
```

Exemple générique : [`compose.example.yaml`](compose.example.yaml), à placer derrière votre reverse proxy. Celui-ci doit fournir le HTTPS, sans lequel le navigateur du téléphone n'ouvre ni la caméra ni le chiffrement, et laisser passer les réponses `text/event-stream` sans les retenir.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `8080` | Port d'écoute |
| `TRUST_PROXY` | absent | `1` seulement derrière un reverse proxy : l'adresse de l'appelant est alors la dernière de `X-Forwarded-For`. Sans proxy devant, ce réglage laisserait chacun échapper aux limites |

**Ce que le serveur voit :** les adresses IP, un identifiant aléatoire par lien, celui de la fenêtre, l'heure et la taille des messages. Ni le nom du projet, ni celui du téléphone, ni aucun contenu. **Limite :** il sert aussi la page du téléphone. Qui prend le contrôle du serveur peut servir une page piégée ([étude](../roadmap/pwa-compagnon-etude.md), section 6).

## Page du téléphone

| Fichier | Rôle |
| --- | --- |
| `phone.js` | Le lien, la connexion et les sessions, sans interface. Testé avec le vrai relais et le code de l'extension, dans [`office/engine/companion.test.ts`](../office/engine/companion.test.ts) |
| `app.js`, `texts.js`, `style.css` | Les écrans, en français et en anglais |
| `store.js` | Le seul lien, dans IndexedDB ; la clé privée n'est pas exportable |
| `sw.js` | Ouvre la page sans réseau. `VERSION` change avec les fichiers : `server/pwa.test.mjs` donne la valeur à y mettre |

Il faut Chrome 133 ou plus récent (X25519). Un seul onglet parle au serveur à la fois ; les autres proposent « Utiliser ici ».

## Contrat

Toutes les adresses commencent par `/api/1/`. Le lien et le jeton sont dans des en-têtes, jamais dans l'adresse, qu'un proxy peut noter.

| Appel | Par | En-têtes | Effet |
| --- | --- | --- | --- |
| `GET computer` | poste | `Companion-Link`, `Authorization`, `Companion-Phone`, `Companion-Window`, `Companion-Pair: 1` à la création | Ouvre son flux ; crée le lien s'il est inconnu |
| `POST computer` | poste | `Companion-Link`, `Authorization` | Une enveloppe `pair`, `hs` ou `msg` pour le téléphone |
| `DELETE computer` | poste | idem | Oublie le lien ; réussit aussi s'il est inconnu |
| `GET phone` | téléphone | idem | Ouvre son flux |
| `POST phone` | téléphone | idem | Une enveloppe `hs` ou `msg` pour le poste |
| `GET pair`, `POST pair` | téléphone sans jeton | `Companion-Link` | Flux et envoi pendant la création du lien |

- `Authorization` vaut `Bearer <jeton>`, 32 octets en base64url. `Companion-Phone` est le SHA-256, en base64url, du **texte** du jeton du téléphone.
- **Une enveloppe par `POST`**, 90 000 octets au plus, 4 096 pendant la création.

**Événements du flux**

| Événement | Vers | Données |
| --- | --- | --- |
| `msg` | tous | L'enveloppe |
| `computer` | téléphone | `{ windowId }`, ou `null` si le poste est absent |
| `phone` | poste | `{ present }` |
| `ready` | téléphone à relier | La boîte est ouverte |
| `replaced` | poste, téléphone | Un flux plus récent a pris la place : **ne pas se reconnecter tout seul**, sinon deux fenêtres se chassent sans fin |
| `beat` | tous | Toutes les 15 secondes |

**Réponses**

| Code | `error` | Sens |
| --- | --- | --- |
| 204 | | Mis en route. **Ne prouve pas la réception**, que seul l'autre côté confirme |
| 400 | `format`, `version` | Enveloppe ou en-têtes incorrects |
| 401 | `refused` | Lien inconnu ou jeton faux, sans distinction |
| 404 | `version`, `path` | Autre version de l'API, adresse inconnue |
| 409 | `absent` | L'autre côté n'est pas là : rien n'est gardé |
| 413 | `size` | Enveloppe trop grande |
| 429, 503 | `busy`, `full` | Limite atteinte : réessayer plus tard |

**À savoir**

- **Rien n'est mis en attente** pour un côté absent. Un flux coupé ou trop lent perd ses messages : les deux côtés ouvrent alors une nouvelle session. Seules les réponses du poste pendant la création sont gardées, 5 minutes au plus, car le téléphone peut s'endormir pendant que la personne confirme.
- **Après un redémarrage,** chaque lien revient quand son poste se reconnecte. D'ici là, le téléphone reçoit `refused` : il ne doit **jamais** en conclure que le lien est détruit.
- Un lien sans aucun flux est oublié au bout de 10 minutes.
- **Limites :** 200 liens en tout ; par appelant, 20 liens, 40 flux, 10 créations et 300 requêtes sans bon jeton par minute ; par lien, 600 requêtes et 30 Mo par minute. Un appelant est une adresse IPv4 ou un réseau IPv6 `/64` : les collègues d'un même bureau partagent les leurs.
