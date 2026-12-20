# 004 · Structure

Branche `004-structure`. Critères écrits avant le code. Ce que la spec livre : le modèle de la
structure (apps, types, champs), sa sécurité par espace et la garde des types (schémas, section 14).
Les écritures sont des fonctions d'application ; la spec 005 les fait passer par le seul tuyau (les
Changements proposés ou appliqués, annulables) et ouvre les routes d'écriture. Ici, la lecture de la
structure (la « carte ») et l'aperçu de la garde sont ouverts.

## Natures de champ (maquette, `NAT`)

| Nature   | Réglages                                                     |
| -------- | ------------------------------------------------------------ |
| `text`   | long (plusieurs lignes), unique                              |
| `date`   | échéance (les routines et l'agenda la lisent)                |
| `money`  | devise (EUR par défaut)                                      |
| `number` | unité (facultative)                                          |
| `choice` | options (une au moins, sans doublon), plusieurs ou une seule |
| `file`   | des références à des Fichiers, avec un rôle                  |
| `link`   | le type visé, dans le même espace ; une ou plusieurs fiches  |

## Critères

| #   | Critère                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une app regroupe des types dans un espace ; un type peut aussi vivre hors app                                                                                                                                                               |
| C2  | Un type a un nom, d'autres noms et des champs ; chaque type a un champ titre qu'on peut renommer mais pas retirer                                                                                                                           |
| C3  | Les champs sont vérifiés : clé unique et stable, nature connue, réglages valides pour la nature (options d'un choix, type visé d'un lien dans le même espace)                                                                               |
| C4  | Changer la nature d'un champ n'est permis qu'entre natures compatibles (texte ↔ choix, nombre ↔ montant) ; le reste demande un nouveau champ                                                                                                |
| C5  | Garde : un nom ou un autre nom déjà pris dans l'espace (accents, majuscules et pluriel ignorés) est refusé avec le type existant                                                                                                            |
| C6  | Garde : un nom proche (une ou deux lettres d'écart) ou des champs presque identiques à un type existant renvoie « proche » avec ce type et la raison ; Trame ne devine pas le sens, c'est le travail de l'IA, qui reçoit tous les noms pris |
| C7  | Devant « proche » : utiliser le type existant (le nom demandé devient un autre nom) ou garder les deux avec une raison, notée                                                                                                               |
| C8  | Sécurité par espace : lire la structure demande d'être membre, la changer demande le rôle modifier ; RLS forcée sur les tables                                                                                                              |
| C9  | La carte d'un espace (`GET /v1/spaces/:id/structure`) donne les apps, les types, leurs champs et tous les noms pris                                                                                                                         |
| C10 | Chaque geste sur la structure est écrit dans le journal, avec avant et après                                                                                                                                                                |
