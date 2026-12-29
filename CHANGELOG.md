# Journal des modifications

## Non publié

### EGM Office

- L'éléphant est tenu plus clairement de poser ses questions, et leurs options, dans la langue de travail :
  il recopiait parfois en anglais le texte cité par EGM. Il doit aussi garder l'ordre des options d'EGM,
  dont la première est celle par défaut, et donner sa préférence avant la question. C'est une consigne
  au modèle, pas un contrôle ; elle vaut pour les nouvelles actions.

## 0.58.1 — 2026-12-27

### EGM Office (extension 0.58.1)

- Sécurité des commandes de l'éléphant avec Codex CLI. Le bac à sable de Codex ne protège pas de ce qui
  est accepté : une commande ou une modification qu'il bloque peut être relancée sans lui. EGM Office
  acceptait à tort, sans vous demander :
  - sous Windows, une commande affichée `rg x` qui pouvait lancer un fichier du projet nommé `'rg.bat` ;
  - un fichier déplacé ou écrit hors du projet, y compris à travers un lien ou une jonction ;
  - la relance d'une lecture sans le bac à sable. Toute relance vous est maintenant demandée, et le cadre
    le dit ;
  - sous Windows, une recherche `rg "x --pre programme"` passée par deux shells ou par `cmd`, qui perd
    ses guillemets et lance ce programme ;
  - des lectures qui pouvaient sortir du projet par un lien (`gc *\x.md`, `gc lien.\x.md`, `dir /s`, `grep -R`) ou ne
    jamais finir (`type con`, `tail -f`).
- Sous Windows, une commande citant un partage `\\serveur\…` ne fait plus contacter ce serveur avant
  votre réponse (depuis la 0.58.0).
- Avec Codex CLI, les modifications dans `.git`, `.vscode`, `.idea`, `.codex`, `.claude`, `.husky` et
  `.mcp.json` sont demandées.
- Le cadre d'accord montre la destination d'un fichier déplacé, l'accès réseau ou les permissions demandés.
  Une commande très longue ne fige plus EGM Office.
- Les lectures entre apostrophes (`cat 'docs/a.md'`) et `rg --max-count=5` ne sont plus demandées avec Codex.
- Le bureau n'annonce plus une étape de revue que l'éléphant ne fait que citer avant de commencer
  (« Étape 9 » au début d'une revue sans plan d'implémentation).

## 0.58.0 — 2026-12-27

### EGM Office (extension 0.58.0)

- **Dessin vectoriel du bureau, par défaut** : les bureaux classique, moderne et tamisé sont dessinés
  en formes lisses, nettes à toutes les tailles, avec les mêmes personnages, costumes et déplacements.
  Pour retrouver le pixel art, choisissez-le dans la roue dentée (« Style de dessin ») ou mettez
  `egmOffice.renderer` sur `pixel`. Les thèmes sans version vectorielle restent en pixel art. Un thème d'une
  autre extension (le pack de thèmes, un thème d'entreprise) peut apporter la sienne, dans un
  second fichier déclaré à côté du premier (`vector`).
- Les textes de l'interface sont sortis du code : un fichier JSON par langue dans
  `office/media/locales/ui/`, `documents/` pour les avis demandés et `demo/` pour la démo, avec un
  guide pour les traduire. Aucun de ces textes ne change.
- Les mots cherchés dans ce que les agents écrivent (nom d'un rapport, gravités, pause, statut, étape)
  sont aussi dans les fichiers de `documents/` : une langue de documents s'ajoute sans toucher au
  code. Les mots reconnus ne changent pas.
- Correction : un mot comme « sérénité » ne compte plus comme un constat mineur. Un constat d'une autre
  gravité qui contenait un tel mot n'était pas compté ; il l'est maintenant.
- L'interface et les documents sont proposés en français et en anglais seulement :
  - l'espagnol et l'allemand sont retirés de l'interface. Un réglage `egmOffice.uiLanguage` resté sur
    l'une de ces langues suit la langue de VS Code, ou l'anglais si elle n'est pas proposée ;
  - l'espagnol, l'allemand, l'italien et le portugais ne sont plus proposés dans `egmOffice.language`.
    « Autre » permet encore de les demander, et un réglage déjà enregistré reste suivi, avec les titres
    des avis en anglais. Les réponses des avis déjà écrits dans ces langues ne sont plus reconnues dans
    le visualiseur ; leurs fichiers restent tels quels.
- Sécurité des commandes de l'éléphant :
  - « Toujours autoriser pour cette action » et les réponses données à Claude Code ne sont plus gardés
    dans le dossier de l'action, où l'éléphant peut écrire, mais dans l'espace de stockage de
    l'extension. Une action commencée avec une version précédente redemande donc votre accord ;
    « Annuler la reprise » l'oublie aussi ;
  - quand Codex CLI demande un accord, EGM Office ne le donne de lui-même que pour une simple lecture,
    seule, sur des fichiers du projet ou du paquet EGM. Des commandes comme `find . -delete` ou, sous
    Windows, `dir (Remove-Item …)` pouvaient passer. En cas de doute, il vous demande : attendez-vous
    à quelques demandes de plus. Sous Windows, les lectures passées par PowerShell ou `cmd.exe`, comme
    Codex les envoie, restent sans demande, et la commande s'affiche sans cet habillage ;
  - la demande d'accord et le journal montrent le dossier où la commande s'exécuterait quand ce n'est
    pas celui du projet, et ses autres options ;
  - un projet ne peut plus fixer `egmOffice.elephantCommands`, les chemins des CLI (`copilotPath`,
    `claudePath`, `codexPath`) ni les réglages `egmOffice.notifications.apprise.*` : ils se règlent
    dans vos réglages utilisateur, et une valeur dans `.vscode/settings.json` est ignorée.
- Correction : un double clic sur « Autoriser » pouvait autoriser aussi la commande suivante. Les
  boutons attendent un court instant quand une autre commande s'affiche, et le mot écrit pour la
  précédente est effacé.
- Correction : à la reprise d'une action interrompue, une ancienne demande d'accord restait affichée
  alors que plus rien ne l'attendait.

### Installateur

- `--office-engine` modifie uniquement le réglage à la racine de `settings.json`, pas les réglages imbriqués.
- `uninstall --with-office` peut être relancé si VS Code n'a pas pu retirer l'extension après la suppression des fichiers EGM.
- La vérification de l'amont avec `--json` renvoie aussi du JSON quand EGM est déjà à jour.

## 0.57.2 — 2026-12-23

### EGM Office (extension 0.57.2)

- Correction : « Annuler la reprise » effaçait les avis demandés, remplis ou importés depuis la
  reprise. Ils restent maintenant tels quels.
- Correction : après une démo de brainstorm annulée à la saisie de l'idée, un questionnaire créé sur
  l'action affichée n'était pas enregistré.
- Corrections dans les avis demandés :
  - un bloc de code dans une question ou une réponse ne cache plus les questions suivantes, et ses
    lignes « # » ne passent plus en gras ;
  - une question refusée parce que le fichier a changé ne se rouvre plus sur une autre question ;
  - une fin de ligne avec un espace n'affiche plus à tort que le fichier a changé ;
  - un questionnaire vide importé n'est plus classé comme une réponse reçue.
- Avis demandés avec Codex, en particulier avec un modèle local :
  - Willy et le document d'avis lisent les fichiers sous Windows sans abîmer les accents, comme
    l'éléphant et les goldfish ;
  - une source qui nomme plusieurs sections, ou abrège un titre, n'est plus signalée à tort comme
    introuvable ;
  - Willy a 20 minutes pour répondre au lieu de 10.
- Corrections : chemins abîmés dans une action venue d'un dossier à la racine (`/app`) ; accents
  abîmés dans un `.gitignore` qui n'est pas en UTF-8 quand on change l'option de partage.

## 0.57.1 — 2026-12-23

### EGM Office (extension 0.57.1)

- **Avis demandés, document toujours lisible par le visualiseur** : la réponse du modèle est acceptée
  sous plus de formes (titre à côté de son marqueur, réponse dans un bloc de code…), et le document
  est relu avant d'être écrit. S'il manque une question, son titre ou son texte, aucun document n'est
  créé et un message le dit ; la réponse du modèle est gardée dans `opinions/rejected-answer.txt`.
- Correction : une source dont la section porte des crochets (« [R1] Erreurs ») s'affiche en entier.

## 0.57.0 — 2026-12-23

### EGM Office (extension 0.57.0)

- **Répondre à un avis demandé dans le visualiseur** : la partie « Votre réponse » du document
  devient un formulaire (décision, pourquoi, nom et date). Ce qui est tapé est enregistré dans le
  fichier `.md`, qu'on peut toujours remplir dans l'éditeur ou envoyer. **Utiliser dans ma
  réponse** met les décisions dans la réponse à l'éléphant, point par point, sans l'envoyer, et
  signale les points sans décision. Si l'avis concerne une question déjà passée, le texte le dit.
- **Ajouter un document…**, dans le bloc « Avis demandés », à tout moment pendant ou après une
  action : la réponse renvoyée par un collègue, ou un questionnaire préparé à l'avance, où qu'il
  soit. Une copie est gardée avec l'action, sans remplacer l'original. **Nouveau questionnaire…** en
  crée un vide, avec un contexte puis des questions, et ✕ met un document à la corbeille.
- **Questions d'un avis modifiables dans le visualiseur** : ajouter, modifier ou supprimer une
  question, avec le texte qui l'explique. **Ajouter des informations** complète un document préparé
  par Willy, dans une section à part.
- Commande **Créer l'archive (zip) d'une action, pour analyse** : le dossier de l'action, les
  versions utiles et, au choix, les documents écrits, à transmettre en cas de souci. Rien n'est
  envoyé.
- **Partager les actions EGM de ce projet dans Git** : case de la roue dentée, désactivée par
  défaut, qui permet de commiter `.egm-office/` pour reprendre une action sur une autre machine ou
  par un collègue. Les autorisations de commandes ne sont pas partagées. L'installateur respecte ce
  choix.
- Une action reprise dans un projet déplacé ou cloné ailleurs retrouve ses documents et rapports.

## 0.56.1 — 2026-12-23

### EGM Office (extension 0.56.1)

- Correction : « Reprendre cette action », dans « Et ensuite ? », reprend directement l'action
  affichée pour la compléter, au lieu d'ouvrir la liste des actions passées.
- Correction : dans le journal et les questions, un document cité sans son dossier
  (« critic_report.md ») s'ouvre au clic ; un fichier introuvable est signalé.
- Correction : une revue que l'éléphant met en pause pour vous laisser modifier le document
  s'affiche « en pause », et non plus « terminée » ; la liste des actions à reprendre aussi.
- Correction : à côté d'une question longue, les blocs et le journal pouvaient s'agrandir et se
  réduire sans fin, ou remonter sous le bureau.
- Correction : une question longue affichée en grand passait sous les blocs repliés.

## 0.56.0 — 2026-12-23

### EGM Office (extension 0.56.0)

- **Demander l'avis de quelqu'un** : après une étape de revue, ou quand on désigne des points
  (« les points majeurs »), le document énonce chaque constat avec le passage concerné, la
  recommandation du relecteur et les réponses possibles, et une décision à remplir pour chacun.
  Il s'en tenait à la question « Comment souhaitez-vous poursuivre ? ».
- Pendant que Willy prépare ce document, la précision et le modèle ne sont plus modifiables.
- Un bloc **Avis demandés**, sous les goldfish, liste les documents préparés pendant l'action.
- Lecteur de documents : un bouton **Rafraîchir** relit le fichier après une modification dans
  l'éditeur, sans perdre sa place ; il signale les modifications pas encore enregistrées.
- Une question longue agrandit son cadre : à côté du bureau, le journal lui laisse la place
  et les listes restent sous le bureau ; en colonne, elle va jusqu'à la hauteur du panneau. Une
  question courte ne change rien.
- Les boutons secondaires ont une fine bordure : avec un thème VS Code qui ne leur donne pas de
  fond, ils se confondaient avec du texte.
- Correction : après une commande autorisée, un panneau rouvert pendant l'action restait sur
  « attend votre réponse » alors que les goldfish travaillaient.

## 0.55.0 — 2026-12-23

### EGM Office (extension 0.55.0)

- **Demander l'avis de quelqu'un** : quand une question de l'éléphant s'adresse à une autre
  personne (un architecte, par exemple), un agent prépare un document d'une à deux pages à lui
  envoyer : le contexte, la question et ses options mot pour mot, ce que chacune implique, ce
  qu'on ne sait pas. EGM Office retire les extraits qui ne sont pas mot pour mot dans leur
  fichier et signale les sources introuvables. On le relit, on le copie, puis on colle la réponse
  reçue avec le nom de son auteur. L'action peut être arrêtée en attendant : la reprise ramène
  la question et le document.
- Le bouton « Demander de l'aide » devient **« Demander à Willy »**.

## 0.54.0 — 2026-12-23

### EGM Office (extension 0.54.0)

- **Réglages sur l'écran d'accueil** : sous « Comment commencer », à la place des cadres encore
  vides (éléphant, goldfish, journal), on choisit la langue de l'interface, la langue de travail,
  le thème du bureau et la taille du texte, et une case active ou non les notifications quand
  l'éléphant pose une question. Chaque choix s'applique aussitôt et s'enregistre dans
  les réglages de VS Code. La langue de travail vaut pour les prochaines actions : celle en
  cours garde la sienne.
- **Roue dentée à droite d'« Aide »** : elle ouvre ces mêmes réglages à tout moment, même
  pendant une action. Un clic ailleurs ou <kbd>Échap</kbd> les referme.

## 0.53.0 — 2026-12-23

### EGM Office (extension 0.53.0)

- **Prompt d'implémentation plus strict** : l'agent de codage ne rend la main qu'à la fin d'une
  étape (critère de sortie atteint, tests réussis) ou pour une question qui le bloque, plus au
  milieu d'une étape pour dire où il en est. Avant de coder, il rattache chaque objectif,
  parcours et fichier du document à une étape du plan, et demande où placer ceux qui n'en ont pas.
  Il demande aussi si vous avez des choses à ajouter, comme la langue du code et des commentaires.
- **Relecture du plan corrigé** : quand la conception a été corrigée après le dernier passage des
  goldfish, « Et ensuite ? » propose de faire relire le plan avant de l'implémenter : une revue
  du plan d'implémentation seul, qui vérifie aussi que rien n'est resté hors des étapes. Après
  cette seconde relecture, elle reste possible mais n'est plus mise en avant.
- **« Et ensuite ? » en deux clics**, comme les questions de l'éléphant : un clic sélectionne un
  bouton (en bleu), un clic sur le bouton sélectionné le valide. L'étape conseillée est
  sélectionnée au départ ; les liens « Lire » et « Voir le prompt » s'ouvrent toujours en un clic.
- **Revue déjà résolue** : après une revue dont les constats ont été résolus en route, « Et
  ensuite ? » ne propose plus de les résoudre une seconde fois, mais passe à la suite. Le statut
  d'un rapport écrit en français, en espagnol ou en allemand est reconnu.

## 0.52.0 — 2026-12-22

### EGM Office (extension 0.52.0)

- **Trois bureaux intégrés** : EGM Office ne garde que le **bureau classique** et deux
  nouveaux bureaux, **moderne** (un open space clair) et **tamisé** (sombre et doux, pour
  reposer les yeux).
- **Les autres pièces passent dans le pack de thèmes** : forêt, vaisseau spatial, Moyen Âge
  fantasy, fond marin, navire pirate, chantier, montagne et Far West rejoignent le
  [pack de thèmes](https://github.com/bastlam/egm-office-theme_pack), une extension à part. **Plus de thèmes…**, au bas de
  **Changer le thème du bureau**, le télécharge depuis sa dernière release, vérifie son VSIX
  avec `SHA256SUMS` et l'installe. Un réglage qui nomme encore une de ces pièces prend celle
  du pack s'il est installé ; sinon le bureau tire une pièce au hasard et propose, une fois,
  d'installer le pack.
- **Mise à jour du pack** : quand le pack est installé, **Changer le thème du bureau** vérifie
  sa dernière release et propose de le mettre à jour quand une version plus récente existe.
- **« Aucun thème » en tête de liste**, séparé des pièces ; « Aléatoire » reste présélectionné.
- **Page de l'extension** : dans la vue Extensions de VS Code, EGM Office se présente maintenant
  en quelques lignes, en anglais puis en français, au lieu de « No README available ».

## 0.51.0 — 2026-12-22

### EGM Office (extension 0.51.0)

- **Willy réfléchit** : sous la question qu'on vient de poser à Willy, une ligne « Réfléchit »
  avec des points animés et le temps écoulé reste affichée jusqu'à sa réponse, une erreur ou
  « Arrêter ».
- **Pas d'effort avec le modèle auto de Copilot** : Copilot CLI refuse tout effort de réflexion
  avec ce modèle (« Reasoning effort is not supported when using the "auto" model »), et
  l'action échouait dès son démarrage. L'effort n'est plus demandé pour un modèle Copilot
  `auto`, éléphant comme goldfish, ni transmis, même par la reprise d'une action plus ancienne.

### Maintenance

- CI : tests en Python 3.10 (version minimale) et 3.14 (celle qu'installe `install.ps1` faute
  de Python) au lieu de 3.13 ; tests du moteur EGM Office une fois par système au lieu de
  dans chaque job Python.

## 0.50.2 — 2026-12-22

### EGM Office (extension 0.50.2)

- **Options de l'éléphant en deux clics** : un clic sur une option la sélectionne (en bleu,
  avec une infobulle), un clic sur l'option sélectionnée l'envoie, pour qu'aucune réponse ne
  parte par mégarde. Au départ, l'option par défaut est sélectionnée. Avant, cela dépendait du
  focus : un clic envoyait parfois l'option, parfois la sélectionnait seulement. Un clic compte
  même si le panneau bouge entre l'appui et le relâchement ; au clavier, Entrée ou Espace sur
  l'option sélectionnée l'envoie.
- **Zone de réponse détachée des options** : un espace sépare maintenant la zone de texte
  des boutons d'option, qu'elle ne semble plus prolonger.

## 0.50.1 — 2026-12-22

### EGM Office (extension 0.50.1)

- **Contexte des questions de l'éléphant** : une question à options n'affichait que la question
  du bloc `egm-gate`, sans l'explication que l'éléphant écrit juste avant (« Le brouillon exclut
  … ; Comment résoudre cette contradiction ? »). Cette explication s'affiche maintenant au-dessus
  de la question, mise en gras.

## 0.50.0 — 2026-12-22

### EGM Office (extension 0.50.0)

- **Journal en grand** : une icône à côté de « Exporter » affiche le journal sur tout le panneau,
  où il continue de suivre l'action. La même icône ou Échap le remet à sa place ; il y revient
  de lui-même quand une question, une commande à autoriser ou le texte d'une nouvelle action
  attend.
- **Commandes longues dans le journal** : « L'éléphant demande à lancer » et « Commande lancée
  sans demander » ne montraient que la première ligne d'une commande sur plusieurs lignes (un
  script, une chaîne `@' … '@`), et étalaient une longue commande sur une ligne sur tout le
  journal. Au-delà d'une ligne ou de 100 caractères, l'entrée montre le début de la commande,
  se termine par « … » et se déplie sur la commande entière.
- **Hauteur de la réponse, question agrandie** : la barre entre la question et la réponse pouvait
  rester bloquée, et un simple clic juste après un double-clic réduisait aussitôt la zone de
  texte. Un clic sans mouvement ne change plus la hauteur, et la place disponible est mesurée
  une fois, au début du glissement, au lieu d'être recalculée à chaque mouvement.
- **Mission de goldfish illisible** : quand l'éléphant écrit un fichier de mission que EGM Office
  ne peut pas lire (JSON incomplet, sans tâche), le journal disait « échec (essai 0) » sans
  explication, sous le nom du fichier (`04-design_critic`). Il nomme maintenant le goldfish, dit
  que sa mission est illisible et que l'éléphant peut la corriger, avec la raison exacte dans le
  détail. L'éléphant reçoit aussi cette raison.

## 0.49.0 — 2026-12-22

### EGM Office (extension 0.49.0)

- **Goldfish Copilot sous Windows** : ils ne démarraient plus (« Could not start GitHub Copilot
  CLI at …\copilot.cmd: UnsupportedWindowsCommandValue ») quand VS Code mettait son propre
  lanceur `copilot` (`bin\copilot-shim`) dans le PATH : il passe par `copilot.cmd` et refuse une
  consigne sur plusieurs lignes. EGM Office prend maintenant le binaire natif de l'installation
  npm de Copilot CLI, et ne garde ce lanceur qu'en dernier recours.

## 0.48.0 — 2026-12-22

### EGM Office (extension 0.48.0)

- **Choix du modèle Claude** : les noms complets déjà vus derrière un alias (`claude-opus-5-5`,
  « Version vue derrière opus ») sont proposés dans la liste, pour fixer une version sans la
  taper ; la saisie libre (« Autre… ») donne le format attendu, `claude-<famille>-<version>`.

## 0.47.0 — 2026-12-22

### EGM Office (extension 0.47.0)

- **Modèle réellement utilisé** : derrière un alias (`opus`, `sonnet`…) ou `auto`, la version
  que le moteur choisit (Claude Code, Copilot CLI ou Codex CLI) s'affiche dès qu'il la nomme,
  au journal et dans l'en-tête (`opus → claude-opus-5-5`), pour l'éléphant et pour les
  goldfish. Le choix suivant du modèle rappelle la version vue au dernier lancement.
- **En-tête** : le nom du skill monte sur la ligne du titre (« Résolution (egm-resolve) ») ; la
  ligne de détails garde le projet, le moteur, les modèles et la langue.
- **Limite du compte** (Claude Code) : affichée en bas seulement pendant l'exécution d'une
  action. Une fois l'action finie, ou à la reprise tant que Claude Code ne l'a pas redonnée,
  elle disparaît : elle n'est plus d'actualité. Les tokens et le coût restent.

## 0.46.0 — 2026-12-21

### EGM Office (extension 0.46.0)

- **Nouvelle action** : pendant la saisie de son texte, la frise du parcours EGM et l'état de
  l'action précédente sont mis de côté eux aussi, comme ses documents et son journal.
- **Démo de la revue** : le document revu (une conception fictive) apparaît en tête des fichiers
  de l'éléphant, lisible, comme dans une vraie revue.
- **Chemins de dossiers** : clic droit dans une saisie (sujet d'une action, réponse à l'éléphant,
  question à Willy) › « Joindre des dossiers… », à côté de « Joindre des fichiers… » ; depuis
  l'explorateur, « Ajouter le chemin à EGM Office » marche aussi sur les dossiers.

## 0.45.0 — 2026-12-18

### EGM Office (extension 0.45.0)

- **Question agrandie** : les documents de l'éléphant restent consultables sous son icône (lire
  le document ici, ou « fichier » pour l'ouvrir dans l'éditeur), alors que leur bloc est replié.
- **Sans thème** : la question de l'éléphant et la saisie du brainstorm s'agrandissent aussi
  (icône en haut à droite du cadre) : le cadre prend toute la hauteur à droite de l'icône, les
  blocs Éléphant, Goldfish et Journal se replient en dessous.
- **Nouvelle action** : pendant la saisie de son texte (l'idée d'un brainstorm…), les documents,
  les Goldfish et le journal de l'action précédente sont mis de côté ; « Annuler » les fait
  revenir, le démarrage de la nouvelle action les remplace.

## 0.44.0 — 2026-12-18

### EGM Office (extension 0.44.0)

- **Un autre thème d'un clic** : un dé discret en haut à gauche de la scène tire une autre pièce
  que celle affichée (thèmes des extensions compris), pour ce panneau seulement ; le réglage
  `egmOffice.theme` ne change pas.
- **Saisie du brainstorm** : tant que le cadre est ouvert, l'éléphant de la scène se réveille avec
  une ampoule au-dessus de la tête ; agrandi, l'icône le montre de même (« L'éléphant attend
  votre idée »), en bleu comme le cadre du brainstorm, au lieu de l'éléphant endormi.
- **Aide de Willy** : dans la question agrandie (et sans thème), Willy prend l'icône quand son
  aide est dépliée ; redéplier la question rend l'icône à l'éléphant.

## 0.43.0 — 2026-12-18

### EGM Office (extension 0.43.0)

- **Thèmes d'entreprise** : une autre extension VS Code peut apporter ses propres pièces (aux
  couleurs d'une entreprise, par exemple) sans rien changer à EGM Office. Ses thèmes s'ajoutent
  à la commande « Changer le thème du bureau », sous « Thèmes des extensions », et « Aléatoire »
  peut les tirer ; rien n'est jamais imposé à l'installation. Nouveau réglage
  `egmOffice.extensionTheme` et valeur « Thème d'une extension » de `egmOffice.theme`. Plusieurs
  extensions peuvent cohabiter ; si celle du thème choisi disparaît, le bureau tire une pièce au
  hasard. Guide pour en créer une : `office/media/themes/COMPANY-THEMES.md`.

## 0.42.0 — 2026-12-17

### EGM Office (extension 0.42.0)

- **Thème Far West** (`farwest`) : la grand-rue poussiéreuse d'une ville de l'Ouest, avec des
  mesas rouges et des saguaros derrière la palissade, des ornières jusqu'aux portes battantes du
  saloon, des tables en planches où une lampe à pétrole s'allume pendant le travail, des bottes de
  foin pour chaises, une peau de vache devant le bureau de l'éléphant et un abreuvoir à chevaux
  pour les goldfish. L'éléphant est le shérif, les goldfish des cow-boys et Willy un petit âne ;
  les rapports sont des avis de recherche.
- **Frise du parcours** : une étape n'ouvre son document au clic que s'il existe dans le projet
  (dans la démo de revue, « Rédaction » ouvrait un document qui n'existe pas).

## 0.41.2 — 2026-12-17

### EGM Office (extension 0.41.2)

- **Prompt d'implémentation** : après un resolve, la carte « Et ensuite ? » propose de copier un
  prompt pour l'agent de codage qui implémentera la conception : vérifier l'environnement avant
  de coder (outils, SDK, bibliothèques), ne s'écarter du document qu'avec votre accord, avancer
  dans l'ordre du plan et finir par un tableau de conformité, avant le rapport d'écarts.
  « Voir le prompt » l'affiche dans la carte avant de le copier.

## 0.41.1 — 2026-12-17

### EGM Office (extension 0.41.1)

- **Compteurs de constats dans les rapports seulement** : un document de conception ou un brief
  ouvert depuis la frise, « Et ensuite ? » ou une action précédente n'affiche plus de compteurs
  « majeurs / mineurs » trouvés dans son texte (« version majeure »). Les rapports de l'éléphant
  (`…_report.md`) les affichent désormais, comme ceux des goldfish.

## 0.41.0 — 2026-12-17

### EGM Office (extension 0.41.0)

- **Question agrandie** : avec l'icône d'agrandissement, une longue question de l'éléphant écrasait
  la zone de réponse et faisait défiler tout le cadre en plus de la question (deux barres de
  défilement, bouton « Répondre » coupé). La zone de réponse garde maintenant sa taille et seule la
  question défile.
- **Question agrandie sur toute la partie haute** : l'icône d'agrandissement masque aussi le bureau,
  remplacé par la petite icône d'état du mode sans thème (éléphant qui attend, Willy pendant l'aide…) ;
  la question prend toute la largeur au-dessus des blocs repliés.
- **Où en est le processus EGM** : une frise dans la barre du haut montre le parcours habituel
  d'EGM (Brainstorm, Rédaction, Revue, Résolution) pour l'action affichée. Les étapes faites dans
  une action EGM Office précédente sont cochées, avec leur document à un clic (le brief de la
  rédaction, la rédaction du document relu, la revue du rapport résolu) ; celles faites ailleurs
  sont en pointillés. Pendant une revue, des points et le nom de l'étape (« Revue 7/9 », « Revue
  critique ») remplacent l'ancienne pastille d'étape ; une fois l'action terminée, elle nomme
  l'étape suivante, que la carte « Et ensuite ? » prépare. EGM Lite, bootstrap et rapport d'écarts n'ont pas de frise.
- **Saisie du brainstorm agrandie** : le cadre où l'on écrit l'idée d'un brainstorm (ou le
  texte d'une autre action) a la même icône d'agrandissement que les questions de l'éléphant :
  le bureau est masqué, les blocs repliés, et le texte prend toute la partie haute du panneau.
- **Hauteur de la réponse réglable** : dans la question agrandie, une barre entre la question et la
  réponse se fait glisser (ou se règle avec les flèches haut et bas) pour agrandir la zone de réponse
  quand l'éléphant attend un long texte ; double-clic pour revenir à la hauteur automatique. La
  hauteur choisie est gardée pour les questions suivantes.

## 0.40.0 — 2026-12-17

### EGM Office (extension 0.40.0)

- **Option et texte dans les questions de l'éléphant** : une fois du texte saisi sous une question
  à options, chaque option affiche « + votre texte » et une ligne rappelle qu'un clic sur une option
  l'envoie avec ce texte. « Répondre », qui n'envoyait que le texte et faisait souvent oublier
  l'option, devient « Envoyer mon texte seul », en bouton secondaire, et Ctrl+Entrée fait clignoter
  les options au lieu d'envoyer le texte seul. Rien ne change pour un simple clic sur une option ni
  pour les questions sans options.

## 0.39.0 — 2026-12-16

### EGM Office (extension 0.39.0)

- **Installation d'EGM sans connexion internet** : le VSIX de la release embarque l'installateur et EGM
  à la révision épinglée (seulement les fichiers que l'installation copie ; le VSIX passe d'environ 0,3 à
  0,65 Mo). Quand EGM Office propose d'installer ou de mettre à jour EGM dans un projet, le terminal
  lance cet installateur avec le Python 3.10+ de la machine : rien n'est téléchargé, et la version d'EGM
  installée est celle de l'extension. Sans Python compatible, le script de la dernière release est lancé
  comme avant (internet requis).
- **Chemins de fichiers dans la saisie** : clic droit sur un ou plusieurs fichiers dans l'explorateur de
  VS Code (ou sur un onglet) › « Ajouter le chemin à EGM Office » ajoute leur chemin absolu à l'endroit
  du curseur, dans le sujet d'une action ou la réponse à l'éléphant.
- **Joindre des fichiers…** : clic droit dans la saisie ouvre le sélecteur de fichiers et ajoute le chemin
  des fichiers choisis à l'endroit du curseur, où qu'ils soient sur le disque.
- **Annuler la reprise** : après « Reprendre » › « La compléter » sur une action terminée, « Annuler la reprise »
  ramène l'action terminée telle qu'elle était (journal, état, tours, rapports des goldfish). Proposée dans
  la liste « Reprendre » et sur la notification de fin de la reprise, arrêt compris ; l'éléphant est arrêté
  s'il travaille encore. Les documents qu'il a modifiés entre-temps restent tels quels, et sa session garde
  le souvenir de la reprise. Le dossier de l'action est copié dans `.before-resume/` avant « La compléter » ;
  cette copie est supprimée quand la reprise se termine d'elle-même (une fois sa notification de fin fermée
  sans annuler), quand la reprise est annulée, ou remplacée au « La compléter » suivant.

## 0.38.0 — 2026-12-15

### EGM Office (extension 0.38.0)

- **Icônes des actions** : les listes « Lancer une action » et « Reprendre » montrent l'icône de chaque skill EGM
  (fournie par EGM dans `skills/<skill>/assets/icon.svg`, embarquée dans l'extension). Les démos
  gardent leur triangle. La même icône précède le titre de l'action en haut à gauche du bureau.

## 0.37.0 — 2026-12-15

### EGM Office (extension 0.37.0)

- **Aide, « Réglages et fichiers »** : un réglage par ligne, dans un ordre logique (langues,
  moteur et chemins, goldfish, apparence, mises à jour, notifications), au lieu de plusieurs
  réglages sur une même ligne ; `egmOffice.copilotPath`, `claudePath` et `codexPath` y sont
  décrits.
- **Lancement et reprise en même temps** : « Reprendre », cliqué pendant que le bureau demandait
  le texte d'une action en cours de lancement (l'idée d'un brainstorm…), reprenait l'action tout
  en laissant cette demande ouverte : deux cadres attendaient à la fois. La reprise ferme
  maintenant la demande, ce qui abandonne ce lancement, et ni le lancement ni la reprise ne
  démarrent si une autre action a commencé pendant leurs questions.
- **Effort de réflexion au lancement** : après le modèle de l'éléphant, puis celui des goldfish,
  le lancement propose leur effort : `auto` (la valeur par défaut de l'outil, comme avant), low,
  medium, high, xhigh ou max (Codex : minimal à xhigh), et pour les goldfish « Comme
  l'éléphant ». Le dernier choix est présélectionné. Il devient `--effort` pour Claude Code,
  `--reasoning-effort` pour Copilot CLI et `model_reasoning_effort` pour Codex. La reprise d'une
  action repropose ses efforts (les siens présélectionnés), par exemple pour remplacer un niveau
  qu'un modèle a refusé ; ses modèles, eux, ne changent pas.
- **Plus d'outils pour le chat Copilot** : EGM Office se pilote depuis son bureau et la palette
  de commandes, qui font tout ce que le chat relayait, et mieux (questions de l'éléphant, aide de
  Willy, commentaires, reprise). Sont retirés : les outils `egmOffice_start`, `_resume`,
  `_answer`, `_status`, `_stop` et le skill `/egm-office`, l'outil `#egmGoldfish` (goldfish de
  l'agent `egm` du chat lancés dans le bureau) et le réglage `egmOffice.goldfishModel`. Les
  commandes de la palette ne changent pas.

### Installateur

- Avec `--with-office`, l'agent `egm` du chat et son guide sont les mêmes que sans : il lance
  ses goldfish par ses sous-agents natifs. La prochaine mise à jour retire le skill
  `egm-office` installé auparavant. Sans EGM Office, rien ne change.

## 0.36.0 — 2026-12-15

### EGM Office (extension 0.36.0)

- **Délai des goldfish réglable** : un goldfish était arrêté après 25 minutes (« délai
  dépassé »), trop court pour un modèle local lent. Le réglage `egmOffice.goldfishTimeoutMinutes`
  (25 par défaut, de 5 à 240) fixe ce délai.
- **Journal remonté ramené en bas** : chaque nouvelle ligne du journal (une commande lancée, un
  tour, un livrable…) le faisait défiler jusqu'en bas, même remonté pour relire plus haut ; avec
  une commande toutes les quelques secondes, le début devenait impossible à lire. Le journal ne
  suit plus les nouvelles lignes que s'il était déjà en bas, et seul le journal défile, plus le
  panneau autour.
- **Fin du journal et des goldfish hors de vue** : quand l'onglet EGM Office passait derrière un
  autre ou que la session Windows se verrouillait pendant une action, le journal et la colonne
  Goldfish pouvaient recalculer leur hauteur sans rien mesurer et la garder une fois réaffichés,
  plus haute que le panneau : leur fin et le bas de leur barre de défilement restaient cachés
  jusqu'à fermer et rouvrir l'onglet. Le panneau ne mesure plus rien pendant qu'il est caché
  (journal, colonne Goldfish, question de l'éléphant agrandie), et mesure de nouveau dès qu'il
  réapparaît.

## 0.35.0 — 2026-12-15

### EGM Office (extension 0.35.0)

- **Document cible en tête de l'encart Éléphant** : le document relu par une revue (ou une
  boucle de revue, un rapport d'écarts), ou corrigé par une résolution, s'affiche en tête des
  fichiers de l'éléphant, marqué « cible » et en lecture seule. Plus besoin de le chercher dans
  « Documents précédents » quand l'éléphant demande de le modifier : « fichier » l'ouvre dans
  l'éditeur.
- **« Et ensuite ? » dans la démo** : à la fin d'une démo, le bouton d'action de la carte
  préparait une vraie action dans le projet. Il ne lance plus rien (son infobulle le dit) ;
  « Lire » ouvre toujours le livrable de la démo.

## 0.34.1 — 2026-12-15

### EGM Office (extension 0.34.1)

- **Journal qui coupait un bloc déplié** : pendant un tour, chaque ligne ajoutée à un « voir ce
  qu'il fait » déplié le faisait grandir sans que le journal suive. Le bas du bloc sortait de
  l'écran jusqu'à la ligne suivante du journal. Un journal déjà en bas y reste maintenant ; s'il
  a été remonté pour lire plus haut, il ne bouge pas. Même chose pour le « voir » d'un goldfish,
  dans la colonne des fichiers et des goldfish quand elle défile.

### Documentation

- **Modèle local avec Codex CLI** : le guide explique comment faire tourner EGM Office sur un
  modèle local servi par une API compatible OpenAI (essayé avec Strata et
  `qwen4-35b-a3b-compact`) : la fiche du modèle à générer pour que Codex lui donne son outil
  d'écriture de fichiers, la configuration de Codex et la clé du serveur.

## 0.34.0 — 2026-12-15

### EGM Office (extension 0.34.0)

- **« Et ensuite ? » après EGM Lite** : la carte proposait de lire les alternatives d'EGM Lite,
  sans suite. Quand la checklist a encore des tâches à faire, elle propose maintenant de la
  lire puis de l'implémenter : une nouvelle action EGM Lite avec « exec » déjà écrit. Sinon,
  elle propose de lire le document modifié, jamais les fichiers de travail d'EGM Lite.
- **Sortir des relectures d'EGM Lite** : EGM Lite ne valide une checklist ou un diff que sur
  une relecture sans aucun constat, ce qui arrive rarement. À partir de la 2e relecture, s'il
  ne reste aucun bloquant, l'éléphant propose aussi, jamais par défaut, de corriger seulement
  les P0/P1 et de contester les P2/P3 en l'état (raisons notées dans la checklist), puis de
  continuer comme après une validation. Les skills EGM ne changent pas.

## 0.33.0 — 2026-12-15

### EGM Office (extension 0.33.0)

- **Les goldfish montrent ce qu'ils font** : comme l'éléphant, chaque goldfish au travail a une
  bulle selon son activité en direct (loupe pour une lecture ou une recherche, globe pour le web,
  points quand il réfléchit) ; le survoler affiche le fichier ou l'adresse en cours. Aussi dans
  la démo.
- **Journal qui ne se redessinait pas (suite)** : déplier « Voir ce qu'il fait » pouvait laisser
  le bloc vide, la barre de défilement bougeant sur du vide, jusqu'à la fermeture du panneau. Le
  bloc défile vers ses dernières lignes une fois mis en page et se redessine avec le journal ;
  le journal se redessine aussi quand des lignes s'ajoutent, quand on le fait défiler et quand
  le panneau revient au premier plan. Même chose pour « voir » dans la liste des goldfish.

## 0.32.0 — 2026-12-15

### EGM Office (extension 0.32.0)

- **Comment commencer** : dans un projet sans action, le bureau explique le parcours habituel
  d'EGM (brainstorm, rédaction, revue, résolution, approbation par une personne, rapport de
  dérive) et propose de commencer par un brainstorm, de faire relire un document existant ou de
  voir la démo.

## 0.31.0 — 2026-12-15

### EGM Office (extension 0.31.0)

- **Et ensuite ?** : à la fin d'une action, une carte propose quoi faire après, d'après le
  tableau « What to Run Next » d'EGM : lire ce que l'action a écrit, puis l'étape habituelle
  (rédiger après un brainstorm, faire relire après une rédaction, résoudre après une revue ;
  après un resolve, faire approuver la conception par une personne avant d'implémenter). Un
  bouton prépare l'action suivante avec ses documents déjà choisis ; rien ne démarre sans
  vous. Aussi dans la démo.

## 0.30.1 — 2026-12-14

Suite de l'audit technique : fiabilité des écritures et de l'arrêt, provenance des releases.

### EGM Office (extension 0.30.1)

- **Arrêt complet** : arrêter une action (ou un délai dépassé) arrête aussi ce que le moteur a
  lancé, serveur MCP et commandes de l'éléphant compris, au lieu du seul CLI : plus de processus
  qui survit à l'action ni de fin de tour bloquée par l'un d'eux. Arrêt puis reprise testés pour
  chaque moteur.
- **Apprise** : le guide et la description du réglage disent ce qui part vers le serveur (la
  question de l'éléphant ou la commande à approuver, et la fin de l'action).
- **Fiabilité** : `run.json` et les réponses aux commandes sont écrits par fichier temporaire
  puis renommage ; un arrêt brutal ne fait plus disparaître une action de « Reprendre ». La
  mise à jour télécharge le VSIX dans un dossier temporaire à elle, et plus sous un nom fixe.
- Le VSIX ne contient plus les faux moteurs des tests (`fake-codex-server.mjs` y était).
- **Essai des vrais moteurs** (développement) : `node office/dev/smoke.ts --engine all --commands --yes`
  vérifie en quelques tours que chaque CLI installé marche encore avec EGM Office (réponse,
  reprise de session, goldfish en lecture seule, commande demandée puis refusée).

### Installateur

- **Provenance des releases** : chaque fichier de la release porte une attestation de
  provenance (Sigstore, gardée par GitHub), à vérifier avec
  `gh attestation verify <fichier> --repo bastlam/egm-vscode-copilot`.
- Les réglages VS Code (`settings.json`) et le `.gitignore` du projet sont écrits par fichier
  temporaire puis renommage ; un `settings.json` lié (dotfiles) reste un lien.
- Une installation interrompue (Ctrl+C compris) remet tous les fichiers dans leur état d'avant.

## 0.30.0 — 2026-12-11

### EGM Office (extension 0.30.0)

- **Version dans le pied de page** : en bas à droite du bureau, la version d'EGM Office et, quand
  une vérification en a trouvé une plus récente, un lien « Mettre à jour en … » qui
  l'installe (vérifiée avec `SHA256SUMS`) puis propose de recharger la fenêtre. Le lien est
  désactivé pendant une action.
  En plus de la notification quotidienne, une vérification discrète a lieu à chaque démarrage
  (si `egmOffice.checkUpdates` est activé), pour que le lien apparaisse dès qu'une version sort.

## 0.29.2 — 2026-12-10

### Installateur

- **`install-egm.sh` sur macOS** : l'archive se télécharge avec `curl`, qui utilise les certificats
  du système. Le Python de python.org n'en a pas tant que « Install Certificates.command » n'a pas
  été lancé, et échouait avec `CERTIFICATE_VERIFY_FAILED`. Sans `curl`, Python reste utilisé et, en
  cas d'échec, le message dit quoi faire.

## 0.29.1 — 2026-12-10

### EGM Office (extension 0.29.1)

- **Nom d'auteur** : la consigne de l'éléphant ne lui dit plus qu'il ne peut pas lancer de
  commandes (c'était faux quand `egmOffice.elephantCommands` les permet) ; elle précise que le nom
  vient de `git config user.name`, puis de `GIT_AUTHOR_NAME`, lus par EGM Office.
- **Aide de Willy** : sa consigne dit exactement ce qu'il peut lancer : aucune commande (avec
  Codex, son terminal ne sert qu'à lire). Si une vérification demande une commande, il conseille de
  la demander à l'éléphant.

## 0.29.0 — 2026-12-10

### EGM Office (extension 0.29.0)

- **Thèmes** : un fichier par thème dans `office/media/themes/`, avec leurs aides communes et un
  guide pour écrire un nouveau thème (`README.md`, destiné aussi à un agent). Rien ne change à
  l'écran.
- **Thème Chantier** (`construction`) : une ossature de béton sous échafaudage, une grue à tour
  et la baraque de chantier derrière la palissade, de la terre battue et un caillebotis jusqu'au
  portail, des caisses de chantier pour bureaux (un ordinateur durci s'allume pendant le travail),
  des tourets de câble pour chaises, une bâche bleue devant l'éléphant et une cuve d'eau en cage
  pour les goldfish. L'éléphant est chef de chantier (casque blanc, gilet), les goldfish portent
  un casque jaune et un gilet de leur couleur, Willy un cône de signalisation ; le rapport est un
  plan roulé.
- **Thème Montagne** (`mountain`) : la terrasse d'un chalet de station de ski, avec les sommets
  enneigés, un télésiège et des sapins derrière la barrière, de la neige fraîche et une piste damée
  jusqu'à une arche en rondins, de grosses tables en bois (un écran de bulletin neige s'allume
  pendant le travail), des chaises à plaid, des lanternes, un tapis nordique devant l'éléphant et
  un bain nordique fumant pour les goldfish. L'éléphant porte bonnet à pompon, écharpe, anorak et
  moufles, les goldfish un bonnet, des lunettes de ski et une écharpe, Willy devient un ourson
  à écharpe rouge ; le rapport est un forfait de ski.
- **Moyen Âge** : des vitraux plus discrets (verre clair, quelques teintes éteintes).
- **Thème Fête foraine retiré** : un réglage `egmOffice.theme` resté à `fair` affiche le bureau
  classique.

## 0.28.0 — 2026-12-10

### EGM Office (extension 0.28.0)

- **Peu de place** : quand le bureau a peu de hauteur (panneau du bas de VS Code ouvert), un
  bandeau propose de masquer ce panneau (comme `Ctrl+J`), ou de ne plus le proposer
  (réglage `egmOffice.panelHint`, à réactiver si l'on change d'avis).
- **Aide** : elle présente les réglages des notifications et du bandeau, et la commande
  **Tester les notifications**.

## 0.27.0 — 2026-12-10

### EGM Office (extension 0.27.0)

- **Notifications** : une question de l'éléphant, une commande à autoriser ou la fin d'une
  action peuvent être notifiées hors de VS Code. Notification du système avec l'icône de
  l'extension (toast Windows, centre de notifications macOS, `notify-send` sous Linux ;
  activée par défaut), et envoi par un serveur [Apprise API](https://github.com/caronc/apprise-api)
  (désactivé par défaut : serveur, clé de configuration ou URL des canaux). Rien tant que
  VS Code est au premier plan (réglable). Commande **Tester les notifications**, et un lien de test par canal dans les réglages ; la démo
  notifie aussi ses questions et sa fin.

## 0.26.0 — 2026-12-10

### EGM Office (extension 0.26.0)

- **L'éléphant au travail** : pendant son tour, l'éléphant montre ce qu'il fait d'après son
  activité en direct : loupe et feuille tenue quand il lit ou cherche, crayon et pile de
  feuilles qui grandit quand il écrit, petit écran pour une commande, globe pour le web,
  points quand il réfléchit. Chaque posture dure au moins 3,5 secondes. Le survoler affiche le
  fichier ou la commande en cours. Identique dans tous les thèmes.
- **Démo** : les tours de l'éléphant y montrent ces postures. Chaque réponse à ses deux
  questions déclenche une tâche différente (lire, écrire, commande, web, réfléchir) : rejouer
  la démo avec d'autres réponses les montre toutes, sans l'allonger.
- **Le café de Willy** : à un moment au hasard pendant que l'éléphant travaille (entre 30
  secondes et 2 minutes), Willy lui apporte un café, qui fume sur son bureau. L'éléphant le
  boit un peu plus tard, à un moment au hasard ; la tasse disparaît et Willy en rapportera un
  autre. Plus rapide dans la démo.
- **Correction** : le journal exporté d'un brainstorm nomme les goldfish par leur angle de
  brainstorm (« Observabilité », « Migration et compatibilité »…), comme le panneau, et non
  plus par le nom de leur persona.

## 0.25.0 — 2026-12-09

### EGM Office (extension 0.25.0)

- **Resolve avec l'éléphant qui a écrit le document** : après le choix du rapport et du
  document, Resolve propose de continuer avec l'éléphant de l'action qui a écrit ce document
  (la rédaction en premier, puis une relecture qui l'a modifié). C'est une nouvelle action,
  avec son journal, mais sur la session de cet éléphant, qui se souvient de ses choix.
  « Nouvel éléphant » reste possible. Même moteur requis.
- **Rapports mieux reconnus** dans Resolve : les noms contenant `review`, `relecture`,
  `revue`, `goldfish`, `findings` ou `constats` sont proposés comme rapports (par exemple
  `goldfish_review_cap.md`), en plus de `report` et `rapport`.

## 0.24.1 — 2026-12-09

### EGM Office (extension 0.24.1)

- **Correction** : avec beaucoup de fichiers (documents, documents précédents, goldfish),
  la colonne de gauche dépassait le bas du panneau et faisait défiler toute la fenêtre,
  barre des jetons comprise. Elle s'arrête maintenant en bas du panneau, avec son propre
  défilement, comme le journal.
- **Documents en couleur** : dans le lecteur du bureau, les titres, sous-titres, le code, les
  citations et l'en-tête des tableaux sont colorés, avec les couleurs du thème VS Code
  (claires en thème sombre, foncées en thème clair, aucune en contraste élevé).

## 0.24.0 — 2026-12-09

### EGM Office (extension 0.24.0)

- **Documents précédents** : sous les documents de l'action, la carte « Éléphant » liste ce
  qu'ont écrit les 10 dernières actions du projet (brief d'un brainstorm, conception d'une
  rédaction…) et les documents de conception de `docs/designs/`, avec l'action et la date.
  Le bloc est déplié au lancement d'une action, pour relire ce qui précède. Ces documents
  s'ouvrent dans le bureau, en lecture seule, ou dans l'éditeur. Un fichier n'y figure
  qu'une fois, et pas s'il a été supprimé ni s'il est déjà dans les documents de l'action.

## 0.23.0 — 2026-12-09

### EGM Office (extension 0.23.0)

- **Sommaire des documents** : l'aperçu d'un document (livrable, rapport, document de départ)
  liste ses titres (`#`) et sous-titres (`##`). Un clic amène le titre juste sous la barre du
  document, et le titre en cours de lecture est mis en évidence. Sur un panneau large, le
  sommaire reste ouvert à droite et suit la lecture ; sur un panneau étroit, il se replie dans
  le bouton « Sommaire ». Il n'apparaît qu'à partir de deux titres.
- **Journal qui ne se redessinait pas** : après avoir déplié un tour ou « voir ce qu'il fait »,
  la barre de défilement du journal bougeait mais le texte restait figé jusqu'à un
  redimensionnement de la fenêtre. Le journal se redessine maintenant à chaque dépliage.

## 0.22.0 — 2026-12-09

### EGM Office (extension 0.22.0)

- **Commandes de l'éléphant avec Codex CLI (expérimental)** : comme avec Claude Code et
  Copilot CLI, l'éléphant Codex peut maintenant lancer des commandes (tests, script qui lit
  un .xlsx…), chacune attendant votre accord dans le cadre « L'éléphant veut lancer une
  commande » (« Autoriser », « Refuser » avec un mot, « Toujours autoriser pour cette
  action »). `codex exec` ne pouvant rien demander, son éléphant passe pour cela par
  `codex app-server` (expérimental chez Codex, version 0.175 ou plus) ; le fil reste le même,
  « Reprendre » compris, y compris pour une action commencée avec `codex exec`. Les commandes
  que Codex reconnaît comme de simples lectures de fichiers du projet ou du paquet EGM passent
  sans accord (sous Windows, où Codex n'en reconnaît aucune, un `type`, `Get-Content`, `dir`, `ls`, `findstr` ou
  `rg` seul sur ces fichiers) ; le bac à sable `workspace-write` reste (rien d'écrit hors du
  projet, pas de réseau). Un refus est transmis à l'éléphant avec votre raison : selon ce que
  Codex propose, il continue son tour, ou EGM Office le relance (un appel de plus). Sans
  app-server utilisable, ou avec `egmOffice.elephantCommands = never`, l'éléphant reste en
  `codex exec` avec un terminal qui ne sert qu'à lire. Les goldfish restent en `codex exec`,
  en lecture seule.
- **Choix de l'éléphant mal refermé** : un bloc ` ```egm-gate ` dont le ``` final suit
  directement le JSON (vu avec `gpt-oss-20b`) s'affiche maintenant comme un choix à options,
  et plus comme une question brute.
- **Réglage des commandes changé entre deux reprises** : si l'éléphant d'une action reprise
  n'a plus (ou a désormais) un terminal à commandes approuvées, EGM Office le lui dit au début
  de la reprise.
- **Codex sous Windows** : Codex CLI 0.175 lance ses commandes avec le PowerShell 7 du
  Microsoft Store (`WindowsApps\pwsh.exe`) même quand il n'est plus dans le `PATH`, et ce
  PowerShell ne démarre pas dans son bac à sable (« CreateProcessAsUserW failed: 5 »). Quand
  cet alias existe, la consigne de l'éléphant et des goldfish Codex leur fait passer leurs
  commandes par `cmd.exe`.
- **L'activité des agents dans l'export du journal** : si VS Code a encore en mémoire ce que
  l'éléphant et les goldfish ont fait (« voir ce qu'il fait » : réflexions, outils, résultats),
  « Exporter » l'ajoute à la fin du fichier, par tour de l'éléphant et par goldfish. Elle n'est
  jamais enregistrée sur disque : un export fait après un redémarrage de VS Code ne l'a pas.

## 0.21.0 — 2026-12-09

### EGM Office (extension 0.21.0)

- **Commandes de l'éléphant avec Copilot CLI** : comme avec Claude Code, l'éléphant Copilot
  peut maintenant lancer des commandes, chacune attendant votre accord dans le cadre
  « L'éléphant veut lancer une commande » (« Autoriser », « Refuser » avec un mot, « Toujours
  autoriser pour cette action »). Copilot CLI ne pouvant rien demander en mode `-p`, son
  éléphant passe pour cela par `copilot --acp` (Agent Client Protocol) ; la session reste la
  même, « Reprendre » compris. Un refus y coûte une requête de plus : Copilot arrête son tour,
  et EGM Office le relance avec votre raison. Avec `egmOffice.elephantCommands = never`,
  l'éléphant reste en `copilot -p`, sans terminal. Les goldfish restent en `copilot -p`, en
  lecture seule et sans terminal.

## 0.20.0 — 2026-12-09

### EGM Office (extension 0.20.0)

- **Message complet de l'éléphant** : quand l'éléphant pose une question ouverte, le cadre
  « L'éléphant vous demande » montre maintenant tout son message (constats, listes, points à
  trancher), et plus seulement la fin. Le cadre défile, et ⛶ l'agrandit. Le journal, le chat et
  le rappel au-dessus des documents gardent la question seule, mieux extraite aussi quand une
  liste est collée à son titre. Une question en attente reprise avec « Reprendre » s'affiche
  aussi en entier.
- **Willy lit tout le message** : pour vous aider, Willy reçoit exactement le message affiché
  dans le cadre de la question, en entier même long (avant : ses 6 000 derniers caractères).
- **Commandes de l'éléphant, avec votre accord (moteur Claude Code)** : l'éléphant peut maintenant
  lancer des commandes (tests, script qui lit un .xlsx…), mais chacune s'affiche
  d'abord dans le cadre « L'éléphant veut lancer une commande », telle qu'elle s'exécutera.
  « Autoriser » la lance, « Refuser » l'en empêche, avec si vous voulez un mot sur ce qu'il
  doit faire à la place. Rien ne s'exécute sans réponse, et l'attente ne compte pas dans le
  délai du tour. Le réglage `egmOffice.elephantCommands` (`ask` par défaut, `never`) permet
  de revenir à un éléphant sans terminal. « Toujours autoriser pour cette action » lance la
  commande et toutes les suivantes de l'action sans redemander, y compris après « Reprendre » ;
  chacune reste notée dans le journal. Copilot CLI ne permet pas de faire approuver une
  commande en mode `-p` : son éléphant reste sans terminal.
- **Goldfish d'un brainstorm nommés par leur angle** : en brainstorm, EGM fait couvrir à cinq
  lentilles un autre angle que leur nom (« Détails du code » y juge l'observabilité, « Prêt à
  implémenter » la migration et la compatibilité, « Structure » la dette technique,
  « Compréhension » l'ergonomie, « Critique de conception » l'architecture et les coûts). La
  liste des goldfish les nomme maintenant ainsi, l'aide indique les deux noms, et l'éléphant ne
  les juge plus hors sujet d'après leur nom. Les revues gardent les noms habituels.

## 0.19.0 — 2026-12-09

### EGM Office (extension 0.19.0)

- **Fête de fin d'action** : une action terminée ne se conclut plus par un simple « V » de
  l'éléphant, qui lève une petite coupe dorée. Les goldfish qui y ont travaillé (sept au
  plus ; les sept d'un brainstorm si aucun n'a travaillé) viennent avec Willy devant son bureau,
  Willy au centre, et sautent de joie sous les confettis ; puis les goldfish repartent et le
  bureau s'endort. Pas de fête à la réouverture du panneau sur une action déjà finie.

## 0.18.0 — 2026-12-08

### EGM Office (extension 0.18.0)

- **Rechercher dans un document** : Ctrl+F ouvre la recherche de VS Code dans l'aperçu d'un
  fichier (livrable de l'éléphant ou rapport d'un goldfish) ; le reste du panneau est masqué
  pendant la lecture, la recherche ne trouve donc que le texte du document.
- **Onglet normal** : l'onglet EGM Office ne reste plus en aperçu (titre en italique, remplacé
  par le prochain fichier ouvert) ; s'il s'ouvre ou se déplace ainsi, il est aussitôt épinglé.
  Le bouton EGM Office de la barre d'état ne le déplace plus vers un nouveau groupe (clic alors
  que le bureau est actif, double-clic).
- **Suivi en direct** : la ligne d'un tour de l'éléphant dans le journal se déplie, et « voir »
  dans la liste des goldfish aussi, pour montrer ce que fait l'agent au fil de l'eau : sa
  réflexion quand le modèle la montre, les fichiers lus ou écrits, les recherches et commandes,
  leurs résultats et ses messages. Rien n'est enregistré : c'est gardé en mémoire tant que
  VS Code est ouvert.
- **Reprendre une action terminée** : EGM Office demande s'il faut la consulter seulement
  (journal, goldfish et documents réaffichés, bureau endormi, aucune requête) ou la compléter
  (l'éléphant reprend sa session, comme avant), y compris quand la reprise est demandée depuis
  Copilot Chat. Une action mise en pause reprend directement.

## 0.17.1 — 2026-12-08

### EGM Office (extension 0.17.1)

- **Question de l'éléphant toujours visible** : dans le lecteur, l'encart de la question en
  attente reste en haut du document quand on le fait défiler.

## 0.17.0 — 2026-12-08

### EGM Office (extension 0.17.0)

- **Question rappelée au-dessus des documents de l'éléphant** : quand l'éléphant attend une
  réponse, sa question (et ses options) est rappelée dans un encart au-dessus de ses
  documents dans le lecteur, pour les lire en sachant ce qu'il demande et y répondre par des
  commentaires. « Répondre » ferme le document et va à la question. Aussi dans la démo.
- **Willy plus pragmatique** : il aide à choisir sans répéter la question de l'éléphant (il
  l'explique d'abord, simplement, si vous lui dites ne pas la comprendre), et vous vouvoie. Il
  donne sa recommandation, ses raisons en quelques points, puis la réponse qu'il propose
  d'envoyer, à part, dans un encadré « Réponse proposée à l'éléphant », limitée à ce que
  l'éléphant demande. « Utiliser dans ma réponse » ne recopie plus que cette réponse (ou le
  passage sélectionné). Pour savoir où mène une option, il lit le skill EGM du workflow en
  cours au lieu de deviner. Ces consignes restent internes : elles n'apparaissent pas dans la
  zone de saisie. La démo suit le même format.

## 0.16.0 — 2026-12-08

### EGM Office (extension 0.16.0)

- **Export du journal** : « Exporter », en haut à droite du journal, ou la commande « EGM
  Office : Exporter le journal de l'action affichée », enregistre le journal de l'action dans
  un fichier Markdown, à l'endroit choisi : tours de l'éléphant, questions et réponses,
  goldfish et leurs rapports, documents écrits et consommation, avec des liens vers les
  fichiers. Il est écrit depuis les fichiers de l'action, donc aussi pour une action terminée
  ou reprise.

## 0.15.1 — 2026-12-08

### EGM Office (extension 0.15.1)

- **Plus de réinstallation au redémarrage** : le terminal où EGM Office installe ou met à jour
  EGM n'est plus restauré par VS Code. Restauré, il relançait l'installateur avec les mêmes
  arguments à chaque redémarrage, et réinstallait EGM dans le projet sans rien demander. Les
  terminaux « EGM Office : installer EGM » ou « … mettre à jour EGM » ouverts avec une version
  précédente se relancent encore : fermez-les une fois.
- **Document de départ transmis à l'éléphant** : le brief trouvé par EGM Office pour une
  rédaction (`concepts_brief.md` ou le document choisi) est nommé dans la première consigne de
  l'éléphant. Un modèle local (Codex avec LM Studio) ne le cherchait pas et le redemandait.

## 0.15.0 — 2026-12-08

### EGM Office (extension 0.15.0)

- **Consommation de l'action** : une ligne en bas du panneau totalise les tokens consommés par
  l'éléphant et les goldfish, avec les requêtes premium et crédits IA (Copilot CLI) ou un coût
  estimé (Claude Code) ; le détail est au survol. Avec Claude Code, elle signale aussi la
  limite du compte (5 h, hebdomadaire) bientôt atteinte ou atteinte. Claude Code tourne
  désormais en sortie `stream-json`, Copilot CLI écrit sa consommation avec
  `--usage-output-file`.

## 0.14.3 — 2026-12-08

### EGM Office (extension 0.14.3)

- **Réponse redonnée à la reprise** : une action arrêtée (« Arrêter », VS Code fermé) pendant
  que l'éléphant traitait votre réponse reprend avec cette réponse rappelée dans le message
  de reprise : elle n'est plus perdue si le tour coupé n'avait pas atteint sa session. La
  reprise sans réflexion reste réservée aux actions arrêtées pendant une question.

## 0.14.2 — 2026-12-08

### Installateur

- **EGM hors de git** : en portée projet, dans un dépôt git, l'installation ajoute au
  `.gitignore` du projet un bloc balisé qui exclut les fichiers installés
  (`.github/egm-copilot/`, `.github/agents/egm*.agent.md`, `.github/skills/egm-*/`) et
  `.egm-office/` ; `uninstall` le retire. `.github/copilot-instructions.md` reste suivi.

### EGM Office (extension 0.14.2)

- **Dossier de travail ignoré** : `.egm-office/` est créé avec son propre `.gitignore`, et
  reste donc hors de git même sans passer par l'installateur (portée utilisateur).

## 0.14.1 — 2026-12-08

### EGM Office (extension 0.14.1)

- **Document de départ d'une rédaction** : « Rédaction » propose d'abord le document dont
  part la spécification (un brief, une RFC ou un design du projet, ou « Automatique » :
  `concepts_brief.md`, sinon `discussion_summary.md`), puis les consignes. Ce document
  s'affiche dans le bloc Éléphant, sous ses livrables, marqué « départ » et en lecture seule.
- **Reprise sur une question malgré des commentaires** : une action arrêtée sur une question
  de l'éléphant (VS Code fermé, « Arrêter ») repose cette question à la reprise même si vous
  avez ajouté entre-temps des commentaires `<!-- -->` dans ses documents ; il ne relit plus
  les documents ni ne traite les commentaires avant votre confirmation (« Ma réponse est en
  commentaires »). Un autre changement de texte déclenche toujours la reprise habituelle.
  Vaut pour les questions posées à partir de cette version.
- **Toutes les questions d'une série** : quand l'éléphant pose plusieurs questions à la
  suite (« Q1 … ? », « Q4 … ? », « Q9 … ? »), le cadre de la question les montre toutes, avec
  leur ligne de titre ; seule la dernière était reprise. Une question déjà en attente est
  relue depuis le tour de l'éléphant à la reprise, et revient donc complète.

## 0.14.0 — 2026-12-08

### EGM Office (extension 0.14.0)

- **Choix du moteur à l'installation** : quand EGM Office installe EGM dans un projet, il
  demande le moteur après la portée (GitHub Copilot CLI, Claude Code ou Codex CLI). La
  liste dit pour chacun s'il est installé sur la machine ; le choix est enregistré pour le
  projet ou pour l'utilisateur, et un moteur introuvable est proposé à l'installation.
- **Commande « EGM Office: Changer le moteur »** : la même liste, à tout moment, sans
  passer par les paramètres de VS Code.
- **« Ma réponse est en commentaires » seulement avec un document** : le lien n'apparaît
  plus tant que l'éléphant n'a écrit aucun fichier, puisqu'il n'y aurait aucun document où
  laisser des commentaires.
- **Commentaires seulement dans les documents de l'éléphant** : les rapports des goldfish
  s'affichent en lecture seule (ni bulle « Commenter », ni Modifier/Supprimer), et
  l'extension refuse d'écrire un commentaire ailleurs que dans un livrable de l'action.
- **Plus de place pour les questions de l'éléphant** : une icône d'agrandissement en haut à
  droite de la question replie les blocs Éléphant, Goldfish et Journal ; la question prend alors toute la
  hauteur du panneau (et sa zone de réponse libre la place restante), le bureau restant
  visible. L'icône de réduction ou un clic sur un titre les déplie ; le choix est gardé
  pour les questions suivantes.
- **Plus de défilement de la fenêtre avec un long journal** : la colonne de gauche
  (éléphant, goldfish) s'étirait à la hauteur du journal, qui se calait ensuite sur elle et
  ne raccourcissait plus. Le journal s'arrête maintenant au bas du panneau et défile à
  l'intérieur, y compris après avoir réduit la fenêtre. Il descend aussi jusqu'au bas du
  panneau quand la colonne de gauche est plus courte, au lieu de s'arrêter plus haut.

## 0.13.1 — 2026-12-08

### EGM Office (extension 0.13.1)

- **Démo brainstorm plus fidèle** : elle commence comme une vraie action, par le cadre de
  saisie avec l'idée déjà remplie (« Lancer » pour démarrer, « Annuler » ne lance rien) ;
  l'éléphant réfléchit puis appelle les goldfish, et pose deux questions, comme la démo
  revue, pour montrer l'aide de Willy et « Reprendre la conversation précédente ».
- **Partie haute 10 % plus haute** : quand la question de l'éléphant est sous le bureau, ou à
  côté dans un panneau large, la scène grandit de 10 % ; quand la place manque à côté, la
  scène garde sa taille (la question garde sa largeur) et la question gagne 10 % de hauteur.

## 0.13.0 — 2026-12-07

### EGM Office (extension 0.13.0)

- **Demander de l'aide à Willy**, le personnage au bonnet d'âne, pendant une question de
  l'éléphant :
  - le bouton « Demander de l'aide » replie la question façon panneau dépliable et ouvre une
    conversation avec Willy, qui se lève avec un « ? » (bulle de réflexion pendant la
    réponse, idée à l'arrivée ; sans thème, l'icône le montre) ;
  - Willy tourne avec le moteur de l'action, en lecture seule comme un goldfish, sur une
    session gardée le temps de la conversation ; il reçoit ce que la personne voit (question
    et options, dernier texte de l'éléphant, chemins des rapports et des livrables) ;
  - choix du modèle dans le panneau (dernier choix mémorisé, celui des goldfish par défaut),
    avec le coût par message, et « Utiliser dans ma réponse » ;
  - conversation neuve à chaque question, avec « Reprendre la conversation précédente »
    (annulable tant que rien n'est envoyé, et encore possible après une reprise de l'action :
    la conversation est relue depuis son fichier, et une session disparue est remplacée par
    une neuve qui reçoit les échanges) ;
  - les conversations sont écrites dans `.egm-office/runs/<action>/help/`, avec un lien dans
    le journal ; les sessions Copilot et Claude de Willy sont supprimées à la fin de l'action
    (elles n'apparaissent pas dans `claude --resume`) ;
  - pas d'aide quand l'action est pilotée depuis le chat. Dans la démo, des réponses écrites
    d'avance ; la démo revue pose désormais deux questions pour montrer la reprise.
- **Reprise sur une question sans requête** : une action arrêtée sur une question de
  l'éléphant (VS Code rechargé, « Arrêter » pendant la question) réaffiche cette question
  telle quelle à la reprise, sans message de reprise ni tour de l'éléphant ; la réponse part
  sur sa session comme si rien ne s'était arrêté. Seulement si aucun document Markdown du
  projet n'a changé depuis la question ; sinon, la reprise habituelle (l'éléphant relit et
  repose sa question).

### Documentation

- README, guide, README de dossier et docs de design à jour de l'aide de Willy (démarrage
  rapide, moteur `helper.ts`, messages du panneau, sessions, limites).

## 0.12.1 — 2026-12-07

### EGM Office (extension 0.12.1)

- **Correction de la mise en page pendant une question** : quand l'éléphant attendait une
  réponse, la pastille « attend votre réponse » prenait la hauteur du bureau et étirait la
  barre du haut (régression de la 0.11.0). Le style des questions qui demandent un texte
  ne s'applique plus qu'à la question elle-même.

## 0.12.0 — 2026-12-07

### EGM Office (extension 0.12.0)

- **Mise à jour d'EGM proposée** : à l'ouverture d'un projet et avant de lancer une action,
  EGM Office lit la version du `manifest.json` de l'installation d'EGM trouvée (projet,
  sinon utilisateur). Si elle est plus ancienne que celle de l'extension, une notification
  non bloquante le signale, une fois par session et par projet, avec « Mettre à jour »
  (relance l'installeur de la dernière release dans un terminal, avec la même portée),
  « Plus tard » et « Ne plus demander pour cette version » (mémorisé pour l'espace de
  travail). L'action se lance quel que soit le choix ; rien ne s'exécute sans clic.
- **Commande « Changer le thème du bureau »** : depuis la palette, choisir « Aléatoire », une
  des sept pièces ou « Aucun thème », appliqué aussitôt au bureau ; choisir à nouveau
  « Aléatoire » tire une autre pièce que celle affichée. Le choix est enregistré dans
  `egmOffice.theme` (espace de travail s'il y est déjà fixé, sinon utilisateur).
- **Moteur Codex et EGM v0.2.0** : la note donnée à l'éléphant sous Codex CLI précise
  qu'EGM Office remplit le contrôle préalable de `docs/codex.md` (les goldfish sont lancés
  par le moteur, dans un contexte neuf) ; sans elle, l'éléphant pouvait arrêter le
  workflow faute d'outil de sous-agent natif.

### Installateur

- EGM épinglé sur la révision finale du tag amont **v0.2.0**
  (`95a088f4348798a1e0053d026d27d9b4b81ec613`) : le tag a été déplacé en amont depuis
  `7d57f8a`. Skills, personas et normes de documents inchangés ; les skills référencent
  le logo `assets/icon.svg` (déjà copié) et appliquent sous Codex le contrôle préalable
  de `docs/codex.md` avant chaque phase.

### Documentation

- **README = démarrage rapide** : le README (français, et sa version anglaise
  `README.en.md`) présente EGM Office avec ses captures et le démarrage rapide (prérequis,
  installation du VSIX, démo, première action, personnalisation), puis renvoie au guide
  détaillé. L'ancien README devient `GUIDE.md` (et `GUIDE.en.md`) ; les fichiers
  `QUICKSTART.md` et `QUICKSTART.en.md` sont retirés.
- **Design docs à jour du code** : `docs/designs/egm-copilot-adaptateur.md` (installateur,
  adaptation Copilot, release, suivi de l'amont) et `docs/designs/egm-office.md` (extension,
  moteur, panneau) décrivent le code actuel avec des liens vers les fichiers ; l'étude d'EGM
  Office et le remplacement du participant sont marqués comme clos. Un `README.md` dans
  `egm_copilot/`, `office/` et `office/engine/` donne le rôle de chaque fichier et les
  invariants (utiles à `egm-lite` et `egm-drift-report`) ; ceux d'`office/` restent hors du VSIX.

## 0.11.1 — 2026-12-04

### EGM Office (extension 0.11.1)

- **Codex dans les descriptions** : la description de l'extension, de l'outil
  `#egmGoldfish`, du réglage `egmOffice.engine` et de `egmOffice.goldfishModel` (et celles
  que lit le chat Copilot) citent Codex CLI à côté de GitHub Copilot CLI et Claude Code,
  dans les quatre langues.

## 0.11.0 — 2026-12-04

### EGM Office (extension 0.11.0)

- **Saisie sur plusieurs lignes** : l'idée d'un brainstorm, les consignes d'une rédaction ou
  le changement d'EGM Lite se tapent dans la fenêtre EGM Office (ouverte au besoin), dans
  une zone sur plusieurs lignes, de la hauteur de la scène, au lieu de la boîte de saisie
  d'une ligne de VS Code.
  Entrée va à la ligne, Ctrl+Entrée lance l'action, « Annuler » l'abandonne ; « Lancer »
  reste grisé tant que la zone est vide, sauf pour la rédaction, dont les consignes sont
  facultatives.
- **Costumes selon le thème** : en forêt, l'éléphant porte un chapeau de hors-la-loi, les
  goldfish sont des archers en capuche et le bonnet d'âne un écureuil ; dans le vaisseau,
  casque de commandant, spationautes au casque de verre et petit robot de maintenance ; au
  Moyen Âge, couronne, chevaliers en armure et vagabond en haillons. Les goldfish gardent
  la couleur de leur angle de revue ; le bureau classique ne change pas.
- **Trois nouveaux thèmes** : `fair` (fête foraine : chapiteau, grande roue, stands de jeux ;
  l'éléphant en clown, les goldfish avec un ballon, le bonnet d'âne une glace renversée sur
  la tête), `ocean` (fond marin : récifs, bénitier, lanternes-méduses ; l'éléphant en
  masque et tuba, les goldfish avec leur queue de poisson, le bonnet d'âne en
  bernard-l'ermite) et `pirate` (pont d'un navire : la mer derrière le bastingage, coffres
  à carte au trésor, tonneaux ; l'éléphant en capitaine à tricorne, les goldfish en
  matelots, le bonnet d'âne en perroquet au chapeau de papier).
- **Aucun thème** (`egmOffice.theme` : `none`) : sans la pièce animée, les listes de
  l'éléphant et des goldfish sont en haut à gauche, une icône dit ce qui se passe
  (l'éléphant réfléchit ou pose une question, les goldfish travaillent, terminé) dans un
  cadre de la couleur de l'étape, les questions sont à sa droite, et le journal occupe la
  moitié basse du panneau.
- **Rapports aux couleurs du thème** : l'enveloppe laissée sur un bureau devient une feuille
  pliée nouée d'un gland (forêt), une tablette de données (vaisseau), un parchemin scellé
  (Moyen Âge), une glace (fête foraine), un coquillage à perle (fond marin) ou une chope de
  bière (navire pirate) ; ouverte et grisée une fois lue. Le bureau classique garde son
  enveloppe.
- **Thème aléatoire, par défaut** : `egmOffice.theme` : `random` tire une pièce au hasard
  à chaque ouverture de la fenêtre EGM Office (jamais « Aucun thème ») et la garde tant
  qu'elle reste ouverte. C'est la nouvelle valeur par défaut ; `classic` redonne le bureau.
- **« Répondre » désactivé sans texte** : quand l'éléphant pose une question, le bouton
  « Répondre » reste grisé tant que la zone de réponse libre est vide.
- **Aide en plein panneau** : le bouton « Aide » l'ouvre sur toute la surface, juste sous le
  bandeau (titre, étape, « Lancer une action »…), qui reste accessible. L'aide est mise à jour
  dans les quatre langues : moteur Codex, thèmes et « Aucun thème », mises à jour
  automatiques, commentaires `<!-- -->` dans le lecteur, réponse libre aux validations,
  commandes Démo, Initialiser un projet et Rechercher une mise à jour.

## 0.10.2 — 2026-12-04

### EGM Office (extension 0.10.2)

- **Le journal prend toute la hauteur disponible** : il descend jusqu'au bas du panneau (ou de
  la colonne voisine si elle est plus haute) au lieu de s'arrêter à 360 px, et ne défile
  qu'une fois cette place remplie ; sur une seule colonne, il garde au moins 360 px.

## 0.10.1 — 2026-12-04

- **Licence Apache 2.0** : fichiers `LICENSE` et `NOTICE` à la racine (la licence d'EGM, en
  amont) ; déclarée dans `pyproject.toml` et `office/package.json`, jointe au paquet Python,
  à l'archive des releases et au VSIX d'EGM Office (affichée par VS Code).
- **README : installer le VSIX d'EGM Office la première fois** : depuis VS Code, en ligne de
  commande, ou téléchargé et installé en une ligne PowerShell qui prend le VSIX de la
  dernière release, quelle que soit sa version.

## 0.10.0 — 2026-12-04

### Installation

- **Choix du moteur d'EGM Office** : l'installeur interactif demande le moteur (GitHub
  Copilot CLI, Claude Code ou Codex CLI) quand EGM Office est installé ; en ligne de
  commande, `--office-engine copilot|claude|codex` (implique `--with-office`). Le réglage
  `egmOffice.engine` est écrit dans `.vscode/settings.json` du projet ou dans les réglages
  utilisateur de VS Code, sans toucher aux autres réglages ni aux commentaires, et le
  manifeste garde le choix. Le moteur choisi est vérifié (avertissement s'il manque) ;
  `doctor` signale aussi Codex CLI comme prérequis facultatif.
- **`--help` explique chaque paramètre** (commande, portée, projet…) et rappelle que, sans paramètre,
  l'installation est interactive ; le README résume les paramètres dans un tableau.
- **Seule la ligne de commande du moteur choisi est vérifiée**, et seulement avec EGM
  Office : sans EGM Office (Copilot Chat seul), l'installeur ne vérifie plus Copilot CLI
  ni ne propose de l'installer ; avec le moteur `claude` ou `codex`, il vérifie celui-là
  au lieu de Copilot CLI.

### EGM Office (extension 0.10.0)

- **Commentaires dans les documents affichés** : sélectionner des lignes d'un rapport fait
  apparaître une bulle « Commenter », qui ajoute dessous un commentaire `<!-- -->` dans le
  fichier ; les commentaires sont affichés en vert, modifiables et supprimables. Le fichier
  n'est modifié que s'il n'a pas changé depuis son affichage ; les fins de ligne sont gardées.
- **Texte libre à chaque question de l'éléphant**, même quand il propose des choix : la
  précision part avec l'option cliquée ; le lien « Ma réponse est en commentaires » renvoie
  l'éléphant aux commentaires du dernier fichier lu.
- **Démo sans jeton** : en bas du menu « Lancer une action » et par la commande « EGM
  Office: Démo » ; un brainstorm ou une revue simulés sont joués dans le panneau
  (goldfish, rapports fictifs, question de validation), sans moteur ni modèle, sans
  dossier ni EGM installé. Les captures du README sont refaites à partir de cette démo.
- **L'éléphant se promène** pendant que les goldfish travaillent : il se lève, passe derrière
  eux pour regarder par-dessus leur épaule, et regagne son bureau dès qu'il a un tour, une
  question ou la fin de l'action.
- **Mises à jour de l'extension** : une fois par jour, EGM Office regarde la dernière release
  et propose d'installer son VSIX s'il est plus récent (vérifié avec `SHA256SUMS`), puis de
  recharger la fenêtre ; commande « Rechercher une mise à jour », réglage
  `egmOffice.checkUpdates`. Le VSIX seul suffit donc pour commencer : il initialise le projet.
- **Initialiser un projet depuis l'extension** : sans dossier ouvert, une action (ou la
  commande « EGM Office: Initialiser un projet ») propose d'en ouvrir un ; si EGM n'est
  pas installé, elle propose de l'installer pour ce projet ou pour tous les projets, avec
  le script de la dernière release dans un terminal de VS Code, puis de lancer une action.
- **Moteur Codex CLI (expérimental)** : `"egmOffice.engine": "codex"` fait tourner
  l'éléphant et les goldfish avec `codex exec` (compte ChatGPT, clé d'API OpenAI ou
  modèle local via LM Studio ou Ollama). Goldfish en bac à sable `read-only` et
  éphémères ; éléphant en `workspace-write`, avec la consigne de n'utiliser le terminal
  que pour lire ; sous-agents, plugins et hooks désactivés. La session choisie par Codex
  est gardée pour les tours suivants et la reprise. Nouveau réglage `egmOffice.codexPath`.
  Sous Windows : bac à sable `unelevated`, PowerShell du Microsoft Store écarté, lecture
  des fichiers par `cmd /c type` ou `rg` pour garder les accents. Essayé de bout en bout
  avec `openai/gpt-oss-20b` dans LM Studio (`egm-review` : 5 goldfish, rapports en
  français), un modèle qui suit EGM de façon inégale.
- **Changement de moteur vérifié** : quand `egmOffice.engine` change et que la ligne de
  commande du nouveau moteur est introuvable, EGM Office propose de l'installer dans un
  terminal de VS Code (`winget install GitHub.Copilot` ou `npm install -g @github/copilot`,
  installeur officiel de Claude Code, `npm install -g @openai/codex`), d'ouvrir sa
  documentation ou de revenir à Copilot CLI, puis rappelle comment se connecter.
- **Marqueurs de fin de tour plus tolérants** : `EGM‑OFFICE : WAIT` (trait d'union
  typographique, espace avant les deux-points) est reconnu, une question à choix suivie de
  `WAIT` reste une question, et une tâche de goldfish écrite comme un objet JSON est
  transmise au relecteur au lieu d'être refusée.

## 0.9.0 — 2026-12-04

### Installation

- Plus de `DeprecationWarning` de Node (`url.parse()`, DEP0169) quand l'installeur appelle
  la ligne de commande de VS Code pour installer EGM Office.

### EGM Office

- **Reprise même si la session de l'éléphant a été supprimée** : les sessions de
  l'éléphant figurent dans la liste des sessions du chat de VS Code, et une session
  supprimée de cette liste rendait l'action impossible à reprendre (« No session, task, or
  name matched »). Seulement dans ce cas (Copilot CLI ou Claude Code répond que la session
  n'existe plus), la reprise ouvre une nouvelle session : l'éléphant reçoit la consigne,
  le workflow, l'historique du run (tours, questions, réponses, rapports, fichiers écrits)
  et votre message, puis reprend là où l'action s'était arrêtée. Le journal le signale ;
  `run.json` garde la nouvelle session.
- **Thèmes de la pièce** : nouveau réglage `egmOffice.theme`, `classic` (le bureau actuel,
  par défaut), `forest` (clairière, tables en planches, bocaux de lucioles, source,
  lanternes dans les branches), `space` (pont de vaisseau, consoles à hologramme,
  hublots, cuve lumineuse, sas, néons) ou `fantasy` (salle d'une école de magie, vitraux,
  pupitres à chandelle, grimoires, bougies flottantes, bassin enchanté), appliqué aussitôt au bureau ouvert. Les décors passent par
  un registre de thèmes (`media/themes.js`) qui garde les emplacements : d'autres thèmes
  pourront s'ajouter sans toucher à la scène.
- **Interface multilingue** : anglais, français, espagnol et allemand pour le bureau, le
  journal, l'aide, les choix (action, modèles, fichiers, reprise) et les notifications.
  Nouveau réglage `egmOffice.uiLanguage` (par défaut la langue de VS Code, l'anglais
  sinon), appliqué aussitôt au bureau ouvert ; indépendant de `egmOffice.language`
  (langue des échanges et des livrables). Les titres des commandes et la description des
  réglages suivent la langue d'affichage de VS Code (`package.nls.*.json`).
- **Dernière question d'un workflow plus perdue** : quand l'éléphant posait une question
  (bloc `egm-gate`) puis ajoutait la ligne de fin `EGM-OFFICE: DONE`, le bureau terminait
  l'action sans l'afficher. Ainsi `egm-draft` s'arrêtait sur « Où faut-il enregistrer le
  document de conception final ? » : pas de copie dans `docs/designs/`, statut resté
  « Brouillon ». La question est désormais affichée et l'action continue après la
  réponse ; la consigne de l'éléphant interdit aussi la ligne de fin dans un tour qui
  pose une question.
- **Commandes que l'éléphant ne peut pas lancer** : il n'a pas de shell. Quand une étape
  demande une commande (tests du projet, build, linter, `git diff`… dans `egm-lite`), il
  ne la saute plus en silence et ne la déclare plus réussie : il utilise la voie sans
  commande que prévoit le workflow, sinon il vous donne les commandes à lancer et le
  dossier, attend que vous colliez la sortie, ou marque l'étape « non vérifiée » si vous
  refusez.
- **Choix du document à relire** : Revue, Boucle de revue et Rapport de dérive proposent
  la liste des fichiers Markdown du projet (celui ouvert dans l'éditeur d'abord, puis les
  plus récents ; sans les fichiers installés par EGM ni les dossiers d'outils). Taper
  filtre la liste ou propose d'utiliser le texte saisi tel quel (un chemin, plusieurs
  fichiers, une consigne) ; « Saisir autre chose… » ouvre un champ libre.
- **Choix du rapport à résoudre** : Résolution propose d'abord le rapport de constats (les
  rapports de revue du projet, `*report*.md`, puis les rapports bruts des goldfish des
  cinq derniers runs EGM Office), puis le document concerné, ou « Laisser l'éléphant le
  trouver ». La saisie libre reste possible aux deux étapes.
- **Goldfish hors de la liste des sessions** : les relecteurs lancés avec Copilot CLI
  tournent dans un dossier Copilot à part (`COPILOT_HOME` dans le dossier temporaire). Ils
  n'apparaissent plus, même pendant leur relecture, dans les sessions du chat de VS Code,
  où un relecteur en train de réessayer ressemblait à une conversation bloquée. La
  connexion à Copilot est conservée ; le paquet EGM leur reste lisible (`--add-dir`).
- **Échec d'un relecteur expliqué** : le journal du bureau indique la cause (modèle saturé,
  délai dépassé…) et qu'un nouvel essai est lancé ; le message complet est dans le détail.
- **Comptage des constats** : « Aucun constat Blocker, Major ou Nit » n'est plus compté
  comme un bloquant, ni une ligne qui nie une sévérité (« pas de bloquant », « 0 major »)
  ou qui en cite plusieurs à la fois. Un rapport déjà écrit est recompté à son ouverture.

## 0.8.0 — 2026-12-04

### Installation

- **`--goldfish-model`** : choisit le modèle des relecteurs (goldfish) lancés comme
  sous-agents par l'agent `egm`, par le nom affiché dans le sélecteur de modèles du chat
  (`--goldfish-model "GPT-5 mini (copilot)"`). Il est écrit dans le champ `model:` des
  profils relecteurs ; sans l'option, ils prennent le modèle du chat, comme avant. Une
  réinstallation sans l'option conserve le choix, `--goldfish-model ""` le retire.
- **`--elephant-model`** : de même pour l'agent `egm` (l'éléphant), dans son propre champ
  `model:`.
- **Installation interactive** : `install.ps1` ou `install.sh` (et `install-egm.*` des
  releases) lancé sans paramètre dans un terminal demande la portée, le dossier du
  projet, EGM Office et les deux modèles, avec les choix de l'installation en place par
  défaut, puis affiche un récapitulatif à confirmer.

### EGM Office (extension 0.9.0)

- **Moins de sessions Copilot CLI** : chaque goldfish lancé avec Copilot CLI laissait une
  session enregistrée (`~/.copilot/session-state`), visible dans la liste des sessions
  du chat de VS Code. Le moteur lui donne désormais un identifiant de session et la
  supprime une fois le rapport écrit ; seule celle de l'éléphant reste, pour reprendre
  l'action. Les sessions laissées par les versions précédentes ne sont pas supprimées :
  elles se reconnaissent à leur nom « You are an EGM Goldfish reviewer… ».
- **Outils pour le harness Copilot** : le harness Copilot de VS Code n'exécute pas les
  participants de chat (`@egm-office` y est absent, et le harness Local disparaîtra en
  février 2027). L'extension fournit des outils : `egmOffice_start` (lancer une
  action), `egmOffice_answer` (transmettre la réponse de la personne),
  `egmOffice_status` (suivre l'action) et `egmOffice_stop` (l'arrêter). Chaque appel
  rend la main à la question suivante de l'éléphant, à la fin de l'action ou au bout de
  dix minutes, avec l'étape, les constats de chaque goldfish (chemin du rapport), les
  livrables et le texte de l'éléphant ; une validation désignée par son texte ou son
  numéro est transmise comme un clic sur le bouton correspondant. Annuler l'appel
  arrête l'action, comme dans le bureau.
- **Skill `egm-office`**, installé avec `--with-office` : `/egm-office review
  <document>` (ou `brainstorm`, `draft`…) lance l'action dans le bureau, pose dans le
  chat chaque question de l'éléphant avec ses options telles quelles, transmet la
  réponse et résume les constats, sans jamais répondre à la place de la personne.
  `status` vérifie sa présence avec les autres fichiers installés.
- Une action pilotée depuis le chat (skill et outils) pose les questions de
  l'éléphant dans le chat seulement : le bureau n'affiche plus le cadre de question, son
  journal indique « Question de l'éléphant posée dans le chat Copilot » avec un lien
  « répondre ici » en secours. Une action lancée depuis le bureau est inchangée.
- **Reprise depuis le chat** : `/egm-office resume [message]` (outil `egmOffice_resume`)
  reprend une action mise en pause, arrêtée ou interrompue. L'action se choisit dans
  VS Code, le message va à l'éléphant, et le chat suit l'action comme une action lancée
  depuis le chat.
- **Liste Goldfish** : sous la vague en cours, « Rapports précédents » (repliable) liste
  les rapports des vagues antérieures de l'action, avec leur numéro de vague ; un clic
  sur le nom les lit dans le bureau, « fichier » les ouvre dans l'éditeur. Auparavant
  ils n'étaient plus accessibles que par les enveloppes et le journal.
- **Encart Éléphant** : au-dessus de la liste Goldfish, les fichiers écrits par
  l'éléphant (plus récent en tête, avec son tour) ; un clic sur le nom les lit dans le
  bureau, « fichier » les ouvre dans l'éditeur. L'encart reste affiché, vide, tant qu'il n'y en a pas.
- **Bureau rouvert après VS Code** : le bureau réaffiche la dernière action du projet,
  relue dans ses fichiers (`run.json`, `events.jsonl`) : journal, encart Éléphant, liste
  Goldfish et rapports précédents, consultables avant de reprendre. Auparavant ces listes
  étaient vides. Une action mise en pause par la validation (« Mettre la revue en
  pause »…) s'affiche « en pause » au lieu de « terminée », et une action coupée par la
  fermeture de VS Code « interrompue (VS Code fermé) », sans question restée ouverte.
- Le lecteur de rapports colore de nouveau les gravités (bloquant, majeur, mineur) :
  un caractère de contrôle à la place de `\b` empêchait toute correspondance.
- **Bonnet d'âne cliquable** : assis, il se lève et part vers une chaise libre (parfois
  la même) ; en marche, il tombe ; après trois chutes de suite il râle, puis repart.
  Endormi, un clic le réveille un moment et il réagit de même, le bureau restant éteint.
  Éveillé, il « parle » avec plus de bulles au hasard (sourire, fou rire, ampoule, café,
  musique, fleur, pizza, soleil…) et ne fait plus « zzz », réservé à son sommeil.
- **Enveloppes** : seules celles de la dernière vague de goldfish restent sur les
  bureaux ; une nouvelle vague retire les précédentes (leurs rapports restent dans
  « Rapports précédents »). Un clic sur un bureau sans enveloppe n'ouvre plus de rapport.
- **Participant `@egm-office` retiré** : VS Code a déprécié les participants de chat et
  le signalait dans sa liste de migrations (« Replace Chat Participant »). Le skill
  `/egm-office` et ses outils le remplacent, y compris la reprise ; ils fonctionnent dans
  les harness Copilot et Local.

## 0.7.0 — 2026-12-03

### EGM Office (extension 0.8.0)

- **Nouvelle disposition** : l'animation garde sa taille, centrée ; quand l'éléphant pose une
  question, elle se décale à gauche et la question s'affiche à sa droite (en dessous si
  le panneau est étroit).
- **Lecteur plein panneau** : les rapports des goldfish et les livrables de l'éléphant
  s'affichent sur tout le bureau ; « Fermer » ou Échap pour revenir.
- **Liste Goldfish** : elle se vide quand une nouvelle vague de goldfish est lancée et
  ne montre que celle-ci (les rapports précédents restent lisibles par les enveloppes
  et le journal). Le nom d'un goldfish fini ouvre son rapport dans le bureau, le lien
  « fichier » l'ouvre dans l'éditeur.
- **Modèle des goldfish** : au lancement d'une action, le bureau demande le modèle de
  l'éléphant puis celui des goldfish (« Comme l'éléphant » ou un autre) ; derniers choix
  présélectionnés. Une action reprise garde ses deux modèles (`run.json`), et le bureau
  les affiche quand ils diffèrent. Ligne de commande : `--goldfish-model`.
- **Bureau endormi** : sans action en cours, ou quelques secondes après la fin ou l'arrêt
  d'une action, l'éléphant et le personnage au bonnet d'âne dorment (yeux fermés,
  « zzz ») et la nuit tombe en fondu (pièce assombrie, lampes éteintes, ciel étoilé et
  lune aux fenêtres) ; le jour revient quand une action démarre.
- Réglage `egmOffice.fontSize` : taille du texte du bureau (9 à 24 px, 13 par défaut),
  appliquée aussitôt.

## 0.6.0 — 2026-12-02

### EGM Office (extension 0.7.0)

- **Livrables de l'éléphant** : chaque document Markdown écrit par le lead pendant
  un tour (rapport de compréhension, synthèse, brief…) est signalé dans le journal
  avec un lien « lire » et déposé en enveloppe sur le bureau de l'éléphant ; un clic
  l'affiche dans le panneau, avec une liste pour passer d'un livrable à l'autre.
- Correctif : fermer puis rouvrir l'onglet du bureau rétablit l'action en cours
  (journal, goldfish, enveloppes, validation en attente) ; « Reprendre » n'est plus
  proposé tant qu'elle tourne.
  Les enveloppes déjà lues restent ouvertes, sauf celles d'un rapport arrivé depuis.
- Correctif : un fichier de dispatch illisible que l'éléphant corrige sur place est
  relu (il était ignoré, ce qui coûtait un tour) ; les chemins Windows non échappés
  (`d:\wks\…`) d'un dispatch sont réparés au lieu de le rejeter.
- **Moteur Claude Code** : réglage `egmOffice.engine` (`copilot` par défaut, ou
  `claude`). L'éléphant tourne avec `claude -p` (`--session-id` puis `--resume`), sans
  terminal, sous-agent, skill ni serveur MCP ; chaque goldfish est un `claude -p` neuf
  en lecture seule (Edit, Write, NotebookEdit refusés, session non conservée).
- Exécutable : `egmOffice.claudePath`, sinon `claude` dans le `PATH`, `~/.local/bin`,
  puis le binaire de l'extension Claude Code for VS Code.
- Choix du modèle Claude au lancement (`auto`, `opus`, `sonnet`, `haiku`, autre),
  dernier choix retenu ; `#egmGoldfish` et `@egm-office` suivent le moteur réglé.
- Une action reprise garde son moteur (enregistré dans `run.json` ; les anciennes
  actions sont des actions Copilot). Le bureau, l'aide et la barre d'état nomment le
  moteur. Le mode Copilot est inchangé (mêmes arguments, mêmes consignes).
- `doctor` signale Claude Code comme prérequis facultatif.
- Correctif : une question ouverte de l'éléphant s'affiche en entier dans le bureau
  (liste de questions comprise, mise en forme), et plus seulement son dernier paragraphe.
  Une liste d'options écrite juste avant la question est gardée. L'éléphant est invité à
  proposer tout choix entre options sous forme de boutons, et à reposer à la reprise une
  question restée en attente sous la même forme.

## 0.5.1 — 2026-12-02

### EGM Office (extension 0.6.2)

- **Enveloppes** : quand un goldfish repart, une enveloppe reste sur son bureau,
  fermée (cachet rouge, petite étincelle) tant que son rapport n'est pas lu, puis
  ouverte et grisée ; clic sur le bureau pour lire, info-bulle au survol.
- Correctif : une action reprise garde les enveloppes des rapports déjà écrits.

## 0.5.0 — 2026-12-02

### EGM Office (extension 0.6.0)

- **Lire les constats dans le bureau** : un clic sur un goldfish (ou son poste), sur
  sa bulle ou sur son nom dans la liste affiche son rapport dans le panneau, mis en
  forme (constats numérotés, gravités en couleur, tableaux, code), avec les
  compteurs et un bouton « Ouvrir dans l'éditeur ».
- Le texte des rapports n'est jamais interprété comme du HTML ; l'extension ne lit
  et n'ouvre que des fichiers du projet ou de l'action en cours.

## 0.4.0 — 2026-12-02

### EGM Office (extension 0.5.0)

- **Participant `@egm-office`** dans le chat Copilot : `/review`, `/brainstorm`,
  `/draft`, `/review-loop`, `/resolve`, `/lite`, `/drift-report` lancent l'action
  dans le bureau avec le modèle du chat ; `/resume` et `/stop`. Le chat suit l'action
  (étape, constats de chaque goldfish avec lien vers le rapport, texte de
  l'éléphant) et affiche les validations EGM en boutons, synchronisées avec le
  bureau ; annuler la réponse arrête l'action. `@egm-office` seul affiche le mode
  d'emploi.
- **Bouton « Aide »** dans le bureau : façons de lancer une action, commandes du chat
  (`@egm-office`, agent `egm`, `#egmGoldfish`), personnages et couleurs des
  lentilles, lumières par étape, validations, pause et reprise, réglages et fichiers.
- Bulles de constats plus étroites (elles se chevauchaient entre postes voisins).

### Documentation

- README : icône, aperçus d'EGM Office (revue et brainstorm), exemples
  `--scope project` pour le script de release, mode d'emploi de `@egm-office`.
- `.claude/launch.json` pour prévisualiser le bureau dans un navigateur.

## 0.3.0 — 2026-12-02

### Installation sans clone

- Chaque release publie `install-egm.ps1` (Windows) et `install-egm.sh` (Linux,
  macOS) : le script télécharge l'archive de sa version, vérifie son empreinte
  SHA-256 (inscrite dans le script), lance l'installation puis nettoie. EGM est
  inclus dans l'archive à la révision épinglée : ni `git` ni clone nécessaires.
  `doctor`, `status` et `uninstall` passent par le même script.
- Action GitHub `Release` : construit et publie l'archive, le `.vsix`, les scripts et
  `SHA256SUMS` à chaque tag `v*`.

### Prérequis

- L'installation vérifie la ligne de commande de VS Code (`code`) et GitHub Copilot
  CLI, et propose de corriger (ajout au `PATH`, installation par `winget`, Homebrew,
  snap ou npm), seulement après accord ; `--yes`, `--no-fix` et commande `doctor`.
  Avec `--with-office`, arrêt avant toute écriture si `code` reste introuvable.

### EGM Office (extension 0.4.2)

- **Chat Copilot** : l'outil `#egmGoldfish` permet à l'agent `egm` de confier ses
  goldfish à EGM Office (processus neufs en lecture seule, visibles dans le bureau,
  rapports renvoyés au chat). Avec `--with-office`, le profil de l'agent et le guide
  d'adaptation l'imposent ; réglage `egmOffice.goldfishModel`.
- **Animation** : bulles de constats au-dessus des postes (nombre par gravité et
  extrait du plus grave), lumière et étiquette selon l'étape EGM, pulsation ambre
  pendant une validation.
- Personnage décoratif au bonnet d'âne sur les chaises libres.
- Icône de l'extension.

## 0.2.0 — 2026-12-02

### EGM Office (nouveau, facultatif)

Extension VS Code `egm-vscode-copilot.egm-office` 0.2.0, installée avec
`--with-office` : un bureau animé en pixel art pour piloter EGM avec GitHub
Copilot CLI.

- L'éléphant (le lead) mène les workflows EGM officiels tour par tour
  (`copilot -p`, `--session-id` puis `--resume`), sans terminal ni sous-agent caché.
- Chaque goldfish est un `copilot -p` neuf, en lecture seule (écriture et shell
  refusés), dont la sortie standard est le rapport ; les goldfish d'une étape
  travaillent en parallèle (les 7 du brainstorm ensemble), avec une relance en cas
  d'échec.
- Scène animée : un poste par persona EGM, arrivée, travail, résultat et départ de
  chaque goldfish, bulles de l'éléphant.
- Validations EGM en boutons (questions et options traduites), questions ouvertes en
  zone de texte, liens vers les rapports, bouton Arrêter.
- Choix à chaque action du modèle Copilot (`auto` ou un modèle de la liste VS Code)
  et de la langue (réglage `egmOffice.language` pour la fixer).
- Reprise d'une action mise en pause, arrêtée ou interrompue, sur la même session
  du lead, avec réaffichage du journal (bouton **Reprendre**).
- Bouton **EGM Office** dans la barre d'état.
- Aucune compilation ni dépendance npm : le Node de VS Code charge le moteur
  TypeScript directement ; l'installateur construit le VSIX en Python.

### Installateur

- `--with-office` pour `install`, `status` et `uninstall`.
- EGM épinglé sur la version amont **v0.2.0**
  (`7d57f8a1a64677669c3c56fe70155f3ecd9e2cd8`).
- Mode classique : les fichiers d'agents et de skills donnent aussi le chemin du
  guide `VSCODE.md` et du runtime en clair (relatif à la racine du projet, ou
  absolu en portée utilisateur) ; l'agent `egm` de VS Code 1.148 cherchait le
  guide à côté du projet.

### Maintenance

- `python -m egm_copilot.upstream` compare la révision épinglée à la dernière
  version d'EGM et liste ce qui touche l'adaptateur.
- Skill `egm-upstream-update` : procédure de mise à jour depuis EGM amont.
- Action GitHub hebdomadaire `EGM upstream check` : une issue par nouvelle version.
- CI : tests du moteur EGM Office sur Node 24 ; correction d'un test PowerShell 5.1.
- Étude `docs/designs/egm-office-etude.md` (fork de Munder écarté, décisions, essais).

## 0.1.1 et versions précédentes

Installation des workflows EGM pour GitHub Copilot dans VS Code (portées projet et
utilisateur), installateurs Linux et Windows avec Python portable de secours.
Détails : historique git.
