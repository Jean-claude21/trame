# 033 · Filtrer, trier, grouper, résumer

> Branche `033-table-views`, tirée de `staging`. Décision D-035. Retire la règle « Faire les totaux ».

## Pourquoi

Un tableau ne sait aujourd'hui que chercher un mot et trier une colonne. « Les dépenses non payées
de ce mois, par catégorie, avec le total » demande de compter à la main. L'IA, elle, ne sait
compter qu'une collection entière. Et l'écran d'une app lit au plus 500 entrées de tout l'espace :
au-delà, un total est faux sans le dire.

## L'écran, par grille

| Question                      | Réponse                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Répondre à une question avec ses données, puis garder la réponse                                                                            |
| Où ?                          | Le bouton filtre de l'en-tête ouvre une barre : mots, Filtrer, Trier, Grouper, Colonnes ; chaque bouton dit combien de réglages sont actifs |
| Résumés                       | Sous chaque colonne, au pied du tableau : on choisit le calcul là où on lit le chiffre                                                      |
| Garder                        | Un réglage s'applique tout de suite, pour soi ; « Enregistrer dans la vue » le garde pour tous, « Rétablir » l'enlève                       |
| Partager                      | Les réglages non enregistrés vivent dans l'adresse : recharger ou envoyer le lien les garde                                                 |
| Risque                        | Croire qu'on voit tout : un filtre actif se voit toujours, et une lecture incomplète se dit                                                 |
| Téléphone                     | Mêmes réglages, en panneau sous la barre ; pas de menu flottant                                                                             |
| Lecture seule                 | Tout se règle pour soi ; rien ne s'enregistre                                                                                               |

## Critères (écrits avant le code)

| N°  | Critère                       | Réussi si                                                                                                                                                                                                                                         |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Filtrer                       | Des conditions selon le genre du champ (texte, nombre, montant, date, choix, case, lien, fichier, calculé), jointes par « toutes » ou « au moins une », avec des groupes d'un niveau ; une condition incomplète ne filtre rien                    |
| C2  | Trier                         | Jusqu'à trois champs, dans l'ordre ; les vides toujours à la fin ; un clic sur l'en-tête reste possible                                                                                                                                           |
| C3  | Grouper                       | Jusqu'à trois niveaux ; une date par jour, semaine, mois, trimestre ou année ; un choix dans l'ordre de ses options ; un choix multiple range l'entrée dans chacune ; chaque groupe se replie                                                     |
| C4  | Résumer                       | Par colonne : remplies, vides, valeurs différentes, cochées, somme, moyenne, minimum, maximum, selon le genre ; exact au centime ; deux monnaies ne s'additionnent jamais ; chaque groupe a ses résumés                                           |
| C5  | Colonnes                      | On choisit les colonnes et leur ordre ; le nom reste la première                                                                                                                                                                                  |
| C6  | Garder dans la vue            | Les réglages s'enregistrent dans la vue, par collection, en un Changement annulable ; sans vue enregistrée, une vue « Tableau » se crée ; un champ inconnu ou un calcul impossible est refusé à l'écriture ; un champ supprimé ensuite est ignoré |
| C7  | La règle « totaux » disparaît | `rules.sum` retiré du code et de la base ; une collection qui l'avait garde ses totaux, dans une vue ; la vue d'ensemble montre les sommes choisies                                                                                               |
| C8  | L'IA fait pareil              | `find` filtre et trie, `count` filtre, groupe et résume, ou lit une vue enregistrée ; mêmes résultats que l'écran, par le même moteur ; `shape` écrit ces réglages                                                                                |
| C9  | Rien de tronqué en silence    | L'écran lit 5 000 entrées ; au-delà il le dit ; un long tableau s'affiche par tranches                                                                                                                                                            |
| C10 | Collections rangées par app   | Chaque liste de collections les groupe par app ; une cellule de lien montre des noms, pas « 1 lien »                                                                                                                                              |
| C11 | Français, anglais, générique  | Deux langues ; aucune règle ne lit autre chose que des genres de champs                                                                                                                                                                           |
| C12 | Rien ne régresse              | Tous les tests passent ; `pnpm check` est vert                                                                                                                                                                                                    |

## Hors champ

Tableau croisé (B3) : abandonné. Filtrer sur un champ d'une entrée liée, étapes sur n'importe quel choix : spec 034.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Prix au moins 20, et (état neuf ou quantité plus grande que 5) : 5 entrées sur 8, vérifiées à la main (capture 01). Une condition sans valeur ne filtre rien et reste à compléter. Tests par genre de champ |
| C2  | Réussi   | Tri depuis le panneau et depuis l'en-tête (capture 02) ; vides à la fin et trois niveaux : tests                                                                                                            |
| C3  | Réussi   | Mois puis état, un groupe replié (capture 02) ; groupé par lien, avec les noms (capture 05) ; choix multiple et autres durées : tests                                                                       |
| C4  | Réussi   | Somme, moyenne et maximum au pied et dans chaque groupe, comparés à la main ; deux monnaies : test                                                                                                          |
| C5  | Réussi   | Colonne retirée, remise en dernier, ordre suivi ; le nom reste premier                                                                                                                                      |
| C6  | Réussi   | Sans vue, « Tableau » se crée ; un second enregistrement change la vue, « Annuler » rend l'ancienne ; refus et fusion par collection : tests sur vraie base                                                 |
| C7  | Réussi   | Migration essayée sur vraie base, dans une app et seule, avec et sans vue ; la vue d'ensemble montre les calculs choisis                                                                                    |
| C8  | Réussi   | Test du connecteur : `count` groupé sur deux niveaux, `find` filtré et trié, et une vue enregistrée donne le même texte que ses réglages                                                                    |
| C9  | Réussi   | 233 entrées : 200 lignes puis la suite, total juste sur 233. L'avertissement à 5 000 entrées est écrit mais n'a pas été essayé à cette taille                                                               |
| C10 | Réussi   | Noms des liens dans les cellules et les groupes (capture 05). Les listes de collections passent toutes par un seul composant qui les range par app ; il n'a pas été capturé                                 |
| C11 | Réussi   | Captures 03 et 04 en anglais ; `check:strings` et `check:generic` verts                                                                                                                                     |
| C12 | Réussi   | 225 tests sur 43 fichiers, tous passés ; tous les contrôles verts                                                                                                                                           |

Lecture seule : tout se règle, « Enregistrer » n'apparaît pas, ni case ni crayon (captures 03 et 04).

## Trouvé en essayant

- Une condition à peine ajoutée disparaissait, car les réglages incomplets étaient retirés avant
  l'affichage. Le panneau montre maintenant ce qui est tapé, le moteur ne lit que ce qui est complet.
