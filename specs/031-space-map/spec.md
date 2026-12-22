# 031 · Carte de l'espace

> Branche `031-space-map`, tirée de `staging`. Décision D-033.

## Pourquoi

Un espace grandit par petites touches : une collection ajoutée par l'IA, un lien posé un soir, une
app créée pour un projet. Personne ne voit plus l'ensemble : ce qui pointe vers quoi, ce qui reste
vide, ce qui devrait être dans une app, où un total aurait du sens, quelle échéance personne ne
surveille. La carte montre l'espace d'un regard et dit les points à regarder. L'IA lit les mêmes
points par le connecteur, pour les dire à la personne au bon moment.

## Critères (écrits avant le code)

| N°  | Critère                              | Réussi si                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | La carte se dessine seule            | `/s/<espace>/map` montre une région par app, les collections seules à part, chaque collection avec son nombre d'entrées et de champs, chaque lien en flèche nommée ; aucune position écrite à la main ; deux boîtes ne se chevauchent jamais ; une boucle de liens passe         |
| C2  | Les points à regarder sont justes    | Un moteur pur, partagé, trouve : collection seule dont tous les liens mènent à une app, montants ou nombres qui pointent vers une collection sans agrégat, échéance qu'aucune routine active ne surveille, carrefour (3 collections ou plus), collections vides, rien qui tourne |
| C3  | Un point disparaît quand on y répond | Déplacer la collection dans l'app, ajouter l'agrégat ou la routine fait disparaître le point, sans rien garder à part                                                                                                                                                            |
| C4  | On comprend une collection d'un clic | Cliquer une collection l'allume avec ses voisines, efface le reste, et donne ses champs, ce qui pointe vers elle, Ouvrir et Structure ; survoler un point allume ses collections ; Échap ou un clic sur le fond relâche                                                          |
| C5  | Ce qui est branché se voit           | Les IA branchées (avec leur logo) et les services offerts par l'installation (Drive, Agenda, Telegram) s'affichent, branchés ou non, et mènent aux réglages ; un service absent de l'installation ne s'affiche pas                                                               |
| C6  | L'IA lit les mêmes points            | `find` ajoute « Worth a look » avec les mêmes points, en texte, sur ce que la porte peut lire ; ils disparaissent comme à l'écran                                                                                                                                                |
| C7  | Téléphone                            | Sous 760 px, la carte devient une liste par app avec les liens de chaque collection, puis les points à regarder ; la carte est atteignable depuis la page des collections                                                                                                        |
| C8  | Français et anglais                  | Tous les textes viennent des messages, en français et en anglais, avec les pluriels                                                                                                                                                                                              |
| C9  | Générique                            | Chaque point est une règle sur des genres de champs, des liens, des nombres et des routines ; aucun usage dans le code ; tests faits de collections inventées                                                                                                                    |
| C10 | Rien ne régresse                     | Tous les tests passent ; `pnpm check` est vert                                                                                                                                                                                                                                   |

## Hors champ

Déplacer les boîtes à la main et garder leur place : la carte se range seule, à chaque visite.
Les routines et compétences ne sont pas dessinées : elles servent aux points à regarder.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                                                            |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `mapLayout.test.tsx` : ce qui pointe est à gauche, aucun chevauchement, une flèche par paire, collections seules à part, boucle, rangées qui suivent la forme de l'écran ; capture 01                             |
| C2  | Réussi   | `packages/contracts/map.test.ts` : les six points sur des collections inventées ; à l'écran, les deux échéances non surveillées de l'espace local (capture 01)                                                    |
| C3  | Réussi   | `map.test.ts` « stops saying a point » ; `connector.test.ts` « spec 031 » : après le déplacement et l'agrégat, les deux points s'en vont, l'échéance reste                                                        |
| C4  | Réussi   | Essai dans le navigateur, Échap, clic sur le fond et survol d'un point compris : Chantiers allumé avec Travaux et le lien « Chantier », le reste estompé, champs et « Pointent ici » dans le panneau (capture 02) |
| C5  | Réussi   | Captures 01 et 04 : Claude, Google Agenda et Telegram branchés ; Drive absent (pas offert par l'installation locale)                                                                                              |
| C6  | Réussi   | `connector.test.ts` « spec 031 » : collection seule, total possible, échéance, puis disparition                                                                                                                   |
| C7  | Réussi   | Capture 03 ; lien « Carte » ajouté sur la page des collections                                                                                                                                                    |
| C8  | Réussi   | Capture 04 en anglais ; `check-strings` vert                                                                                                                                                                      |
| C9  | Réussi   | `check-generic` vert ; les règles ne lisent que `kind`, `target`, `from`, `deadline`, les nombres d'entrées et les routines                                                                                       |
| C10 | Réussi   | 41 fichiers, 208 tests ; `pnpm check` vert (voir la PR)                                                                                                                                                           |
