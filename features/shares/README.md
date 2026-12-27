# Partages

Montrer une partie d'un espace à une personne qui n'en est pas membre : une app, une collection, une
vue ou une fiche, avec seulement les champs choisis (spec 086).

- `domain.ts` : ce qui entre dans la partie, les champs montrés, ce que la personne peut écrire.
- `application.ts` : créer, changer, retirer un partage ; l'ouvrir par son lien.
- `reading.ts` : lire la partie, ses fichiers, et y écrire par sa seule porte.
- `mail.ts` : l'e-mail du partage, en français et en anglais.
- `server.ts` : les adresses du propriétaire (`/v1/spaces/:id/shares`) et de l'invité (`/v1/shared`).

Règles : une liste de champs permis, jamais de champs cachés ; un champ ajouté plus tard reste
invisible ; une condition de vue qui ne se lit plus ne montre rien ; l'invité ne supprime rien et ses
changements restent annulables par le propriétaire ; seule l'adresse invitée peut ouvrir le lien.
