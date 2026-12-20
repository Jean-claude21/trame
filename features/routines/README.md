# routines

Routines (spec 014): the only part of Trame that acts by itself.

- **Quand** : chaque jour ou chaque semaine à une heure pile, ou chaque jour pour les échéances
  d'un type (champ date, N jours avant).
- **Quoi** : un rappel dans les mots de la personne, ou le brief (les 7 prochains jours, les
  changements à décider, les notes à ranger).
- **Où** : un e-mail, ou le chat de la personne (son IA le dit au prochain `find`).

Une routine s'écrit par un Changement (`routine.create`, `routine.update`, `routine.delete`) :
proposée, acceptée, annulable comme le reste. Elle parle à l'auteur du Changement.

L'horloge (`startRoutineClock`) bat une seconde après chaque heure pile et ne touche la base que
si une routine est due : le prochain réveil est calculé à l'écriture et gardé en mémoire
(REGLES §2, une seule instance du serveur).

`domain.ts` : validation et calcul du prochain réveil dans le fuseau de la personne.
`application.ts` : écriture, envoi, horloge. `mail.ts` : textes FR/EN. `server.ts` : liste et
« Essayer maintenant ».
