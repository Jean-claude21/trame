# 028 · Audit d'usage et corrections

Audit : `audit.md` (13 écrans, 3 personnes types, grille G1–G8, captures `dNN` ordinateur et `tNN`
téléphone). Corrections validées par l'auteur le 21/12/2026. Décision D-029.

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                  | Résultat                            | Preuve                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------- |
| C1  | Plus de texte faux : routines « à la minute », verbes de l'historique au même temps, « Seulement » partout, case jamais cochée = « non » | réussi                              | `a05`, table Lectures   |
| C2  | Aucun texte à moins de 8 px du bord de la zone de contenu sur Vues et App, à 375 px                                                      | réussi : 0 élément (avant : 2 et 4) | script de mesure, `a09` |
| C3  | Réglages en onglets, l'onglet dans l'adresse, IA et agents séparés et titrés                                                             | réussi                              | `a04`, `a05`, `a10`     |
| C4  | L'Accueil dit les IA branchées, les routines et agents actifs ; chaque élément ouvre son onglet                                          | réussi                              | `a01`                   |
| C5  | Montrer une seule collection en un geste ; une vue « une seule » sans rien décocher                                                      | réussi                              | `a02`, `a03`            |
| C6  | Sources de l'agenda en une liste groupée par app, « Tout montrer / Tout cacher » ; la grille montre le premier événement du jour         | réussi                              | `a06`, `a11`            |
| C7  | Une entrée rangée montre sa note d'origine, qui l'a rangée, quand, ce qui a été dit ; la collection des notes dit ce qu'elle est         | réussi                              | `a07`                   |
| C8  | Une compétence dit quelles routines la suivent                                                                                           | réussi                              | `a08`                   |
| G   | `pnpm check` vert, 186 tests verts sur une vraie base                                                                                    | réussi                              | sortie locale           |
