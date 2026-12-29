# Rapport — 093 Les services de Trame, et leur crédit

29/12/2026. Essais en local avec un compte de démonstration, de vrais sites, une boutique factice et la vraie IA de Trame.

| #              | Résultat                                                                                  | Preuve                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 à C5        | Réussi                                                                                    | `apps/workshop/src/workshop.test.ts`                                                                                                           |
| C6 à C10, C13  | Réussi                                                                                    | `features/services/credit.test.ts`, sur une vraie base ; à l'écran : limite et crédit épuisé arrêtent la routine                               |
| C11            | Réussi                                                                                    | [estimate.png](proofs/estimate.png), [estimate-phone.png](proofs/estimate-phone.png)                                                           |
| C12            | Réussi                                                                                    | [credit.png](proofs/credit.png), [plans.png](proofs/plans.png), [routines.png](proofs/routines.png), [admin.png](proofs/admin.png)             |
| C14            | Réussi                                                                                    | Un prix relevé, une seule fiche après 12 passages le même jour ; un flux : 10 fiches, puis rien de plus. [credit-en.png](proofs/credit-en.png) |
| C15            | Réussi                                                                                    | Une phrase dans le chat : essai réel, coût annoncé, limite posée, accord attendu ; `features/connector/serving.test.ts`                        |
| C16            | À confirmer sur staging après la fusion                                                   | `scripts/start.mjs`                                                                                                                            |
| **Pas essayé** | Le catalogue avec une vraie clé, et l'achat réel d'une recharge : ni clé, ni produit créé | `packages/adapters/catalogue/catalogue.test.ts` remplace le service                                                                            |

## Trouvé pendant les essais, et corrigé

- L'IA réglait une routine « demander à l'IA », plus chère et sans limite. On lui dit maintenant quel chemin prendre.
- Changer de collection pendant l'essai payait un deuxième passage. La même réponse est maintenant relue.
- La limite s'écrit avec une virgule en français.

## Avant d'ouvrir le catalogue

Poser `TRAME_CATALOGUE_KEY`, et nommer le catalogue parmi les prestataires de la page de confidentialité.
