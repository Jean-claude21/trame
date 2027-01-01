# browser

Le programme de la machine d'une personne : un vrai navigateur, que Trame tient, et que la personne reprend.

| Fichier        | Ce qu'il contient                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------- |
| `src/guard.ts` | ce qui est refusé (payer, supprimer, mots de passe, cartes, adresses privées), les laissez-passer |
| `src/hand.ts`  | le navigateur : les gestes de Trame, qui a la main, l'image en direct                             |
| `src/box.ts`   | les adresses : `/do`, `/hand`, `/state`, `/forget` pour Trame ; `/live` pour la personne          |

- Ce que la personne tape arrive directement ici, n'est écrit nulle part, et ne passe jamais par le serveur de Trame.
- Pendant qu'elle a la main, aucun geste de l'IA ne passe et rien n'est lu.
- L'image se construit chez le fournisseur : `node packages/adapters/machines/image.ts`.
