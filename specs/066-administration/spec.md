# 066 : espace Administration

Donner à l'administrateur de Trame un espace à lui, ouvert par un bouton en bas de la barre et non dans les réglages.

## Critères

| N°  | Réussi si                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Un administrateur voit « Administration » tout en bas de la barre (au téléphone, dans le menu du compte) ; un membre ne le voit pas |
| C2  | Un visiteur reçoit 401, un membre 403, et `/admin` répond « Cette page n'existe pas » à un membre                                   |
| C3  | Une adresse de `TRAME_ADMINS` non prouvée n'ouvre rien ; prouvée, elle ouvre l'espace à la connexion suivante                       |
| C4  | La vue d'ensemble donne comptes, nouveaux, actifs, Plus, coût du jour et du mois, ventes du mois et derniers achats                 |
| C5  | On trouve une personne par son nom ou son adresse                                                                                   |
| C6  | Offrir un mois, offrir 60 minutes et arrêter Plus marchent ; l'arrêt demande une confirmation ; chaque geste est au journal         |
| C7  | Aucune réponse du serveur ne contient un titre, un texte, un fichier ou une conversation                                            |
| C8  | Les connexions de l'installation sont dites, sans aucune clé                                                                        |
| C9  | Français et anglais, clair et sombre, 1440 et 390 px sans débordement                                                               |
| C10 | « Aide » mène à la page d'aide dans la langue de la personne                                                                        |

## Grille d'usage

| Question de l'administrateur             | Où il a sa réponse                   | Son geste             |
| ---------------------------------------- | ------------------------------------ | --------------------- |
| Combien de monde, et qui s'en sert ?     | Vue d'ensemble                       | Lire                  |
| Combien ça me coûte ?                    | Vue d'ensemble, puis chaque personne | Lire                  |
| Qui a payé ?                             | Derniers achats                      | Lire                  |
| Quelqu'un a un souci de forfait          | Personnes, sa ligne                  | Offrir, arrêter       |
| Qu'est-ce qui n'est pas encore branché ? | Connexions                           | Régler sur le serveur |

## Hors sujet

Supprimer un compte à la place de quelqu'un, lire un espace, nommer un administrateur depuis l'écran.
