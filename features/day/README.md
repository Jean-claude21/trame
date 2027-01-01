# day

Ce qui compte aujourd'hui et ce qui est visé, à travers tous les espaces d'une personne (spec 106).

- **Rien de stocké en double** : une chose à faire ou un cap reste une fiche de sa propre collection. Le choix
  vient des rôles compris (`@trame/understanding`) et des champs (`dayLists`, `readDay` dans `@trame/contracts`).
- **Trois priorités au plus**, chacune avec ses raisons : en retard, pour aujourd'hui, bientôt, pour un cap,
  repoussée trois fois (lu dans l'historique des changements).
- **Où en est un cap** : un chiffre qui en suit un autre (`toward`), ou les choses faites pour lui. Jamais deviné.
- **Un geste** (`answerThing`) : fait, ou un autre jour. Écrit dans la vraie fiche par `submitChange`, annulable.
- **Un début vide** (`startDay`) : une phrase fait le cap, ses listes et un premier pas, en un seul changement.
- **Qui peut le faire** (`dayHands`) : demandé une fois à l'IA par titre, tenu contre ce que Trame sait vraiment
  faire, puis gardé (`day_hands`). Sans IA, ou si un service est débranché : « toi ».
- **Rien n'interroge la base en boucle**, et la page s'affiche sans attendre une IA.

`domain.ts` : formes et consignes. `application.ts` : lire, répondre, commencer. `server.ts` : `/v1/me/day`.
