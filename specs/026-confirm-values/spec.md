# 026 · Confirmer ou corriger une valeur

Une IA ou un agent remplit des valeurs lues dans un fichier ou déduites. La personne doit voir ce qui
n'est pas encore vérifié, dire « c'est juste » ou corriger, sans perdre d'où vient la valeur (D-027).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `entry.confirm` rend confirmées des valeurs lues ou déduites, source et phrase gardées ; refusé s'il n'y a rien à vérifier               |
| C2  | Confirmer et corriger sont des Changements annulables ; corriger rend la valeur « dite »                                                 |
| C3  | La fiche d'une entrée montre chaque valeur à vérifier avec sa source et la phrase lue, « C'est juste », « Corriger », « Tout est juste » |
| C4  | Une vue garde, au choix, les entrées avec une valeur à vérifier                                                                          |
| C5  | Par le connecteur, l'IA confirme avec les mots de la personne ; un agent ne confirme jamais                                              |
| C6  | Tests sur vraie base ; `pnpm check` vert ; FR et EN ; D-027 ; captures                                                                   |
| G   | Généricité : la vérification lit l'origine de chaque valeur, quel que soit le champ ou la collection                                     |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                  |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `confirm.test.ts` (vraie base) : date lue confirmée avec `from` et `quote` gardés, la valeur déduite reste déduite ; valeur dite seule → 400 `nothing_to_confirm`                       |
| C2  | réussi   | `confirm.test.ts` : l'annulation rend « lu » ; une correction rend « dit » ; à l'écran, l'historique de l'entrée compte création, vérification, correction (3)                          |
| C3  | réussi   | Captures `01` (2 valeurs à vérifier : séance lue dans `invitation-club.pdf` avec la phrase, avis déduit), `02` (séance vérifiée, « Annuler » proposé), `03` (avis corrigé, en Markdown) |
| C4  | réussi   | `confirm.test.ts` : vue « À vérifier » avec `filter: {unsure: true}` ; filtre côté console dans `keptBy` ; case dans la fiche de vue                                                    |
| C5  | réussi   | `entry.confirm` dans `remember` (description et droits par app) ; `agents.test.ts` : un agent reçoit « only a person confirms values »                                                  |
| C6  | réussi   | Tests verts ; `pnpm check` vert ; clés FR et EN (dont l'écran MCP « vérifié ») ; D-027                                                                                                  |
| G   | réussi   | « No use case in code. »                                                                                                                                                                |

Trouvé en route et corrigé : dans la fiche (étroite), valeur et source se tassaient à côté des boutons ;
les boutons passent sous la valeur.
