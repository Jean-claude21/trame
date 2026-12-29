# Rapport 063

Le 24/12/2026, avec un faux Drive dans les tests et le dossier local à l'écran. Le vrai Google Drive attend les réglages
de la console Google.

| N°  | Résultat | Preuve                                                                                               |
| --- | -------- | ---------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `reglage.png` : « Copie à jour : 4 fiches écrites »                                                  |
| C2  | Réussi   | test 063 et le dossier local : `Trame/Copy/Personnel/Maison/…`                                       |
| C3  | Réussi   | test 063 : 0 appel au Drive sans changement, 1 écriture au renommage, 1 mise à la corbeille          |
| C4  | Réussi   | test 063 : un espace d'un autre est refusé ; lecture avec les droits de la personne                  |
| C5  | Partiel  | Refus `drive_not_connected` testé ; le bouton n'a pas été vu à l'écran, le dossier local étant relié |
| C6  | Partiel  | Écrit (temps donné, reste compté, reprise) ; pas essayé avec des milliers de fiches                  |
| C7  | Réussi   | tests de l'export inchangés, tous verts                                                              |
| C8  | Réussi   | `telephone.png`                                                                                      |

## Limites dites

- La copie va dans un seul sens. Ce que la personne change dans ces fiches est remplacé au prochain changement.
- Éteindre la copie laisse dans le Drive ce qui y est déjà.
