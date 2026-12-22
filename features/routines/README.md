# routines

Routines (spec 014): the only part of Trame that acts by itself.

- **Quand** : chaque jour, chaque semaine ou chaque mois (certains mois au choix ; un mois plus
  court prend son dernier jour), à l'heure et la minute dites ; ou chaque jour pour les échéances
  d'une collection (champ date, N jours avant).
- **Quoi** : un rappel dans les mots de la personne, une compétence à suivre, un agent à réveiller,
  ou une entrée créée depuis un modèle (sans IA, par un Changement signé « routine », annulable).
- **Où** : un e-mail, la messagerie, ou le chat de la personne (son IA le dit au prochain `find`).
  Une entrée créée n'a pas de destination : elle est dans l'espace.

Une routine s'écrit par un Changement (`routine.create`, `routine.update`, `routine.delete`) :
proposée, acceptée, annulable comme le reste. Elle parle à l'auteur du Changement.

L'horloge (`startRoutineClock`) dort jusqu'à la prochaine routine et ne touche la base que
si une routine est due : le prochain réveil est calculé à l'écriture et gardé en mémoire
(REGLES §2, une seule instance du serveur).

`domain.ts` : validation et calcul du prochain réveil dans le fuseau de la personne.
`application.ts` : écriture, envoi, horloge. `mail.ts` : textes FR/EN. `server.ts` : liste et
« Essayer maintenant ».
