# 086 — Preuves (27/12/2026)

| #   | Résultat  | Preuve                                                                                                 |
| --- | --------- | ------------------------------------------------------------------------------------------------------ |
| P1  | réussi    | `shares.test.ts` ; app, vue et entrée aussi à l'écran, depuis un espace personnel                      |
| P2  | réussi    | `shares.test.ts` ; à l'écran, le champ décoché n'est nulle part dans la page de l'invité               |
| P3  | réussi    | `shares.test.ts`                                                                                       |
| P4  | réussi    | `shares.test.ts`                                                                                       |
| P5  | réussi    | `shares.test.ts` ; structure, entrées, fichiers et historique : 404 avec le vrai compte invité         |
| P6  | réussi    | `shares.test.ts` ; à l'écran, corriger et ajouter, puis annulation par le propriétaire                 |
| P7  | réussi    | `shares.test.ts` ; retrait depuis les réglages, puis page « Ce partage n'existe plus »                 |
| P8  | réussi    | `shares.test.ts`                                                                                       |
| P9  | réussi    | `dialog-*.png`, `overview-*.png`                                                                       |
| P10 | réussi    | `guest-*.png`, `view-*.png`, `shared-list-*.png`                                                       |
| P11 | en partie | vraie IA dans le chat, vraie connexion MCP pour lire, `connector.test.ts` ; l'appel n'a pas été essayé |
| P12 | en partie | deux comptes locaux, de bout en bout ; l'e-mail est lu dans la boîte locale, pas dans une vraie        |
| P13 | réussi    | captures ci-jointes                                                                                    |

## Ce que les essais ont révélé

1. « Combien a coûté l'essence dans les finances partagées ? » : l'IA cherchait seulement dans les espaces de la
   personne et répondait que rien n'existait. La carte et chaque recherche disent maintenant ce qui est partagé.
2. La fiche partagée superposait ses champs, et le bandeau se coupait en deux.
3. Après « Quitter ce partage », la barre le montrait encore.
4. Les champs montrés étaient repliés avant l'envoi. Ils sont maintenant ouverts d'emblée.

## Limites

- Un ajout demandé à l'IA de l'invité s'inscrit au nom de l'invité, comme fait depuis la console.
- Un ajout qui ne répond pas au filtre de la vue ouverte est gardé, mais n'y apparaît pas, comme dans un espace.
