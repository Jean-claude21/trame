# Règles

Une routine faite de règles (spec 104) : **quand**, **si**, **faire**, avec quel **accord**, dans quelles **limites**.

- Elle est gardée avec les autres routines (`features/routines`, action `rule`) et passe par le même Change.
- Ce qui la réveille : une écriture, un courrier reçu, la fin d'une autre routine, son heure. Jamais une boucle.
- Un bouton est une règle réveillée par une pression sur une entrée (spec 111) : mêmes étapes, même accord, mêmes limites.
- Chaque cas a un nom unique (`routine_events`) : il n'est fait qu'une fois, même après un arrêt du serveur.
- Les conditions exactes passent d'abord, puis l'IA juge, oui, non ou doute. Un doute demande à la personne.
- Plus de dix cas à la fois, ou la limite du jour atteinte : ils attendent un oui.
- Elle ne part jamais de ce qu'elle a écrit, et trois routines au plus se suivent.
- L'essai relit trente jours avec la même lecture que le vrai passage. Il n'écrit rien et n'envoie rien.
- Dix accords de suite : Trame propose de la laisser faire seule. Une erreur, un refus ou une annulation ramène à demander.

| Fichier          | Ce qu'il contient                                     |
| ---------------- | ----------------------------------------------------- |
| `domain.ts`      | Les décisions pures                                   |
| `sources.ts`     | Ce qui a réveillé une règle, pour l'essai ou en vrai  |
| `application.ts` | Ce qui réveille les règles, leur départ, la confiance |
| `taking.ts`      | Un cas pris, une seule fois, dans ses limites         |
| `press.ts`       | L'essai, les boutons, les cas qui attendent un oui    |
