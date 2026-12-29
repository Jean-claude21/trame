# Rapport 064

Le 24/12/2026, avec une fausse boutique : aucun argent n'a circulé. Le vrai paiement attend les produits Chariow.

| N°  | Résultat | Preuve                                                                                       |
| --- | -------- | -------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `features/spaces/plans.test.ts` (espaces, personnes, minutes), `routines.test.ts` 064 (apps) |
| C2  | Réussi   | `routines.test.ts` 064 pour le rangement ; la copie passe par la même vérification           |
| C3  | Réussi   | codes `plan_*` testés ; après la fin, 3 espaces toujours là et modifiables                   |
| C4  | Réussi   | « uses the month first, then the minutes bought »                                            |
| C5  | Réussi   | signature fausse refusée (401) ; rien n'est donné à l'ouverture du paiement                  |
| C6  | Réussi   | même vente envoyée deux fois en parallèle : une seule comptée, un seul e-mail                |
| C7  | Réussi   | « extends from the end when paid early »                                                     |
| C8  | Réussi   | « tells the end once before and once after »                                                 |
| C9  | Réussi   | « limits nothing where nothing is sold »                                                     |
| C10 | Réussi   | `gratuit.png`, `achat.png`, `plus.png`, `anglais.png`, `telephone.png`                       |

## Limites dites

- Les produits Chariow doivent être de type « licence » : c'est le seul type qu'une personne peut acheter à nouveau.
- Chariow ne documente aucun message de remboursement : une période remboursée se retire à la main dans la base.
- Le prix affiché vient du code ; le prix payé vient de la boutique. Les deux doivent être mis d'accord à la configuration.
- Le prix à l'année (70 €) est une proposition : sans produit annuel configuré, il n'est pas montré.
