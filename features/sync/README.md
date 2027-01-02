# Synchronisation

Un seul moteur garde d'accord une liste de Trame et un endroit d'un autre outil (une liste de tâches, une base, un
dossier, un agenda). Chaque outil n'apporte que sa traduction (`Translation`, écrite dans `packages/adapters`).

- `domain.ts` : ce qu'est une traduction, et la règle de fusion, détail par détail.
- `engine.ts` : un passage. Lire là-bas, écrire ici, renvoyer là-bas, reprendre où c'était.
- `follows.ts` : commencer, arrêter, choisir entre deux versions, regarder sans rien garder.
- `doors.ts` : l'outil prévient quand quelque chose change, s'il sait le faire.
- `clock.ts` : sinon à l'ouverture de la liste, et au plus une fois par heure, à l'heure pile.
- `local.ts` : un outil pour le développement et les tests.

## Ce qui ne change jamais

- Le code synchronise ; une IA ne tranche ni un conflit ni une suppression.
- Deux détails différents changés des deux côtés : les deux sont gardés. Le même détail : la personne choisit.
- Supprimé là-bas : une copie intacte va à la corbeille, une entrée travaillée reste.
- Supprimé ici : rien n'est supprimé là-bas, sauf ce que Trame avait lui-même écrit dans l'agenda.
- Seul l'endroit choisi est lu.

Spec : `specs/110-one-sync`.

Autour : `bring.ts` écrit ici ce qui vient de là-bas, `send.ts` l'inverse ; `meet.ts` et `sames.ts` reconnaissent ce qui existe déjà, `clashes.ts` garde les deux versions à trancher, `fit.ts` associe les champs, `kept.ts` est la mémoire des liens.

Ce que la personne dit d’une ligne vaut pour toutes celles qui lui ressemblent (`sayings.ts`, spec 135) ; `guess.ts` propose ce que l’outil ne dit pas, en suivant d’abord ce qu’elle a déjà classé.
