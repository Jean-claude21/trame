# ready

Des apps prêtes à l'emploi (spec 094). Chacune est un fichier de `apps/` : son nom, sa ligne, des phrases pour commencer, et
les opérations d'un seul Changement, en français et en anglais.

- `"$mot"` nomme ce que la liste crée : un vrai identifiant le remplace à chaque ajout.
- Ajouter passe par `submitChange`, comme le reste : droits, limites du forfait, annulation.
- Une app de plus : un fichier de plus. Le code ne connaît aucun usage.

## Un sujet donné par un lien (spec 111)

`model.ts` tire d'un sujet sa structure seule : listes, informations, affichages, boutons et routines éteints. Ce qui nomme
quelqu'un ou quelque chose de la personne reste chez elle, et lui est dit avant de créer le lien. `models.ts` garde ce
modèle sous un identifiant impossible à deviner, qui est le lien ; arrêté, il n'ouvre plus rien. L'ajout suit le même
chemin que les apps prêtes.

`GET /v1/ready`, `POST /v1/spaces/:space/ready/:app`, `GET /v1/models/:model`,
`POST /v1/spaces/:space/apps/:app/model`, `POST /v1/spaces/:space/models/:model`, `DELETE /v1/models/:model`.
