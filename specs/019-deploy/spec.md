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

## Rapport (2026-12-20)

| #   | Résultat                                                                                                                                                                                                                                                                                                                                | Preuve                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| C1  | ✅ `scripts/start.mjs` : migrations (sortie 0 exigée), API 8787, console 3000 ; l'un s'arrête, tout s'arrête                                                                                                                                                                                                                            | journaux Coolify du déploiement       |
| C2  | ✅ `/health` → `{"status":"ok","version":"ea9cf01…"}` sans base ; `/health/db` → 200                                                                                                                                                                                                                                                    | `curl` sur staging                    |
| C3  | ✅ job `deploy` de la CI (run 50676010592) : déploiement Coolify suivi, puis `/health` sur la nouvelle version trois fois de suite                                                                                                                                                                                                      | GitHub Actions                        |
| C4  | ✅ inscription 201 (conditions, mot de passe deux fois), connexion 200, « mot de passe oublié » : l'e-mail est parti et livré (Resend : `delivered`), le lien qu'il contient change le mot de passe (204), le même lien une deuxième fois est refusé (400), le nouveau mot de passe ouvre la session (200), un mauvais est refusé (401) | `scratchpad/ops/e2e.mjs`, `reset.mjs` |
| C5  | ✅ app + type 201, entrée 201, annulation 200                                                                                                                                                                                                                                                                                           | `e2e.mjs`                             |
| C6  | ✅ métadonnées OAuth en https ; `/mcp` sans jeton → 401 ; une clé d'agent écrit par MCP (« Applied ») ; une routine « Demander à un agent » réveille un récepteur https réel (tunnel) : il reçoit le numéro, lit « Trouve une fiche » avec sa clé, écrit sa réponse par MCP ; l'historique montre « Agent de test · par l'API »         | `receiver.mjs`, `wake.mjs`            |
| C7  | ✅ la routine brief envoie « Trame : ton brief », livré (Resend : `delivered`)                                                                                                                                                                                                                                                          | API Resend                            |
| C8  | ⏳ application Coolify `trame` créée (branche `main`, https://trame.kete.digital), variables d'environnement GitHub `production` posées ; la PR `staging` → `main` suit ce rapport                                                                                                                                                      | Coolify, GitHub                       |
| C9  | ⏳ à vérifier le 2026-12-21 avec `node bases.mjs status`                                                                                                                                                                                                                                                                                | —                                     |

Note : la boîte de test (testmail) n'affiche plus aucun message, même ceux que Resend dit livrés ;
le contenu des e-mails a été lu par l'API Resend, qui garde ce qui a été envoyé.
