# 079 — Une routine, plusieurs canaux

Demandé le 25/12/2026 : pour chaque routine, cocher où elle arrive (appareils, Telegram, e-mail), un, plusieurs ou tous.

## Décisions

- Un canal ou plusieurs, sur toute routine qui envoie quelque chose : rappels, échéances, travail demandé à Trame, rangement
  quotidien, point du matin. Ce qui s'écrit dans l'espace n'envoie rien ; une compétence reste dans la conversation.
- On change les canaux d'une routine existante sur sa ligne, sans la recréer. Un rappel suivi à plusieurs moments les change tous.
- Arrivé par un canal, c'est arrivé : la ligne dit lequel a manqué et pourquoi. Arrivé par aucun, c'est un échec.
- Le travail demandé à l'IA est fait une seule fois, puis envoyé partout.
- Cocher un canal qui n'est pas prêt le dit tout de suite, avec de quoi le relier.
- Les routines d'avant ne changent pas, et la version précédente sait encore lire les nouvelles (elle garde le premier canal).

## Critères

| #   | Critère                                                                                                     | Preuve         |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------- |
| W1  | Un rappel à trois canaux arrive une fois sur chacun                                                         | test           |
| W2  | Un canal en échec : les autres arrivent, la ligne le dit ; tous en échec : la routine a échoué              | test, capture  |
| W3  | Le même choix s'écrit toujours pareil : doublons retirés, ordre fixe ; changer puis annuler revient à avant | test           |
| W4  | La conversation et l'espace ne se mélangent pas avec un canal d'envoi ; une liste vide est refusée          | test           |
| W5  | Des moments à plusieurs canaux partent sur chacun, sans doublon                                             | test           |
| W6  | Le point du matin part sur chaque canal choisi ; le rappel de la même minute y entre, canal par canal       | test           |
| W7  | Le travail demandé à Trame est fait une fois et envoyé sur chaque canal                                     | test           |
| W8  | Nouvelle routine, ligne existante, rappel d'une fiche, point du matin, rangement : des cases à cocher       | capture, essai |
| W9  | La dernière case ne se décoche pas ; pour le rangement, rien de coché veut dire silencieux                  | essai          |
| W10 | Telegram coché sans être relié, ou aucun appareil : c'est dit, avec le lien pour le faire                   | capture        |
| W11 | Un assistant peut donner un canal ou une liste ; il lit la liste en retour                                  | test           |
| W12 | Téléphone et ordinateur, français et anglais, sans débordement                                              | capture        |
