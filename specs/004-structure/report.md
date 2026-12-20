# 004 · Rapport

Preuve : `features/structure/domain.test.ts` (6 tests) et `features/structure/structure.test.ts`
(8 tests sur vraie base Postgres, sous le rôle restreint pour la RLS). Pas d'écran dans cette spec :
l'éditeur de structure de la maquette arrive avec la console (006), les écritures avec le tuyau (005).

| #   | Résultat | Preuve                                                                                                                                                    |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | app « Finances » avec le type « Dépense » ; type « Idée » hors app                                                                                        |
| C2  | ✅       | type sans titre refusé (`field_title_missing`), à la création comme au changement                                                                         |
| C3  | ✅       | clé en double, option en double (accents ignorés), nature inconnue, lien vers un type d'un autre espace : refusés                                         |
| C4  | ✅       | montant → nombre permis ; date → texte refusé (`kind_change_refused`)                                                                                     |
| C5  | ✅       | « depenses » refusé avec « Dépense » et son identifiant (`type_taken`) ; un autre nom déjà pris aussi                                                     |
| C6  | ✅       | « Dépence » proche par le nom, « Achat » aux mêmes champs proche par les champs ; « Bail » à côté de « Bal » libre (noms trop courts) ; aucun sens deviné |
| C7  | ✅       | « Achat » devient un autre nom de « Dépense », puis « achats » est refusé ; garder les deux exige une raison, enregistrée                                 |
| C8  | ✅       | lecteur : lit, n'écrit pas (`forbidden`) ; non-membre : 404 ; RLS : rien de visible hors de ses espaces, insertion directe refusée                        |
| C9  | ✅       | `GET /v1/spaces/:id/structure` : apps, types, champs, noms pris ; `POST …/types/check` répond « taken » sans écrire                                       |
| C10 | ✅       | journal : création d'app, de type, changement (avant / après), autre nom                                                                                  |
