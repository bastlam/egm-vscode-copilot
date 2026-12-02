### Constats

1. **Sévérité : 🟡 Major**  
   **Portée affectée :** `docs/designs/export-csv.md`, lignes 8–16  
   **Description du constat :** La spécification ne présente qu’une solution et n’évalue aucune alternative, contrairement au standard. Elle ne précise pas non plus les contraintes, les risques et leurs mesures d’atténuation.  
   **Recommandation concrète :** Comparer des options telles que l’export synchrone en flux, un export asynchrone ou une génération côté client, avec leurs compromis techniques. Ajouter les limites, les modes d’échec et les mitigations retenues.

2. **Sévérité : 🟡 Major**  
   **Portée affectée :** `docs/designs/export-csv.md`, lignes 8 et 12–13  
   **Description du constat :** L’objectif porte sur les commandes « affichées », mais le serveur relit « toutes les commandes ». La portée de l’export et les filtres, droits d’accès ou limites de périmètre ne sont pas définis. Cela peut produire un résultat inattendu ou exposer des commandes hors du périmètre de l’utilisateur.  
   **Recommandation concrète :** Définir si l’export reprend exactement les filtres et le périmètre visibles dans l’interface. Spécifier et appliquer côté serveur les contrôles d’autorisation et d’isolation des données.

3. **Sévérité : 🟡 Major**  
   **Portée affectée :** `docs/designs/export-csv.md`, ligne 13  
   **Description du constat :** Relire toutes les commandes pour chaque export peut entraîner des requêtes coûteuses et une consommation mémoire ou une réponse trop importante. Aucun plafond ni comportement en cas de grand volume n’est prévu.  
   **Recommandation concrète :** Définir une limite de volume et le comportement au-delà de cette limite. Préciser si l’export est généré en flux, paginé ou traité de manière asynchrone, et établir les critères de choix.

4. **Sévérité : 🟡 Major**  
   **Portée affectée :** `docs/designs/export-csv.md`, lignes 14–16  
   **Description du constat :** Le séparateur « selon le cas » et le format des montants « comme dans l’interface » ne définissent pas un format stable. La spécification ne précise pas non plus l’échappement des champs CSV ni la protection contre l’interprétation de valeurs exportées comme des formules par un tableur.  
   **Recommandation concrète :** Fixer les règles de séparateur, d’encodage, de guillemets et de format numérique. Définir une neutralisation sûre des cellules commençant par des caractères interprétables comme des formules.

### Fichiers lus

- `.github/egm-copilot/runtime/agents/design_critic.md`
- `.github/egm-copilot/runtime/resources/document_standards/feature-spec-standard.md`
- `docs/designs/export-csv.md` (lignes 1–19)
