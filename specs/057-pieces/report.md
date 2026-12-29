# Rapport 057

| N°  | Verdict | Preuve                                                                                                   |
| --- | ------- | -------------------------------------------------------------------------------------------------------- |
| C1  | Réussi  | `reponse.png`, `formats.png`, `sombre.png`, `telephone.png` ; aucun débordement à 390 px                 |
| C2  | Réussi  | boîte touchée (« Détailler », « Modifier »), vue en grand, image produite : `toucher.png`                |
| C3  | Réussi  | test « 057 » de l'assistant : corrigé avec la raison du lecteur ; jamais juste, son texte reste          |
| C4  | Réussi  | tests de `packages/render` : image, lien et adresse du dehors refusés                                    |
| C5  | Réussi  | `formats.png` ; tests des montants (« 5 $ et 10 $ », « $20 ») ; vraie réponse sur Pythagore              |
| C6  | Réussi  | `formats.png`, `sombre.png`                                                                              |
| C7  | Réussi  | `pdf.png` ; les images du fichier Word sont vérifiées, le fichier n'a pas été ouvert dans Word           |
| C8  | Réussi  | `anciennes-formes.png` ; tests de conversion                                                             |
| C9  | Réussi  | staging, voix réelle : « explique-moi avec un schéma… », puis « ajoute une étape », deux dessins Mermaid |
| C10 | Réussi  | `pnpm check:shapes`, dans la vérification obligatoire                                                    |
| C11 | Réussi  | le site construit sépare Mermaid, KaTeX et le colorieur ; l'accueil n'en charge aucun                    |
| C12 | Réussi  | `vue-graphique.png` : bulle, entrées derrière une colonne, à 1280 et 390 px                              |
| C13 | Réussi  | `pnpm check:generic`                                                                                     |

Restent à part : le graphique des pages montrées dans un assistant relié (un fichier seul, sans la console), et la
préparation de chaque forme côté serveur (une question arrête la réponse, une structure est lue dans Trame).

Essai sur staging : formule et code réussis ; un schéma demandé par écrit prenait parfois la forme « structure ».
Corrigé dans 058 : 12 demandes sur 13 prennent alors la bonne forme, en local avec la vraie IA.
