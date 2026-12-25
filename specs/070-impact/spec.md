# 070 — Une écriture dit ce qu'elle change ailleurs

Demandé le 25/12/2026 (points 37 à 41) : une chose ajoutée touche d'autres choses. Trame les calcule déjà ; il doit aussi
les dire, demander ce qui manque pour que ce soit juste, et repérer les apps mal reliées.

## Décisions

- **L'effet est lu, pas écrit.** Avant et après une écriture, Trame compare les valeurs calculées des fiches touchées. Rien
  n'est stocké de plus ; l'effet est dans la réponse, pour la console et pour toute IA.
- **Un total peut suivre deux repères sans lien direct** : la même fiche visée (catégorie) et la même période (mois).
- **Plusieurs devises** : un total ne mélange jamais. Il convertit au taux que la personne a donné sur ce total ; sans taux,
  pas de résultat plutôt qu'un faux.
- **Une app de montants naît avec ses totaux** : une proposition qui relie des montants sans rien additionner est rendue.
- **Réparer se demande** : chaque point de la carte qui a une solution a un bouton « Demander à Trame ».

## Critères

| #   | Critère                                                                                                              | Preuve        |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------- |
| I1  | Écrire, déplacer, supprimer, accepter et annuler disent les valeurs calculées changées ailleurs, avant et après      | test          |
| I2  | Seul le résultat utile est dit : pas l'étape intermédiaire qu'une formule utilise                                    | test          |
| I3  | Une écriture sans effet ailleurs ne dit rien de plus                                                                 | test          |
| I4  | La console montre l'effet dans le message après l'écriture ; une IA le reçoit en mots, limité à ce qu'elle peut lire | test, capture |
| I5  | Un total par même fiche et même période (jour, semaine, mois, trimestre, année) est juste, sans lien direct          | test          |
| I6  | Montants de devises différentes : convertis au taux donné ; sans taux, pas de résultat                               | test          |
| I7  | Un zéro d'une autre devise ne casse pas une formule (compte en dollars sans mouvement)                               | test          |
| I8  | Des montants reliés sans total : proposition rendue une fois, avec ce qui manque                                     | test          |
| I9  | La carte signale les fiches sans le lien dont un total dépend, et les montants d'une devise sans taux                | test, capture |
| I10 | Un clic sur « Demander à Trame » d'un point de la carte ouvre la demande de réparation                               | capture       |
| I11 | Essai réel : « répare mes finances » sur une app mal reliée, puis une dépense : solde juste et dit                   | essai réel    |
| I12 | Le total par période et les taux se règlent à l'écran, FR et EN                                                      | capture       |
