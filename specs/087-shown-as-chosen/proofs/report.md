# 087 — Preuves (29/12/2026)

| #   | Résultat | Preuve                                                                                                                            |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A1  | réussi   | `table.test.ts` ; à l'écran, tableau, colonnes, galerie, fil et chronologie. L'arbre partage le même code, il n'a pas été regardé |
| A2  | réussi   | `table.test.ts`, `connector.test.ts` : sans réglage, les champs d'avant                                                           |
| A3  | réussi   | `table.test.ts` : un champ disparu est ignoré, le réglage se nettoie                                                              |
| A4  | réussi   | `table.test.ts` ; `gallery-fields-fr-1280.png` (lien), `columns-fr-1280.png` (image)                                              |
| A5  | réussi   | `table-*.png` ; un clic ouvre l'image dans sa fiche                                                                               |
| A6  | réussi   | `table-fr-1280.png`, `sheet-fr-1280.png`                                                                                          |
| A7  | réussi   | `shares.test.ts` : une seule lecture, puis une autre sur demande                                                                  |
| A8  | réussi   | `door.test.ts`, `previews.test.ts`, `shares.test.ts`                                                                              |
| A9  | réussi   | `shares.test.ts` : 404 pour un autre compte ; rien quand le champ n'est pas montré                                                |
| A10 | réussi   | `connector.test.ts` : créé, écrit et filtré par l'IA ; à l'écran, le lien vers la carte                                           |
| A11 | réussi   | `assistant.test.ts` : une heure d'appel avec forfait, puis sans forfait                                                           |
| A12 | réussi   | `connector.test.ts` ; le chat, l'appel et le MCP partagent ces outils                                                             |
| A13 | réussi   | captures ci-jointes, 1280 et 390, français et anglais                                                                             |
| A14 | réussi   | `check-generic.mjs`                                                                                                               |

## Ce que les essais ont révélé

1. Un texte long élargissait sa colonne à 3 262 px. Une valeur est maintenant bornée à 340 px.
2. Le bouton qui ouvre ces réglages s'appelait « Filtrer et organiser » : il s'appelle « Affichage ».
3. La liste des champs couvrait la vue qu'on règle : elle reste courte, la vue se voit dessous.
4. Dans la fiche, l'aperçu du lien se serrait contre son adresse.

## Limites

- Un site qui refuse les lectures automatiques montre son nom, sans image.
- Un lieu s'ouvre dans une carte ; il n'y a pas encore de vue Carte.
