# 014 · Routines

Branche `014-routines`. Critères écrits avant les tests. La routine est la seule chose qui agit
seule dans Trame : rappels, échéances, brief. Maquette : Réglages › Routines (phrases, prochaine
fois, pause) et le volet « Nouvelle routine » (quand → quoi → où).

Dans cette spec : e-mail et chat. Telegram arrive avec la 015, les agents avec la 016 ; la console
ne les propose pas encore (que du réel).

## Critères

| #   | Critère                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une routine s'écrit par un Changement (`routine.create/update/delete`) : appliquée ou proposée selon le rôle, annulable ; elle parle à l'auteur du Changement                                           |
| C2  | Le prochain réveil est calculé à l'écriture, à l'heure pile, dans le fuseau de la personne (changement d'heure compris) ; une demi-heure est refusée ; la pause l'efface                                |
| C3  | Un rappel dû part par e-mail (FR/EN selon la personne, lien vers l'espace), puis la routine se réveille plus tard                                                                                       |
| C4  | Échéances : chaque jour, les entrées dont la date tombe N jours plus loin ; rien à dire → rien n'est envoyé, et c'est noté                                                                              |
| C5  | Brief : 7 prochains jours, changements à décider (pour qui peut décider), notes à ranger ; dans le chat, l'IA le reçoit en tête de la carte, une seule fois                                             |
| C6  | L'horloge bat une seconde après l'heure pile et ne touche la base que si une routine est due ; une nouvelle routine est connue sans interroger la base ; un échec au démarrage ne bloque pas le serveur |
| C7  | Une routine en échec le dit (raison) et peut être réessayée (« Essayer maintenant ») ; lire ne peut ni réessayer ni modifier                                                                            |
| C8  | Geste `schedule` du connecteur : lister, créer, mettre en pause, supprimer ; une IA en « proposer » propose                                                                                             |
| C9  | Console FR/EN, bureau et 390 px : liste en phrases, prochaine fois, pause, suppression, volet de création avec aperçu ; historique lisible ; export des données inclut les routines                     |
