# 019 · Mise en ligne

Branche `019-deploy`. Critères écrits avant les essais. Une image, deux environnements :
`trame-staging.kete.digital` (branche `staging`, base Neon `trame-staging`) et `trame.kete.digital`
(branche `main`, base Neon `trame`), construits par Coolify sur le dépôt privé avec une clé de
déploiement en lecture seule. Les secrets arrivent par les variables de Coolify, jamais par l'image.

## Critères

| #   | Critère                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une seule image : migrations au démarrage, puis l'API (interne, 8787) et la console (3000) ; si l'une s'arrête, le conteneur s'arrête                           |
| C2  | `/health` répond par la console sans toucher la base, avec la version déployée ; `/health/db` vérifie la base                                                   |
| C3  | Après une CI verte sur `staging` (resp. `main`), Coolify reconstruit l'environnement ; la CI attend la fin et `/health` sur la nouvelle version                 |
| C4  | Staging en HTTPS : inscription (conditions, mot de passe deux fois), connexion, mot de passe oublié avec un vrai e-mail reçu                                    |
| C5  | Staging : créer une app, des entrées, une vue ; l'historique et l'annulation marchent                                                                           |
| C6  | Le connecteur MCP répond en HTTPS (métadonnées OAuth, `/mcp` refusé sans jeton) ; une clé d'agent travaille par MCP ; un réveil réel arrive à une adresse https |
| C7  | Une routine envoie un vrai e-mail depuis staging                                                                                                                |
| C8  | Production en ligne sur `main` après une PR `staging` → `main` ; mêmes vérifications rapides (santé, inscription refusée sans conditions, page de connexion)    |
| C9  | Le lendemain : les deux bases dorment (`node bases.mjs status`) ; rien n'interroge la base en boucle                                                            |
