# 035 · Des données justes, et qu'on peut emporter

> Branche `035-data-quality`, tirée de `staging`. Décision D-037.

## Pourquoi

Le moteur sait déjà qu'un champ est obligatoire ou unique, mais seule l'IA peut le régler : la
console ne montre rien. Rien ne donne une valeur de départ, rien n'arrête un montant absurde. Une
collection ne dit pas à quoi elle sert, alors que l'IA s'appuie sur cette phrase. Un tableau filtré ne
sort pas de Trame. Et un PDF, un son ou une vidéo ne s'ouvrent pas sur place.

## L'écran, par grille

| Question                      | Réponse                                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Que vient faire la personne ? | Régler un champ une fois, pour que chaque saisie soit bonne ; dire à quoi sert une collection ; emporter ce qu'elle voit ; regarder un document sans quitter Trame |
| Où ?                          | Dans le menu du champ, sous « Saisie » ; en tête de la structure pour la collection ; dans la barre du tableau pour l'export ; dans la fiche du fichier            |
| Erreurs                       | Un refus nomme le champ et la limite ; un champ devenu obligatoire dit combien d'entrées n'ont pas de valeur, sans les bloquer                                     |
| Risque                        | Rendre unique un champ qui a déjà des doublons : refusé, avec la valeur en double                                                                                  |
| Téléphone                     | Mêmes réglages, l'un sous l'autre ; un PDF que le téléphone ne sait pas montrer garde « Ouvrir »                                                                   |
| Lecture seule                 | Tout se lit et s'exporte, rien ne se règle                                                                                                                         |

## Critères (écrits avant le code)

| N°  | Critère                      | Réussi si                                                                                                                                                                 |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Obligatoire                  | Se règle dans la console pour tout champ qu'on écrit ; une nouvelle entrée sans valeur est refusée en nommant le champ ; les anciennes restent modifiables                |
| C2  | Sans doublon                 | Se règle pour un texte court ; activé sur des doublons, il est refusé en montrant la valeur                                                                               |
| C3  | Valeur de départ             | Texte, nombre, montant, choix, case, date du jour ; pré-remplie dans le formulaire, et posée par le serveur quand l'IA ne dit rien ; une valeur effacée exprès reste vide |
| C4  | Bornes                       | Au moins, au plus, pour un nombre ou un montant ; hors bornes, refusé avec la limite ; une ancienne valeur hors bornes ne bloque pas le reste de l'entrée                 |
| C5  | Réglages gardés              | Changer un champ dans la console ne perd aucun de ses réglages ; devise et « plusieurs valeurs » se choisissent                                                           |
| C6  | La collection se présente    | Nom, autres noms et description se modifient dans la console, en un Changement annulable ; l'IA les lit                                                                   |
| C7  | Export du tableau            | Un fichier CSV avec les lignes filtrées, dans l'ordre et les colonnes de l'écran, qui s'ouvre droit dans un tableur ; aucun texte ne peut s'y exécuter comme formule      |
| C8  | Aperçus                      | PDF, son et vidéo s'ouvrent dans la fiche ; on peut avancer dans une vidéo ; rien d'autre ne peut s'exécuter                                                              |
| C9  | L'IA fait pareil             | Les nouveaux réglages passent par `shape`, se lisent dans la carte, et un refus dit pourquoi                                                                              |
| C10 | Français, anglais, générique | Deux langues ; aucune règle ne vise un usage                                                                                                                              |
| C11 | Rien ne régresse             | Tous les tests passent ; `pnpm check` est vert                                                                                                                            |

## Hors champ

Import CSV : abandonné, l'IA lit le fichier. Aperçu des documents Word et Excel : le navigateur ne sait pas
les montrer, ils s'ouvrent dans le Drive.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Console : « Atelier de » rendu obligatoire, l'écran annonce les 8 entrées sans valeur ; refus « Il manque « Atelier de » » ; test : une ancienne entrée se renomme encore |
| C2  | Réussi   | `quality.test.ts` : refus tant que « Same » et « same » coexistent, accepté après nettoyage ; case à cocher dans la console                                               |
| C3  | Réussi   | Formulaire pré-rempli à 5,00 ; vidé, il reste vide ; posé par le serveur dans les tests (montant, date, choix, case)                                                      |
| C4  | Réussi   | 120 refusé : « « Prix » va de 1 à 90. » ; ancienne valeur 50 hors bornes : l'entrée reste modifiable                                                                      |
| C5  | Réussi   | `fieldDraft.test.tsx` : 10 champs, tous réglages compris, ressortent identiques de l'éditeur                                                                              |
| C6  | Réussi   | « Pièces » décrite et surnommée dans la console ; test : un Changement, annulé d'un geste                                                                                 |
| C7  | Réussi   | CSV lu octet par octet : filtre, groupes et colonnes de l'écran, marque UTF-8, virgule décimale en français ; `=1+1` sort en texte                                        |
| C8  | Réussi   | PDF, vidéo (avance à 4 s sur 6) et son lus dans la fiche ; `Range` testé ; bac à sable gardé sauf pour le PDF, que le lecteur du navigateur refuse sinon                  |
| C9  | Réussi   | `connector.test.ts` : règle créée par `shape`, lue dans la carte, refus avec la limite                                                                                    |
| C10 | Réussi   | Téléphone en anglais sans débordement ; `check:strings` et `check:generic` verts                                                                                          |
| C11 | Réussi   | Suite complète et contrôles verts                                                                                                                                         |

Défauts trouvés et corrigés en route :

1. Modifier un champ dans la console effaçait sans le dire « sans doublon », « plusieurs valeurs » et la
   devise. C'est le vrai gain de C5.
2. Un refus s'affichait avec une coche verte. Il a maintenant son propre signe.
3. Le premier export suivait le tri, pas les groupes de l'écran.

Non vérifié : l'ouverture du CSV dans un vrai tableur, et l'aperçu PDF sur un vrai téléphone (le code
montre le nom du fichier quand le navigateur n'a pas de lecteur).
