# Rapport — 094 Des apps prêtes

29/12/2026. Essais en local, avec la vraie IA de Trame, un compte neuf, et un faux service d'offres et d'e-mails.

| #   | Résultat | Preuve                                                                                                                                                                 |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `features/ready/ready.test.ts`, sur une vraie base                                                                                                                     |
| C2  | Réussi   | Même fichier                                                                                                                                                           |
| C3  | Réussi   | [new-app.png](proofs/new-app.png), [begin.png](proofs/begin.png)                                                                                                       |
| C4  | Réussi   | Même test : ajoutée deux fois, la seconde prend « 2 » ; quatrième app refusée au forfait gratuit                                                                       |
| C5  | Réussi   | « Installe-moi de quoi suivre mes candidatures » ajoute l'app prête                                                                                                    |
| C6  | Réussi   | `scripts/check-generic.mjs`                                                                                                                                            |
| C7  | Réussi   | 3 offres rangées, puis la seule nouvelle ; 2 fichiers joints ; envoi parti ; « Envoyée » et sa date : [progress.png](proofs/progress.png), [sent.png](proofs/sent.png) |
| C8  | Réussi   | 14 lectures sur 14 : la bonne fiche change, l'expéditeur inconnu n'en change aucune                                                                                    |
| C9  | Réussi   | [new-app-phone.png](proofs/new-app-phone.png), [new-app-en.png](proofs/new-app-en.png)                                                                                 |
| C10 | Réussi   | Test « 094 C10 » de `features/services/services.test.ts` ; vraie IA : 4 demandes sur 4 avec la bonne condition ; [tell.png](proofs/tell.png)                           |

**Pas essayé** : un vrai service d'offres et une vraie boîte aux lettres. Ils demandent les comptes de la personne.

## Trouvé pendant les essais, et corrigé

- L'IA refaisait une app au lieu de prendre celle qui était prête.
- Deux fois sur trois, elle répondait qu'un service qui envoie « maintenant » ne peut pas être programmé. Après correction : 6 sur 6.
- Elle annonçait un envoi programmé alors que l'accord manquait encore.
- Le changement prévu après l'envoi pouvait nommer un champ qui n'existe pas. Il est maintenant vérifié avant l'accord.
- L'IA disait ne pas pouvoir prévenir « seulement si », ou le promettait sans l'avoir réglé. La condition existe maintenant, et l'outil lui répond quand la personne sera vraiment prévenue.
- Limite : tant que le prix reste sous le seuil, chaque relevé prévient de nouveau.
- **Le refus d'une entreprise inconnue avait été attribué à une autre offre.** Une nouvelle ne change plus que la fiche qu'elle nomme.
