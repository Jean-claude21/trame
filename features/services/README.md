# services

Un service au travail (spec 092) : il rapporte des lignes dans une collection, ou fait une action à l'heure dite.

- **Une routine le demande** (`bring`, `act`) : l'heure, la pause, l'essai et l'annulation sont ceux des routines.
- **Rapporter** : appeler, trouver les lignes, convertir chaque morceau selon son champ, reconnaître ce qui est déjà
  là, écrire par le seul tuyau. Aucune IA.
- **Reconnaître** (`settle`) : même numéro, puis même adresse nettoyée. Ce qui se ressemble attend dans « À valider ».
  `brought` garde ce qui est déjà venu : une fiche supprimée ne revient pas, un passage annulé peut revenir.
- **Faire** : l'action telle que la personne l'a acceptée. `{file:<id>:content}` met un fichier au départ, sans le garder
  avec l'appel. La fiche liée ne change que si c'est parti.
- **Essayer** (`tryService`) : la vraie réponse, montrée sans rien écrire, avec un premier choix des champs.

`domain.ts` : règles pures. `application.ts` : l'appel et l'écriture. `server.ts` : `/v1/spaces/:id/services/try`.

`trying.ts` essaie un service sans rien garder, `sending.ts` prépare ce qui part.
