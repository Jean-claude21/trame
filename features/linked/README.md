# linked

« Comptes » (spec 109) : tout ce que la personne a relié, sur une seule page, d'où que cela vienne.

- Chaque capacité dit ses lignes (`Source`), branchées dans `apps/server/src/linked.ts`. Rien n'est gardé ici.
- Une ligne : le nom, l'adresse, comment elle s'ouvre, lire ou écrire, ce qui s'en sert, sa dernière fois, son état.
- Une source qui ne répond pas ne cache pas les autres : elle est nommée à part.
- Déconnecter retire l'accord, met en pause les routines qui s'en servaient, et dit lesquelles.

`domain.ts` : formes. `application.ts` : la liste et les gestes. `server.ts` : `/v1/me/linked`.
