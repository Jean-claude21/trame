# works

Un travail en étapes : ce que Trame fait pour une personne quand une seule réponse ne suffit pas.

- **Étape** : une action d'un service connecté, un geste de Trame, ou une réflexion de son IA. Elle peut
  lire ce qu'une étape d'avant a donné (`{1.partie}`) et se faire une fois pour chaque élément d'une liste.
- **Écrite avant et après.** Après un arrêt du serveur, ce qui lit recommence ; ce qui agit est retrouvé par
  son appel ; quand personne ne peut savoir si c'est parti, la personne est interrogée. Rien ne part deux fois.
- **Accord** : les droits donnés au service s'appliquent. Au-delà de dix d'un coup, Trame demande.
- **Base de données** : lue au démarrage, puis seulement quand quelque chose arrive. Aucune boucle.

| Fichier          | Ce qu'il contient                                                          |
| ---------------- | -------------------------------------------------------------------------- |
| `domain.ts`      | les règles pures : étapes, valeurs reprises, états, reprise après un arrêt |
| `application.ts` | démarrer, avancer, décider, suivre, reprendre                              |
| `running.ts`     | une étape après l'autre                                                    |
| `kept.ts`        | un travail et ses étapes tels qu'ils sont gardés                           |
| `server.ts`      | les adresses                                                               |

Ce qui fait vraiment chaque étape (`Hands`) est fourni par `features/assistant/hands.ts`.
