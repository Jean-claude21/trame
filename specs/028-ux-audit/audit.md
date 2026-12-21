# 028 · Audit d'ergonomie de la console

Demandé le 21/12/2026. Grille et personnes écrites avant de regarder les écrans. Données de
l'espace local : 8 apps, 13 collections, 32 entrées, 4 notes en attente, 2 routines,
2 compétences, 1 IA branchée.

## Personnes types

| #   | Personne                                          | Ce qu'elle veut en ouvrant Trame                                       |
| --- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| P1  | Camille, utilisation perso, sur téléphone surtout | noter vite, voir sa journée, vérifier ce que l'IA a rangé              |
| P2  | Karim, organisé, 15 collections, sur ordinateur   | des vues précises, un agenda lisible, des routines qui tournent seules |
| P3  | Awa, découvre l'outil                             | comprendre où brancher son IA, où sont les agents, si c'est branché    |

## Grille (chaque écran, ordinateur et téléphone)

| #   | Critère             | Réussi si                                                         |
| --- | ------------------- | ----------------------------------------------------------------- |
| G1  | Rôle clair          | on dit en 5 secondes à quoi sert l'écran                          |
| G2  | État visible        | ce qui est branché, en attente, actif se voit sans chercher       |
| G3  | Trouver l'action    | l'action principale est visible, au bon endroit                   |
| G4  | Tenir à 20 éléments | l'écran reste lisible avec beaucoup de collections, vues, sources |
| G5  | Marges              | rien ne touche le bord ; largeur de lecture bornée et centrée     |
| G6  | Téléphone           | utilisable au pouce, rien ne déborde, cibles de 44 px             |
| G7  | Traçabilité         | on retrouve d'où vient une donnée (note d'origine, IA, agent)     |
| G8  | Cohérence           | mêmes gestes, mêmes mots d'un écran à l'autre                     |

## Notes par écran (✓ réussi, ✗ échoué, · sans objet)

Captures : `captures/dNN` sur ordinateur (1280 × 800), `captures/tNN` sur téléphone (375 × 812).
Marges mesurées par script (distance du texte au bord de la zone de contenu).

| Écran                       | G1  | G2  | G3  | G4  | G5  | G6  | G7  | G8  | Constats                                                                                                                                                                                                                          |
| --------------------------- | --- | --- | --- | --- | --- | --- | --- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accueil                     | ✓   | ✗   | ✓   | ✓   | ✓   | ✓   | ·   | ✓   | rien ne dit quelles IA, routines, agents sont actifs                                                                                                                                                                              |
| Agenda                      | ✓   | ✓   | ✓   | ✗   | ✗   | ✗   | ·   | ✓   | 12 sources sur 2 lignes (4 sur téléphone) ; la grille part de 0 h, la journée commence hors écran ; colonne des heures collée au bord ; sur téléphone la vue Jour s'ouvre sur 14 h, sans les rendez-vous du matin                 |
| Vues (tout l'espace)        | ✗   | ✓   | ✗   | ✗   | ✗   | ✗   | ·   | ✓   | titres de collection à 0 px du bord, « Ajouter » à 0 px ; 13 collections empilées ; aucun choix de collection en tête                                                                                                             |
| Fiche de vue                | ✓   | ✓   | ✗   | ✗   | ✓   | ·   | ·   | ✗   | toutes les collections cochées par défaut ; choisir une seule collection demande de décocher les 12 autres ; « seulement » en minuscule à côté de « Seulement »                                                                   |
| App (plusieurs collections) | ✓   | ✓   | ✓   | ✓   | ✗   | ✗   | ·   | ✗   | mêmes bords à 0 px que Vues ; case à cocher non cochée : « non » ici, « — » ailleurs                                                                                                                                              |
| Collection + fiche          | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✗   | ✗   | une entrée rangée par l'IA ne dit ni qui l'a créée, ni la note d'origine ; barre d'outils réduite à des icônes quand la fiche est ouverte                                                                                         |
| Notes                       | ✓   | ✗   | ✗   | ✓   | ✓   | ✓   | ✗   | ✓   | rien ne distingue une note en attente d'une note traitée ; pas d'action « demander à mon IA de ranger »                                                                                                                           |
| Fichiers                    | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | correct                                                                                                                                                                                                                           |
| Compétences                 | ✓   | ✗   | ✓   | ✓   | ✓   | ✓   | ✗   | ✓   | on ne voit pas quelles routines ou quels agents utilisent la compétence                                                                                                                                                           |
| Historique                  | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✓   | ✗   | verbes mélangés : « crée la routine » mais « créer la compétence », « vérifier des valeurs »                                                                                                                                      |
| Réglages                    | ✗   | ✗   | ✗   | ✗   | ✓   | ✓   | ·   | ✗   | une seule page de 1 220 px ; colonne de 435 px, moitié droite vide ; deux barres de défilement ; IA et agents mélangés, sans titre de bloc ; texte faux « Les heures sont pleines » (les routines vont à la minute depuis la 025) |
| Structure                   | ✓   | ✓   | ✓   | ✓   | ✓   | ·   | ·   | ✓   | correct                                                                                                                                                                                                                           |
| Nouvelle app                | ✓   | ·   | ✓   | ✓   | ✓   | ·   | ·   | ✓   | correct                                                                                                                                                                                                                           |

## Ce que vivent les personnes types

| Personne                  | Où elle bloque                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 Camille (téléphone)    | l'agenda du jour s'ouvre sur l'après-midi vide ; dans Vues, le texte touche les bords                                                                         |
| P2 Karim (15 collections) | sources de l'agenda illisibles ; impossible de faire vite une vue d'une seule collection ; Réglages interminables                                             |
| P3 Awa (découvre)         | ne sait pas si son IA est branchée (rien sur l'Accueil) ; ne trouve pas les agents (un bouton au fond des Réglages) ; ne comprend pas ce que devient une note |
