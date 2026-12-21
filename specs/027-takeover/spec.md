# 027 · Export sans perte et reprise de données par l'IA

Demande de l'auteur (21/12/2026) : « il faut que l'IA puisse aller lire tout… proposer une structure
de reprise… il n'y a pas de règles à mettre », et retirer l'import actuel s'il ne suit pas cela
(D-028).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | L'import à règles de la 020 n'existe plus nulle part (code, écran, textes) ; la documentation dit qu'il est remplacé                                          |
| C2  | Réglages › « Reprendre des données » : déposer des fichiers ou un `.zip` ; le `.zip` est ouvert, chaque fichier devient un fichier de l'espace, chemin gardé  |
| C3  | Le dépôt passe par le tuyau unique (Changements annulables) ; un fichier déjà là est dit, pas doublé ; un `.zip` illisible, vide ou trop lourd est refusé     |
| C4  | Après le dépôt, l'écran dit quoi demander à son IA, avec la phrase à copier                                                                                   |
| C5  | Par MCP, l'IA voit qu'il y a des fichiers non rangés, les liste avec leurs ids et lit chacun en entier                                                        |
| C6  | Les consignes du connecteur disent la méthode : tout lire d'abord, proposer la structure, attendre l'accord, écrire avec la provenance « lu dans »            |
| C7  | L'export est sans perte : `trame.json` (structure, vues, compétences, routines, valeurs brutes, provenance), compétences en `SKILL.md`, case à cocher en mots |
| C8  | Tests sur vraie base ; `pnpm check` vert ; FR et EN ; D-028 ; capture                                                                                         |
| G   | Généricité : aucun format d'outil ni règle de conversion dans le code                                                                                         |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                                                                 |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `features/import` et `ImportJarvis.tsx` retirés (commit de la 021) ; recherche « jarvis » et « import_ » dans le code : rien hors de la reprise ; D9 et D-020 renvoient à D-028                                                        |
| C2  | réussi   | Essai dans la console : un `.zip` (CSV dans un dossier, Markdown, texte, plus un fichier système `__MACOSX`) → 3 fichiers déposés, noms « carnet › contacts.csv »… ; capture `01`                                                      |
| C3  | réussi   | `file.add` par lots de 200 avec « Reprise de données » dans l'historique ; doublon : second dépôt du même `.zip` → « 3 étaient déjà là », aucun Changement ; refus `.zip` illisible, vide, plus de 500 Mo (code, non essayé à l'écran) |
| C4  | réussi   | Capture `01` : « À ton IA maintenant… », phrase « Lis tous mes fichiers non rangés dans Trame… » et « Copier »                                                                                                                         |
| C5  | réussi   | `connector.test.ts` : la carte annonce les fichiers non rangés ; `find {files:"unfiled"}` donne nom, type, taille, id ; `show {file}` lit le CSV ; rangé, il quitte la liste                                                           |
| C6  | réussi   | Consignes du connecteur (`domain.ts`) : la méthode en une phrase, sans règle de forme                                                                                                                                                  |
| C7  | réussi   | `data.test.ts` : `trame.json` garde les genres de champs, `true`, le montant brut, la provenance, la place du fichier ; `Compétences/Relance.SKILL.md` ; « Caution versée : oui »                                                      |
| C8  | réussi   | Suite complète verte, `pnpm check` vert, textes FR et EN, D-028                                                                                                                                                                        |
| G   | réussi   | « No use case in code. » ; le code ne lit aucun format : il dépose, l'IA lit                                                                                                                                                           |

Trouvé en route et corrigé : en français 0 compte comme singulier, et le texte singulier disait
« 1 fichier » en dur ; le second dépôt du même `.zip` affichait donc « 1 fichier déposé » alors que
rien n'était créé. Les textes prennent maintenant le nombre réel, et la ligne disparaît quand rien
de nouveau n'arrive (second dépôt : « 3 étaient déjà là », aucun Changement).

Non fait, et pourquoi : l'essai avec une vraie IA branchée par MCP sur ce poste. Le connecteur est
testé geste par geste (C5) ; l'essai réel se fera à la bascule, avec le vrai export de Jarvis
(ses accès de production ne sont pas sur ce poste).
