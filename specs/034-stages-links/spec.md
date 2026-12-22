# 034 · Étapes sur tout choix, filtrer par ce qui est lié

> Branche `034-stages-links`, tirée de `staging`. Décision D-036. Retire la règle « Suivre les
> étapes » et la vue « Par échéance ».

## Pourquoi

Les colonnes d'étapes se cachent derrière une règle de la collection, et suivent toujours le premier
champ à choix : impossible de voir les mêmes entrées par priorité, puis par responsable. « Les pièces
des chantiers en cours » demande de lire l'état du chantier lié : aucun filtre ne le fait. Et deux
vues montrent les dates en liste : « Par échéance » et la liste du calendrier, coupée au mois.

## L'écran, par grille

| Question                      | Réponse                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Voir où en sont ses entrées, dans la dimension qui l'intéresse ; retrouver ce qui dépend d'une autre entrée ; voir ce qui vient |
| Où ?                          | Le tableau en étapes a « Étapes par » dans sa barre ; les champs d'une entrée liée sont dans la liste des champs du filtre      |
| Faire avancer                 | On fait glisser une carte vers une étape ; au clavier et au doigt, la fiche suffit                                              |
| Risque                        | Perdre une vue existante : chaque règle et chaque vue « Par échéance » est convertie, son nom gardé                             |
| Téléphone                     | Colonnes à faire défiler ; mêmes réglages en panneau                                                                            |
| Lecture seule                 | Rien ne se déplace, tout se règle pour soi                                                                                      |

## Critères (écrits avant le code)

| N°  | Critère                      | Réussi si                                                                                                                                                                                                                       |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Étapes sur tout choix        | Une collection avec un champ à choix simple peut se voir en étapes, sans règle ; « Étapes par » choisit le champ ; il se garde dans la vue ; un champ qui n'est pas un choix simple est refusé ; sans réglage, le premier choix |
| C2  | Plusieurs collections        | Chaque collection qui a un choix a ses colonnes, sous son nom                                                                                                                                                                   |
| C3  | Faire avancer                | Glisser une carte change ce seul champ, en un Changement annulable ; « Ajouter » dans une colonne part de cette étape                                                                                                           |
| C4  | La règle disparaît           | `rules` retiré du code, de la base et de l'IA ; une vue en étapes d'avant montre les mêmes collections par le même champ ; la vue d'ensemble garde son découpage par étape                                                      |
| C5  | Filtrer par une entrée liée  | Une condition peut lire un champ de l'entrée liée ; avec plusieurs liées, une suffit ; « n'est pas » veut dire qu'aucune ne l'est ; les champs calculés de l'entrée liée comptent                                               |
| C6  | L'IA fait pareil             | `find`, `count` et `shape` acceptent `lien.champ` et `stage` ; mêmes résultats que l'écran ; une collection que l'accès ne lit pas ne se devine pas par un filtre                                                               |
| C7  | Une seule liste de dates     | La liste du calendrier part du jour choisi et ne s'arrête pas au mois ; chaque entrée y dit dans combien de temps ; ce qui tombe dans 30 jours et porte une échéance ressort                                                    |
| C8  | « Par échéance » convertie   | Chaque vue devient un calendrier qui s'ouvre en liste, même nom, même filtre ; une vue calendrier peut fixer comment elle s'ouvre                                                                                               |
| C9  | L'export est complet         | `trame.json` contient les réglages de chaque vue                                                                                                                                                                                |
| C10 | Français, anglais, générique | Deux langues ; aucune règle ne lit autre chose que des genres de champs                                                                                                                                                         |
| C11 | Rien ne régresse             | Tous les tests passent ; `pnpm check` est vert                                                                                                                                                                                  |

## Hors champ

Trier ou grouper par un champ d'une entrée liée, et suivre deux liens de suite : pas prévus.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                                                   |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | « Étapes par » passe d'un choix à l'autre et s'enregistre dans la vue (captures 01 et 03) ; choix multiple refusé : test sur vraie base                                                                  |
| C2  | Réussi   | Deux collections, deux tableaux d'étapes, chacun sous son nom (capture 02)                                                                                                                               |
| C3  | Réussi   | Carte glissée de « neuf » à « en cours », un Changement avec « Annuler » ; « Ajouter » sous « Ada » ouvre la fiche avec « Ada ». Le glisser a été joué par des évènements du navigateur, pas à la souris |
| C4  | Réussi   | Migration essayée sur vraie base (vue d'une app, vue de tout l'espace) et sur la base de travail                                                                                                         |
| C5  | Réussi   | Outils dont la pièce est « en cours » : 2 sur 3 ; « n'est pas » garde le troisième, sans pièce ; un champ calculé de la pièce filtre aussi (capture 04)                                                  |
| C6  | Réussi   | Test du connecteur : même compte que le moteur ; refus quand la collection liée n'est pas lisible                                                                                                        |
| C7  | Réussi   | Liste sans fin de mois, délai en tête de chaque jour, échéances sous 30 jours en orange (capture 05). Les dates d'avant sont repliées derrière un bouton en haut                                         |
| C8  | Réussi   | Test de migration : même nom, même filtre, liste ; réglage « S'ouvre en » (capture 06). Changer de mode à l'écran ne touche ni la vue ni l'habitude de l'appareil                                        |
| C9  | Réussi   | Test de l'export : les réglages d'une vue sont dans `trame.json`                                                                                                                                         |
| C10 | Réussi   | Téléphone en anglais, sans débordement (capture 07) ; `check:strings` et `check:generic` verts                                                                                                           |
| C11 | Réussi   | 228 tests sur 43 fichiers ; tous les contrôles verts                                                                                                                                                     |

## Trouvé en essayant

- L'export dit « sans perte » oubliait les réglages de vue de la spec 033 : corrigé (C9).
- Une étape sans entrée montrait un petit trait dans la vue d'ensemble : elle n'en montre plus.
- Dans la liste, le calendrier de la personne et les routines couvrent 60 jours, limite de leur
  lecture ; les entrées n'ont pas de limite.
