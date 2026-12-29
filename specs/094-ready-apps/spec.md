# 094 — Des apps prêtes, dont le suivi des candidatures

Demande du 29/12/2026 : « gérer les flux de manière à pouvoir postuler, savoir quelles sont les offres auxquelles j'ai déjà
postulé, pouvoir indexer les fichiers que j'ai rédigés pour chaque offre ». Suite des specs 092 et 093.

## Ce que la personne obtient

Sur la page « Nouvelle app », des apps toutes faites. En un geste : la collection, ses vues, ses rappels et une compétence
qui dit à l'IA comment s'en servir. Tout est ordinaire ensuite : on change, on ajoute, on annule.

Deux pour commencer : **suivre ses candidatures** et **suivre un prix**.

## Comment

Une app prête est un fichier de données (`features/ready/apps/*.json`) : la liste des opérations d'un Changement, en
français et en anglais. Aucun mot de ces usages n'est dans le code. En ajouter une, c'est ajouter un fichier.

## Le chemin d'une candidature

| Étape           | Qui le fait                                      | Ce qui change                            |
| --------------- | ------------------------------------------------ | ---------------------------------------- |
| Trouver         | Un service, à heure fixe (092, 093)              | Une fiche « Nouvelle », jamais en double |
| Préparer        | La personne avec son assistant ; fichiers joints | « À préparer », puis « Prête »           |
| Envoyer         | Une action programmée, après son accord          | « Envoyée », avec sa date                |
| Lire la réponse | L'IA de Trame, sur les e-mails reliés            | « Entretien » ou « Refusée »             |
| Relancer        | Un rappel à la date prévue                       | Rien sans la personne                    |

## Critères

| #   | Réussi si                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Chaque app prête, en FR et en EN, se crée entièrement sur une vraie base et s'annule d'un geste                                   |
| C2  | Les deux langues d'une app créent les mêmes choses                                                                                |
| C3  | La page montre ce que chaque app contient avant de l'ajouter ; après, trois phrases pour commencer                                |
| C4  | L'ajouter deux fois ne mélange rien ; la limite du forfait gratuit est respectée                                                  |
| C5  | Une IA la connaît : la liste et l'ajout sont dans ses actions, et l'ajout suit ses droits                                         |
| C6  | Aucun mot d'usage dans le code                                                                                                    |
| C7  | De bout en bout avec la vraie IA : offres rangées, fichiers joints, envoi programmé et parti, état et date changés                |
| C8  | Une réponse reçue change la bonne fiche ; une réponse sans fiche certaine est demandée, pas devinée                               |
| C9  | Bureau et téléphone, FR et EN, sans erreur dans la console                                                                        |
| C10 | « Préviens-moi sous 40 » : un message seulement quand la condition est remplie, sans IA à chaque passage ; visible avant l'accord |
