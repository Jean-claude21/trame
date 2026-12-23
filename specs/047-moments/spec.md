# 047 · Plusieurs rappels pour une même chose

Demandé le 23/12/2026 (D-049).

## Ce qui change

Une routine savait dire « chaque jour, chaque semaine, chaque mois » ou « N jours avant les dates d'une
collection ». Elle sait maintenant tenir **des moments** : une date précise, ou un temps avant la date d'une
entrée (minutes, heures, jours, semaines), chacun avec son canal, autant que la personne en veut.

## Critères

- **C1** Un rappel unique à une date et une heure part une fois, puis se dit terminé.
- **C2** Une entrée porte plusieurs rappels (une semaine avant, la veille à 18 h, une heure avant), chacun sur son
  canal ; chacun part au bon moment.
- **C3** La date de l'entrée change, est vidée ou annulée : les rappels suivent, sans rien refaire.
- **C4** L'entrée supprimée ne rappelle plus ; restaurée, elle rappelle de nouveau.
- **C5** « Plus tard » ajoute un moment ; « C'est fait » arrête le reste ; les deux s'annulent.
- **C6** « Encore chaque N jours tant que ce n'est pas fait » insiste, puis s'arrête à « C'est fait ».
- **C7** Une collection entière peut donner les mêmes moments à toutes ses entrées.
- **C8** L'assistant fait tout cela par `schedule` ; un rappel déjà passé est refusé avec la raison.
- **C9** La base n'est touchée qu'au moment dû ; aucun usage dans le code ; français et anglais ; 390 px ; cibles
  de 44 px ; sombre.

## Grille d'usage

| Question de la personne        | Ce que l'écran répond en premier           | Geste                          |
| ------------------------------ | ------------------------------------------ | ------------------------------ |
| Quand va-t-on me le rappeler ? | La liste des moments, datés, dans la fiche | Lire                           |
| Je veux l'être aussi la veille | Les temps courants, à cocher               | Un clic                        |
| Pas maintenant                 | « Dans 1 h », « Demain »                   | Un clic depuis la notification |
| C'est réglé                    | « C'est fait »                             | Un clic, annulable             |

## Rapport

| Critère | Résultat                                                                                              |
| ------- | ----------------------------------------------------------------------------------------------------- |
| C1      | Réussi : test sur une vraie base, le rappel part une fois puis n'a plus de prochaine fois             |
| C2      | Réussi : trois moments, deux e-mails et une notification, chacun à son heure                          |
| C3      | Réussi : date déplacée, annulée, vidée, remise ; le prochain rappel suit à chaque fois                |
| C4      | Réussi : supprimée, plus de rappel ; restaurée, il revient                                            |
| C5      | Réussi : test et écran, avec « Annuler »                                                              |
| C6      | Réussi : insiste le lendemain, puis encore, et s'arrête à « C'est fait »                              |
| C7      | Réussi : une entrée ajoutée après la routine rappelle aussi ; deux entrées au même moment, un message |
| C8      | Réussi : la description de `schedule` porte les moments ; un moment passé est refusé (`moment_past`)  |
| C9      | Réussi : contrôles automatiques, 390 px sans débordement, captures jointes                            |

Une date sans heure est rangée à minuit : ses rappels partent de 9 h.
