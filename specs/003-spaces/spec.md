# 003 · Espaces

Branche `003-spaces`. Critères écrits avant le code. Décision D6 (a) : plusieurs espaces et espaces
partagés dès la v1. Écran livré ici : l'invitation (maquette, `authMode === 'invite'`). Les réglages
de l'espace (membres, rôles, invitations, suppression) arrivent avec la fenêtre de la console (006),
qui appelle l'API livrée ici.

## Rôles

| Rôle      | Voir | Proposer un changement | Appliquer un changement | Gérer membres et espace |
| --------- | ---- | ---------------------- | ----------------------- | ----------------------- |
| `read`    | oui  | non                    | non                     | non                     |
| `propose` | oui  | oui                    | non                     | non                     |
| `edit`    | oui  | oui                    | oui                     | non                     |
| `owner`   | oui  | oui                    | oui                     | oui                     |

## Critères

| #   | Critère                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Chaque compte a un espace personnel, créé à sa première visite, jamais partagé ni supprimé                                                                                                  |
| C2  | Créer un espace partagé : la personne en est propriétaire ; le renommer                                                                                                                     |
| C3  | Inviter par adresse avec un rôle (lire, proposer, modifier) : un vrai e-mail part avec un lien de 7 jours, dans la langue de la personne qui invite                                         |
| C4  | L'écran d'invitation dit qui invite, dans quel espace et avec quel rôle, et propose : créer un compte et rejoindre, se connecter et rejoindre, refuser                                      |
| C5  | Rejoindre exige un compte avec la même adresse que l'invitation ; un lien sert une fois ; refusée ou expirée, elle ne sert plus                                                             |
| C6  | Le propriétaire change un rôle, retire un membre, annule une invitation ; un membre peut partir ; le dernier propriétaire ne peut ni partir ni être rétrogradé                              |
| C7  | Supprimer un espace partagé : propriétaire seulement, en retapant son nom                                                                                                                   |
| C8  | Sécurité par espace (RLS forcée) : une personne ne voit que les espaces dont elle est membre, et leurs membres ; la fonction `trame_member_role(space)` sert aux tables des specs suivantes |
| C9  | Chaque geste sur un espace est écrit dans le journal (qui, quoi, quand)                                                                                                                     |
| C10 | FR et EN : écran d'invitation, e-mail, messages d'erreur                                                                                                                                    |
