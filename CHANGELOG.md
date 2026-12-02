# Journal des modifications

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
