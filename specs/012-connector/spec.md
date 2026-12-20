# 012 · Connecteur : Trame dans l'IA de la personne

Branche `012-connector`. Critères écrits avant les tests. Structure reprise de Pono v3
(`features/connector`) : OAuth 2.1 maison, MCP en JSON-RPC sur HTTP, sans SDK.

## Critères

| #   | Critère                                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | OAuth complet : métadonnées `.well-known`, inscription du client, autorisation avec PKCE S256, écran de consentement dans la console, code à usage unique, jeton d'une heure, jeton de renouvellement qui tourne            |
| C2  | `/mcp` sans jeton ou avec un jeton faux, expiré ou retiré : 401 avec `www-authenticate` ; `initialize`, `tools/list`, `tools/call` répondent avec un bon jeton                                                              |
| C3  | `find` sans argument donne la carte (espaces, rôle, apps, types avec champs et autres noms, notes et changements en attente) ; avec `query`, la même recherche que la console ; avec `type`, la liste                       |
| C4  | `count` compte et additionne un champ montant ou nombre ; `show` montre une fiche (valeurs avec provenance, historique) ou un fichier (texte lu, fiches qui l'utilisent)                                                    |
| C5  | `remember`, `upload`, `shape` passent par un Changement signé « via chat » au nom de l'IA, annulable ; `shape` attend toujours l'accord ; `decide` liste et tranche                                                         |
| C6  | Droits : l'IA ne voit que les espaces de la personne et ne dépasse jamais son rôle ; le droit donné à l'IA (Modifier, Proposer, Lire) est choisi au consentement et réglable ; une IA en pause ou déconnectée ne passe plus |
| C7  | Réglages « IA et agents » : l'adresse à copier avec les trois étapes, les IA connectées (droit, dernière utilisation), pause, déconnecter                                                                                   |
| C8  | FR et EN, téléphone 390 px, aucune erreur dans la console du navigateur ; un vrai client MCP (l'inspecteur ou Claude Code) se connecte de bout en bout sur la base locale                                                   |
