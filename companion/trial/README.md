# Essai du canal du compagnon

Outil du **lot 0** de l'[étude du compagnon](../../roadmap/pwa-compagnon-etude.md) (questions 3 et 11). Il répond à une question : depuis le réseau réel du poste, un flux SSE et des `POST` atteignent-ils le serveur sans être bloqués, retenus ou coupés ?

Ce n'est pas le compagnon : pas d'appairage, pas de chiffrement de bout en bout, aucune donnée d'EGM envoyée. À supprimer quand la question sera tranchée.

| Fichier | Rôle |
| --- | --- |
| `server.mjs` | Serveur d'essai : un seul fichier, sans dépendance |
| `Dockerfile`, `compose.example.yaml` | Le même serveur en image, et un exemple de compose |
| `channel.cjs` | Faux poste : les contrôles et le rapport |
| `extension.cjs`, `package.json` | Lance le faux poste **dans VS Code**, là où vivra le compagnon |
| `channel.test.mjs` | Vérifie que l'essai repère un proxy qui retient, regroupe, coupe ou modifie |

## 1. Lancer le serveur

Sur la machine qui hébergera le compagnon, derrière le même reverse proxy HTTPS. Copiez-y `server.mjs`, puis créez un jeton :

```bash
export TRIAL_TOKEN="$(openssl rand -hex 24)"; echo "$TRIAL_TOKEN"
```

```bash
docker run --rm -d --name egm-essai -p 127.0.0.1:8080:8080 -e TRIAL_TOKEN -v "$PWD/server.mjs:/server.mjs:ro" --user node --read-only --init node:22-alpine node /server.mjs
```

Le port n'est ouvert que sur la machine : le reverse proxy doit y envoyer une adresse en `https://`. S'il tourne lui-même dans un conteneur, mettez les deux sur le même réseau Docker à la place de `-p`. Le serveur s'arrête seul au bout de 24 heures.

Un reverse proxy peut lui aussi retenir le flux ou couper une connexion longue. Avec nginx :

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_read_timeout 1h;
    client_max_body_size 1m;
}
```

Depuis n'importe quel navigateur, `https://<adresse>/health` doit afficher `"trial":"egm-channel"`.

### En local, avec Docker Desktop

Pour essayer l'outil avant d'avoir un serveur. Sous PowerShell, à la racine du dépôt (le jeton est copié dans le presse-papiers) :

```powershell
$env:TRIAL_TOKEN = [guid]::NewGuid().ToString('N'); Set-Clipboard $env:TRIAL_TOKEN
```

```powershell
docker run --rm -d --name egm-essai -p 127.0.0.1:8080:8080 -e TRIAL_TOKEN -v "$PWD\companion\trial\server.mjs:/server.mjs:ro" --user node --read-only --init node:22-alpine node /server.mjs
```

L'adresse à donner est `http://localhost:8080`. Cela vérifie le conteneur et l'outil, **pas le réseau** : la question du proxy reste ouverte jusqu'à un essai avec un serveur distant en HTTPS.

### Sur un serveur, l'image chargée depuis un fichier

Sur le poste, à la racine du dépôt (`linux/arm64` pour un serveur ARM) :

```powershell
docker build --platform linux/amd64 -t egm-channel-trial:1 companion/trial
```

```powershell
docker save -o dist/egm-channel-trial-1-amd64.tar egm-channel-trial:1
```

Sur le serveur : `docker load -i egm-channel-trial-1-amd64.tar`, ou l'import d'image de l'interface Docker. Lancez-la à partir de [`compose.example.yaml`](compose.example.yaml), avec `TRIAL_TOKEN` dans ses variables, derrière un reverse proxy qui fournit le HTTPS. Un filtre par pays ou par adresse doit accepter le réseau d'où part l'essai.

## 2. Lancer l'essai sur le poste

Depuis le réseau habituel (bureau, VPN, télétravail : un essai pour chacun). À la racine du dépôt :

```powershell
code --new-window --extensionDevelopmentPath="$PWD\companion\trial"
```

Une fenêtre VS Code s'ouvre avec l'outil chargé, sans rien installer. `Ctrl+Maj+P`, puis **EGM : essayer le canal du compagnon** : adresse, jeton, durée. Gardez le poste éveillé jusqu'au rapport, qui s'ouvre dans un onglet. Il ne contient **ni l'adresse, ni le jeton**.

Hors de VS Code, `node companion/trial/channel.cjs https://<adresse>` fait les mêmes contrôles (jeton dans `TRIAL_TOKEN`), mais ignore les réglages de proxy et les certificats de VS Code : **c'est le résultat dans VS Code qui compte**.

## 3. Lire le résultat

| Contrôle | S'il échoue |
| --- | --- |
| Serveur joint | Adresse, DNS, certificat, ou page d'un proxy à la place du serveur |
| Flux immédiat | SSE bloqué ou retenu, par le proxy du poste **ou** le reverse proxy du serveur |
| Aller-retour | Les `POST` ou leur réponse par le flux ne passent pas |
| Envoi de 300 Ko chiffrés | Un filtre refuse ou modifie un contenu illisible pour lui |
| Requête tenue 25 s | Le repli sans SSE ne passerait pas non plus |
| Flux muet 2 min | « Attention » est courant et sans gravité : il faut un battement |
| Flux avec battement | Coupures : la reconnexion devient indispensable |

Si le flux est retenu, refaites l'essai depuis un autre réseau (partage de connexion du téléphone) : si l'échec persiste, il vient du reverse proxy et non du réseau du poste.

## 4. Nettoyer

```bash
docker stop egm-essai
```

Retirez ensuite l'adresse du reverse proxy.
