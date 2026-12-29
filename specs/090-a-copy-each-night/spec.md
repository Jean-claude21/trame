# 090 — Une copie de la base chaque nuit

Demandé le 29/12/2026 (correction 69) : avant d'ouvrir la production à des personnes, pouvoir revenir en arrière de
plus de six heures.

## Constats

- L'hébergeur de la base ne permet de revenir que six heures en arrière.
- Une erreur vue le lendemain, ou la perte du compte de l'hébergeur, serait donc sans retour.

## Décisions

- **Une copie entière chaque nuit, chez un autre hébergeur** : sur le serveur de l'application, pas chez celui de la base.
- **Quatorze copies gardées.** Tant qu'aucune nouvelle n'est faite, aucune n'est jetée.
- **Une copie n'est comptée qu'une fois relue.** Une copie jamais restaurée n'est pas une preuve : le retour est essayé.
- **Le retour se fait dans une base vide**, jamais par-dessus celle qui sert.
- **Un échec se voit** : e-mail aux administrateurs, et l'âge de la dernière copie dans l'administration.
- Pas de copie hors du serveur pour l'instant : si le serveur et l'hébergeur de la base disparaissaient le même jour,
  il ne resterait rien. Un stockage externe demande un compte de plus ; il pourra s'ajouter.

## Critères

| #   | Critère                                                                                                         | Preuve      |
| --- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| S1  | Une copie contient toutes les tables et toutes les lignes, malgré les règles d'accès par personne               | test, essai |
| S2  | Restaurée dans une base vide, elle rend les mêmes lignes, table par table, et les règles d'accès                | test, essai |
| S3  | Le retour refuse une base non vide                                                                              | test        |
| S4  | Une copie ratée ne laisse rien, n'efface rien et prévient                                                       | test        |
| S5  | Quatorze copies au plus ; rien d'autre dans le dossier n'est touché                                             | test        |
| S6  | Faite à 2 h UTC ; après un redémarrage ou une panne, à l'heure suivante ; une seule par jour                    | test        |
| S7  | L'administration montre la date et la taille de la dernière copie, et dit si elle est en retard                 | écran       |
| S8  | Le mot de passe de la base n'apparaît ni dans la commande, ni dans une erreur ; copies lisibles du serveur seul | test        |
| S9  | La copie du staging, faite sur le serveur, est restaurée pour de vrai et comparée                               | essai       |
| S10 | La confidentialité dit que ces copies existent et combien de temps                                              | page        |
