# ready

Des apps prêtes à l'emploi (spec 094). Chacune est un fichier de `apps/` : son nom, sa ligne, des phrases pour commencer, et
les opérations d'un seul Changement, en français et en anglais.

- `"$mot"` nomme ce que la liste crée : un vrai identifiant le remplace à chaque ajout.
- Ajouter passe par `submitChange`, comme le reste : droits, limites du forfait, annulation.
- Une app de plus : un fichier de plus. Le code ne connaît aucun usage.

`GET /v1/ready`, `POST /v1/spaces/:space/ready/:app`.
