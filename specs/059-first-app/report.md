# Rapport 059

| N°  | Verdict | Preuve                                                                                                   |
| --- | ------- | -------------------------------------------------------------------------------------------------------- |
| C1  | Réussi  | `accueil.png`                                                                                            |
| C2  | Réussi  | `accueil.png` : quatre exemples, « Demander à Trame », « Copier la phrase »                              |
| C3  | Réussi  | `demandee.png`, `acceptee.png` : vraie IA, l'app « Recherche d'emploi » existe après l'accord            |
| C4  | Réussi  | `nouvelle-app.png`                                                                                       |
| C5  | Réussi  | vraie IA : au troisième film noté, « Veux-tu une app Films ? », rien n'est créé ; test du connecteur     |
| C6  | Réussi  | vraie IA : après « non merci », un quatrième film est noté sans question ; deux notes sans rapport, rien |
| C7  | Réussi  | texte de Réglages › Accès, français et anglais                                                           |
| C8  | Réussi  | `agenda.png`, `entree.png` ; styles relus : il ne reste que des traits gris de séparation                |
| C9  | Réussi  | `accueil-telephone.png`, `accueil-sombre-anglais.png` ; aucun débordement à 1280 et 390 px               |
| C10 | Réussi  | `pnpm check:generic`                                                                                     |

La consigne seule ne suffisait pas : l'IA n'avait rien proposé après trois films. Trame lui rend désormais les notes
qui attendent, au moment où elle en écrit une. L'essai a été fait avec l'IA de Trame, pas avec Claude ni ChatGPT reliés.
