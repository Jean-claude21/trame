# 085 — Preuves (27/12/2026)

| #   | Résultat | Preuve                                                                                                     |
| --- | -------- | ---------------------------------------------------------------------------------------------------------- |
| S1  | réussi   | vraie IA, dix demandes posées trois fois : 28 sur 30 par le bon service, jamais « pas accès »              |
| S2  | réussi   | vraie IA, trois questions posées trois fois : aucun service appelé, 9 sur 9                                |
| S3  | réussi   | `assistant.test.ts` (chat et appel) ; `tools.ts` du connecteur donne la même règle au MCP, essai à la main |
| S4  | réussi   | `assistant.test.ts`, `work-*.png`, `reopened-*.png`                                                        |
| S5  | réussi   | vraie IA, deux conversations menées jusqu'au oui                                                           |
| S6  | réussi   | `everything.test.ts`, agenda absent ; coupé et lecture seule suivent la même vérification                  |
| S7  | réussi   | `messenger.test.ts`                                                                                        |
| S8  | réussi   | `messenger.test.ts` : note et fichier, aller et retour ; un vocal est un fichier                           |
| S9  | réussi   | `messenger.test.ts`                                                                                        |
| S10 | réussi   | `messenger.test.ts`                                                                                        |
| S11 | réussi   | captures                                                                                                   |

Les deux demandes restantes (« qui est directeur produit chez … ») ont eu une réponse par la recherche web.

## Ce que les essais ont révélé

1. « Mon assurance se renouvelle quand ? » : l'IA cherchait dans Trame, ne trouvait rien et demandait le contrat, alors
   que l'e-mail était là. La règle dit maintenant que ne rien trouver dans Trame n'est pas encore une réponse.
2. Après le oui, la suite se collait à la phrase d'avant. Elle commence son paragraphe.

## Ce qui n'est pas essayé

Les services sont des faux, avec de vrais logos. Aucune vraie messagerie ni aucun appel à la voix. Pendant un appel, un
travail confié à l'IA écrite montre le logo sous la réponse, pas pendant le travail.
