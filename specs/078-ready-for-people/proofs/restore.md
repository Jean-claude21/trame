# Essai de restauration, 25 décembre 2026

Base de staging, copie de son état une heure plus tôt (20 h 54 UTC), comparée à la base vivante, puis supprimée.

| Vérifié                            | Résultat                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| La copie répond                    | après 3,7 secondes                                                                                 |
| Tables présentes                   | 43 sur 43                                                                                          |
| Lignes comptées table par table    | 42 identiques ; `trame_migrations` : 50 au lieu de 53, attendu (trois mises en ligne dans l'heure) |
| Protection entre espaces (RLS)     | 43 activées, 42 forcées, comme la base vivante                                                     |
| Trame démarre sur la copie         | `/health/db` répond `ok`, un visiteur sans compte est refusé                                       |
| Durée totale, suppression comprise | 15 secondes                                                                                        |

## Pour restaurer vraiment

1. Dans la console Neon, projet concerné, « Restore » sur `main`, à l'heure voulue ; ou une branche tirée de `main` à cette heure.
2. Comparer comme ci-dessus, puis pointer `DATABASE_URL` et `DATABASE_OWNER_URL` vers la branche restaurée.
3. Redéployer : les mises à jour de la base se rejouent seules.

## Limite constatée

L'historique gardé est de **6 heures**, en staging comme en production. Une perte découverte le lendemain n'est pas rattrapable ainsi :
il faut en plus une copie quotidienne gardée ailleurs. Elle n'existe pas encore.
