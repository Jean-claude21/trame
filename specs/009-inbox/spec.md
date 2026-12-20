# 009 · La boîte de réception

Branche `009-inbox`. Critères écrits avant les tests. Une note est une entrée sans type : ce que la
personne a dit ou envoyé tel quel. La ranger en fait une entrée typée, sur place (même identité,
historique gardé), par un Changement annulable. « Vide mon inbox » est un geste de l'IA : il arrive
avec le connecteur (012), qui utilisera la même opération en un seul lot.

## Critères

| #   | Critère                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | `note.file` range une note dans un type : même identité, historique de la note gardé, valeurs vérifiées comme à la création (titre exigé)        |
| C2  | Annuler le rangement rend la note telle qu'elle était ; ranger une entrée déjà typée est refusé                                                  |
| C3  | Un même Changement peut créer un type puis y ranger une note (`typeOp`) ; qui peut proposer propose, et la note reste une note jusqu'à l'accord  |
| C4  | Écran Notes : chaque note montre son texte et sa date ; « Ranger moi-même » (app · type, titre pré-rempli, montant si le type en a) et « Jeter » |
| C5  | La fiche d'une note propose aussi « Ranger » ; après rangement, elle s'ouvre comme une entrée de son type                                        |
| C6  | Le résumé du Changement dit quelle note est rangée et où (accueil, historique, fiche)                                                            |
| C7  | Rôles (lire : aucun bouton), FR et EN, téléphone 390 px, aucune erreur dans la console du navigateur                                             |
