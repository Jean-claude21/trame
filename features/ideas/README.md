# ideas

Ce que Trame propose à une personne, et ce qu'elle a répondu (spec 083).

- **À qui** : à la personne seule (`ideas`), même trouvé dans un espace partagé.
- **Une idée** : un titre, une raison, une preuve lue à l'instant, et l'action faite après son oui. L'action est
  montrée avant la réponse.
- **Chercher** (`seekIdeas`) : appelé par la routine `ideas`. L'IA ne peut que lire (`look`), trois idées au plus ;
  rien quand six attendent déjà. Comment choisir est écrit dans la compétence « Propositions ».
- **Répondre** (`answerIdea`) : oui une seule fois, non ne revient jamais, plus tard revient après sept jours.
- **Ailleurs que dans la console** : `answerTouched` lit un bouton touché dans la messagerie, et fait l'action.
- Les autres IA de la personne déposent une idée par la même route.

`domain.ts` : formes, textes, consigne. `application.ts` : la vie d'une idée. `server.ts` : `/v1/me/ideas`,
`/v1/spaces/:id/ideas`. Les heures, les services et les canaux sont dans `features/routines`.
