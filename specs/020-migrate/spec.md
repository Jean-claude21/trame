# 020 · Reprendre ses données de Jarvis

Décision D9 : les données de Jarvis passent dans Trame par l'export Markdown qui existe déjà dans
Jarvis (le `.zip` « Exporter » d'un espace). Plutôt qu'un script que seul l'auteur peut lancer contre
la base, l'import est une ligne des réglages de l'espace : la personne y dépose le `.zip`, voit ce qui
va être créé, puis confirme. Tout passe par le tuyau unique (des Changements visibles dans
l'historique), au nom de la personne, avec ses droits.

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Réglages › Données : une ligne « Importer depuis Jarvis » à côté de l'export ; on choisit un `.zip` ; seuls ceux qui peuvent modifier l'espace la voient                                                                                                                       |
| C2  | Avant d'écrire : un aperçu dit l'app qui sera créée, chaque type avec son nombre de fiches et ses champs, le nombre de notes, de liens et de fichiers ; « Importer » ou « Annuler »                                                                                            |
| C3  | Chaque genre de Jarvis devient un type d'une app « Jarvis » ; un genre « note » devient une note ; le titre, le texte et chaque champ de l'en-tête sont repris, avec le bon genre de champ (date, nombre, choix, texte court ou long) ; l'origine (dit, lu, déduit) est gardée |
| C4  | Les liens de la section « Liens » deviennent des champs lien vers le bon type ; un lien qu'un champ ne peut pas porter (vers ou depuis une note) reste écrit dans le texte                                                                                                     |
| C5  | Le fichier joint à une fiche est déposé comme un fichier de l'espace (Drive de la personne ou dossier local en développement) et rattaché à sa fiche ; un fichier qui ne peut pas l'être est dit dans le rapport, la fiche est importée quand même                             |
| C6  | Un nom de type déjà pris dans l'espace devient « … (Jarvis) » ; un nom proche est gardé avec sa raison ; rien d'existant n'est modifié                                                                                                                                         |
| C7  | L'import écrit par lots de Changements (200 opérations au plus), nommés « Import depuis Jarvis », chacun dans l'historique et annulable ; le rapport final donne les nombres et les Changements                                                                                |
| C8  | Un `.zip` illisible, vide, sans fiche Jarvis ou trop lourd est refusé avec un message clair, sans rien écrire                                                                                                                                                                  |
| C9  | Tests sur vraie base avec un export au format exact de Jarvis : types et champs déduits, valeurs, notes, liens, fichier, renommage, refus ; isolation (un lecteur ne peut pas importer)                                                                                        |
| C10 | FR et EN ; `pnpm check` vert ; décision écrite (D-020)                                                                                                                                                                                                                         |

## Rapport

Vérifié le 2026-12-21 : suite complète sur vraie base (28 fichiers, 164 tests), `pnpm check` vert,
parcours complet dans la console locale (compte de démonstration), puis import défait lot par lot.

| #   | Résultat                                                                                                                                                                                                                                                                                                                       | Preuve                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| C1  | ✅ ligne « Importer depuis Jarvis » juste après « Exporter tout », visible seulement avec le droit de modifier ; elle vise l'espace ouvert                                                                                                                                                                                     | `proofs/01`, `ImportJarvis.tsx`               |
| C2  | ✅ aperçu : app, chaque type avec son nombre de fiches et ses champs (genre entre parenthèses), notes, liens repris, liens gardés dans le texte, fichiers ; « Importer » / « Annuler » ; l'aperçu n'écrit rien (test)                                                                                                          | `proofs/01`, test « shows what will be made » |
| C3  | ✅ types d'une app « Jarvis », notes restées notes, champs déduits (date, nombre, choix oui/non, choix multiple, choix de mots, texte), provenance « Lu dans Jarvis »                                                                                                                                                          | `proofs/03`, `proofs/04`, tests               |
| C4  | ✅ trois liens repris en champs lien (un champ par rôle et type visé) ; le lien vers une note écrit dans le texte (« Liens : … »)                                                                                                                                                                                              | `proofs/03`, `proofs/04`, tests               |
| C5  | ✅ le PDF joint est déposé (dossier local › Trame › Jarvis) et rattaché à sa fiche ; un fichier non déposable est listé dans le rapport, sa fiche importée                                                                                                                                                                     | `proofs/04`, test                             |
| C6  | ✅ « Document » déjà pris → « Document (Jarvis) » ; un second import → « Jarvis 2 », « Personne (Jarvis 2) » ; le type existant n'est pas touché                                                                                                                                                                               | `proofs/01`, tests                            |
| C7  | ✅ cinq lots « Import depuis Jarvis · lot N » dans l'historique, chacun annulable ; si un lot échoue, ceux déjà écrits sont annulés du plus récent au plus ancien                                                                                                                                                              | `proofs/05`, tests                            |
| C8  | ✅ refus sans rien écrire : pas un zip (`import_unreadable`), vide, sans fiche Jarvis (`import_not_jarvis`), plus de 200 Mo (`import_too_large`)                                                                                                                                                                               | tests                                         |
| C9  | ✅ 10 tests, dont un export écrit par Jarvis lui-même : son code (`importMarkdown` puis `exportMarkdown`) lancé sur une copie locale de son schéma ; ses 10 fichiers sont gardés tels quels dans `fixtures/jarvis-export` et importés en entier (10 fiches, 3 liens) ; une personne qui ne peut que proposer est refusée (403) | `import.test.ts`                              |
| C10 | ✅ FR et EN (`proofs/06`) ; `pnpm check` vert ; D-020 écrite, D9 mise à jour                                                                                                                                                                                                                                                   | `docs/DECISIONS.md`                           |

Corrigé pendant la vérification : un jour impossible (`2026-02-30`) aurait fait échouer l'import au
milieu, il devient du texte ; une fiche sans titre reçoit « Sans titre » ; une erreur au milieu
annule maintenant ce que l'import a déjà écrit ; « 1 fiches » → « 1 fiche » ; les liens gardés dans
le texte s'écrivent « Liens : » au lieu d'un titre Markdown brut.

Non fait, et pourquoi : l'essai sur les vraies données de Jarvis. La branche `dev` de Jarvis est vide
(aucune table) et les accès à sa production ne sont pas sur ce poste ; D9 réserve ce passage à la
bascule. Pour la faire : dans Jarvis, « Exporter » l'espace, puis dans Trame, Réglages › Importer
depuis Jarvis, lire l'aperçu et confirmer.
