# 032 · Modifier dans le tableau

> Branche `032-grid`, tirée de `staging`. Décision D-034.

## Pourquoi

Corriger un état ou une date demande d'ouvrir la fiche, de passer en modification, d'enregistrer
et de refermer. Pour vingt entrées, c'est vingt fois. Le tableau montre déjà les valeurs : c'est
là qu'on veut les changer. Et le sélecteur « Dans l'app » de la structure déplace une collection
dès qu'on le touche, sans rien demander.

## L'écran, par grille

| Question                      | Réponse                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Parcourir, corriger une valeur, corriger ou ranger plusieurs entrées d'un coup                                                        |
| Geste le plus fréquent        | Ouvrir une fiche : le nom l'ouvre toujours, d'un clic                                                                                 |
| Deuxième geste                | Changer une valeur : un clic sur la cellule, Entrée ou un clic ailleurs enregistre, Échap abandonne                                   |
| Ce qui ne se modifie pas là   | Une valeur calculée, un fichier, un texte long : la cellule ouvre la fiche                                                            |
| Plusieurs entrées             | Une case par ligne ; la barre d'actions n'apparaît qu'avec une sélection                                                              |
| Risque                        | Changer sans le vouloir : tout est annulable depuis le message ; supprimer plusieurs entrées et déplacer une collection se confirment |
| Téléphone                     | Toucher une ligne ouvre la fiche ; les cases et les actions groupées restent                                                          |
| Lecture seule                 | Ni case ni modification : le tableau se lit et ouvre les fiches                                                                       |

## Critères (écrits avant le code)

| N°  | Critère                        | Réussi si                                                                                                                                                                                                         |
| --- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Modifier une cellule           | Texte, nombre, montant, date, choix, lien : un clic ouvre la saisie sur place ; Entrée ou un clic ailleurs enregistre ce seul champ ; une case à cocher bascule d'un clic ; une valeur inchangée n'écrit rien     |
| C2  | Abandonner, se tromper         | Échap ne change rien ; une valeur refusée par le serveur laisse la saisie ouverte avec ce qui a été tapé et dit pourquoi ; « Annuler » du message rend l'ancienne valeur                                          |
| C3  | Le nom ouvre toujours la fiche | Un clic sur le nom ouvre la fiche ; un crayon au survol, ou F2, le modifie sur place                                                                                                                              |
| C4  | Clavier                        | Les flèches passent d'une cellule à l'autre, Entrée modifie ou ouvre, Espace coche la ligne ; un seul arrêt de tabulation dans le tableau                                                                         |
| C5  | Choisir plusieurs entrées      | Case par ligne, case d'en-tête pour toutes les lignes affichées, Maj+clic pour une suite ; filtrer retire de la sélection ce qui ne s'affiche plus                                                                |
| C6  | Agir sur la sélection          | Donner une même valeur à un champ (ou le vider), déplacer vers une autre collection, supprimer après confirmation ; un seul Changement, une seule annulation ; au-delà de 200, les actions le disent et attendent |
| C7  | Rien de perdu en silence       | Déplacer dit avant quels champs ne suivent pas ; un champ unique n'est pas proposé pour une même valeur ; un champ obligatoire ne se vide pas                                                                     |
| C8  | « Dans l'app » se confirme     | Choisir une app ne fait rien tant qu'on n'a pas confirmé ; Annuler revient à l'app actuelle                                                                                                                       |
| C9  | Téléphone et droits            | Sous 760 px ou au doigt, la ligne ouvre la fiche ; un membre en lecture seule ne voit ni case ni saisie                                                                                                           |
| C10 | Français, anglais, générique   | Textes dans les deux langues avec pluriels ; aucune règle ne lit autre chose que le genre du champ                                                                                                                |
| C11 | Rien ne régresse               | Tous les tests passent ; `pnpm check` est vert                                                                                                                                                                    |

## Hors champ

Tri, filtres, groupes, colonnes et sommes : spec 033. Coller un bloc de cellules : pas prévu.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                                                             |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Réussi   | Navigateur : nombre (42, puis 9,5 par un clic ailleurs), choix, lien, date, case à cocher basculée d'un clic ; montant ouvert puis refermé sans le changer : aucun Changement écrit                                |
| C2  | Réussi   | « abc » dans un nombre : la saisie reste ouverte et le message dit pourquoi (capture 01) ; Échap rend la valeur ; « Annuler » essayé sur chaque action groupée                                                     |
| C3  | Réussi   | Le nom ouvre la fiche ; le crayon et F2 ouvrent la saisie du nom                                                                                                                                                   |
| C4  | Réussi   | Flèches, Espace, Entrée et retour sur la cellule après l'enregistrement ; un seul arrêt de tabulation compté                                                                                                       |
| C5  | Réussi   | Case d'en-tête, Maj+clic sur quatre lignes, filtre qui passe la sélection de 2 à 1                                                                                                                                 |
| C6  | Réussi   | Même valeur, déplacement et suppression, chacun annulé d'un seul geste (capture 02). À 203 entrées, les actions disent la limite et attendent ; à 200, elles reviennent, et la suppression fait un seul Changement |
| C7  | Réussi   | « Ne suivent pas : État, Prix, Le, Quantité » avant le déplacement ; champ unique absent de la liste ; « Vider » éteint sur un champ obligatoire                                                                   |
| C8  | Réussi   | Rien ne bouge avant « Déplacer » ; Annuler revient (capture 03). L'ancienne adresse de la collection mène à sa place dans l'app                                                                                    |
| C9  | Réussi   | À 375 px, la ligne ouvre la fiche et la barre tient en deux rangées ; en lecture seule, ni case ni crayon                                                                                                          |
| C10 | Réussi   | Capture 04 en anglais ; `check-strings` et `check-generic` verts                                                                                                                                                   |
| C11 | Réussi   | Tous les tests passent ; quatre fichiers avaient dépassé leur délai de préparation quand deux moitiés tournaient ensemble, et passent relancés seuls ; contrôles verts                                             |

## Trouvé en essayant

- Modifier une entrée changeait sa place : des entrées écrites ensemble ont la même date de
  création, et rien ne les départageait. Toutes les listes ont maintenant un ordre stable, avec un test.
- Une collection déplacée dans une app répondait « Espace introuvable » à son ancienne adresse.
- Une lettre dans un champ nombre effaçait la valeur sans le dire ; le serveur la refuse maintenant.
