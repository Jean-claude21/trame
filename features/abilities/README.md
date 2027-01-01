# abilities

Tout ce qui peut être fait pour une personne, en un seul inventaire (spec 102).

- **Une fiche** (`Ability`) pour chaque chose, qui que ce soit qui la fasse : ce qu'elle prend, ce qu'elle change, son
  accord, son prix, sa confiance, et ce qui manque pour s'en servir (`way`).
- **Trois sources** : les gestes de Trame (`own.ts`, des données), chaque action d'un service relié (fiche remplie
  depuis ce qu'il déclare), les services offerts et pas encore reliés.
- **Trouver par besoin** (`nearest`) : par le code. Au moins la moitié des mots, puis ce qui est prêt, le compte de la
  personne, le moins cher.
- **Relier dans le chat** : `tools {connect}` montre une carte ; une fois relié, le travail reprend.
- **Rien ne le fait** : l'IA le dit, fait le reste, et propose de noter le besoin. Noté après un oui, sans adresse, lien
  ni chiffre. L'administration voit combien l'ont demandé, jamais qui ; quand c'est possible, un e-mail part.
- **Jamais deux envois** : seul ce qui lit se redemande (`again`).

`domain.ts` : fiche, recherche, phrases pour l'IA. `application.ts` : inventaire et besoins. `server.ts` :
`/v1/me/needs`, `/v1/admin/needs`.
