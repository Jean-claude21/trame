# 098 — Rapport

| Critère                                   | Résultat | Preuve                                                               |
| ----------------------------------------- | -------- | -------------------------------------------------------------------- |
| C1 dates                                  | réussi   | `features/entries/meant.test.ts`, 13 écritures comprises, 7 refusées |
| C2 montants et nombres                    | réussi   | même fichier                                                         |
| C3 case et choix                          | réussi   | même fichier                                                         |
| C4 refus qui dit l'écriture attendue      | réussi   | `entries.test.ts`                                                    |
| C5 plus d'outil absent nommé en appel     | réussi   | `aloud.test.ts`, `assistant.test.ts`                                 |
| C6 trace sans contenu                     | réussi   | `aloud.test.ts`, et une ligne lue pendant un vrai appel              |
| C7 même chemin partout                    | réussi   | la lecture est dans `mergeValues`, seul chemin d'écriture            |
| C8 vrais appels, compte neuf, base locale | réussi   | trois appels parlés, voir plus bas                                   |

Vrais appels du 30/12/2026, avec une voix enregistrée et la vraie IA vocale :

- « Ajoute une dépense : douze euros de taxi, hier à vingt heures » : dépense écrite, deux essais sur deux.
  Au premier, une écriture refusée (`invalid_change`), reprise seule par la voix dans la même phrase.
- « Rappelle-moi le dentiste jeudi prochain à quinze heures » : fiche et rappel créés.
- « Crée-moi une collection pour suivre mes lectures… », puis « Oui, vas-y, crée-la » : proposée, puis créée.

Trouvé en route et corrigé : après le « oui » dit à voix haute, la carte affichait encore « en attente d'accord ».

Limite : une date dont l'ordre jour et mois ne peut pas être connu (`03/04/2026`) reste refusée, exprès.
