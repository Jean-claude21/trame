# 088 — Preuves

Essai du 29/12/2026, console construite, trois collections d'essai (dépenses, revenus, factures), 69 entrées.

| #   | Résultat | Preuve                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| T1  | Réussi   | `dashboard.test.ts` ; `dash-proposed.png` : 8 cartes, calcul dans la page, sans IA                                        |
| T2  | Réussi   | `dashboard.test.ts` : un seul point ne fait pas une courbe, plusieurs monnaies pas de somme, rien à venir pas de liste    |
| T3  | Réussi   | écran : aucune vue enregistrée avant « Enregistrer » ; après, « Annuler » proposé                                         |
| T4  | Réussi   | `dashboard.test.ts` : chaque carte vers chaque collection, jamais cassée ; écran : Factures vers Revenus, gardé aussitôt  |
| T5  | Réussi   | `dash-cat.png` : 22 cartes dessinées, 8 « Déjà sur la page » ; filtre « Chiffres » : 6                                    |
| T6  | Réussi   | écran : ajouter, glisser, dupliquer, régler (`dash-set.png`) ; monter, descendre, élargir, retirer : mêmes gestes que 042 |
| T7  | Réussi   | `dashboard.test.ts` ; `dash-period.png` : 3 mois, comparés aux 3 mois d'avant                                             |
| T8  | Réussi   | `views.test.ts` (042) inchangé                                                                                            |
| T9  | Réussi   | `dashboard.test.ts`, `views.test.ts`                                                                                      |
| T10 | Réussi   | `connector.test.ts`, `whole.test.ts` ; vraie IA : 4 créations sur 5, 1 modification, 1 lecture aux bons chiffres          |
| T11 | Réussi   | `shares.test.ts`                                                                                                          |
| T12 | Réussi   | `connector.test.ts` : mêmes points à l'écran et pour l'IA                                                                 |
| T13 | Réussi   | ordinateur en français, téléphone en français et en anglais : aucun débordement, aucune erreur                            |
| T14 | Réussi   | `check-generic.mjs`                                                                                                       |

## Ce que l'essai a corrigé

- Titres dits deux fois (« Somme · Montant ») : le nom du champ suffit pour une somme.
- La période filtrait les échéances : une facture à payer disparaissait. Une échéance ne dit pas quand une chose est
  arrivée.
- La première création par l'IA a été refusée, sur un réglage `by`. Ce qui était envoyé n'a pas été enregistré : la cause
  exacte n'est pas prouvée. Un réglage dit vide, ou un champ dit par sa seule clé, est maintenant compris. Les quatre
  créations suivantes ont réussi, dont une avant cette correction.

## Limites

- Le glisser a été essayé par les événements du navigateur, pas à la main. Au téléphone, les flèches le remplacent.
