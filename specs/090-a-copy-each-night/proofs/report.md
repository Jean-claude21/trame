# 090 — Rapport, critère par critère

Essais du 29/12/2026, sur PostgreSQL 17.

| #   | Résultat                                   | Preuve                                                                                                                                                       |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | Réussi                                     | `copies.test.ts` ; base d'essai locale : 47 tables, 22 525 lignes copiées en une seconde (2,1 Mo)                                                            |
| S2  | Réussi                                     | Même base restaurée et comparée table par table : aucune différence ; règles d'accès et droits du rôle rendus (test)                                         |
| S3  | Réussi                                     | `copies.test.ts` : base non vide refusée, rien n'y change                                                                                                    |
| S4  | Réussi                                     | `copies.test.ts` : base introuvable, aucun fichier laissé ni effacé ; l'erreur passe par l'alerte des administrateurs                                        |
| S5  | Réussi                                     | `copies.test.ts` : quatorze au plus, un autre fichier du dossier reste                                                                                       |
| S6  | Réussi                                     | `copies.test.ts` : 2 h, heure suivante si la dernière est en retard, une par jour                                                                            |
| S7  | Réussi                                     | `administration.png` ; « Aucune copie » et « En retard » vus aussi à l'écran                                                                                 |
| S8  | Réussi en partie                           | Mot de passe absent de l'erreur (test) et de la commande (il passe par l'environnement). Les droits du fichier se vérifient sur le serveur, pas sous Windows |
| S9  | À faire après la mise en ligne sur staging | `pnpm --filter @trame/copies check` sur le serveur                                                                                                           |
| S10 | Réussi                                     | Confidentialité, français et anglais : 14 jours                                                                                                              |
