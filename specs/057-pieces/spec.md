# 057 : schémas, formules et code dans la réponse, et six formes en moins

Suite de 056. Un format connu de tous remplace nos formes maison quand il dit la même chose.

## Ce qui change

- **Mermaid** pour tout schéma : étapes, échanges, calendrier, idées, base de données. Dessiné par Trame, dans son style.
- **LaTeX** pour les formules, **couleurs** pour le code.
- **Six formes supprimées** : texte, tableau, options et chiffres deviennent du Markdown ; schéma et étapes, du Mermaid.
  Il en reste sept : graphique, structure, question, document, images, entrées, vue.
- **Un registre** : un format est une pièce (`packages/render/pieces.ts`) qui dit comment on la reconnaît, comment on la
  vérifie, ce que l'IA doit en savoir, ses mots quand on ne peut pas la dessiner. Un format inconnu se montre en texte.
- **Un seul dessin de graphique** dans la console, pour les vues et pour les réponses.

## Critères

| N°  | Réussi si                                                                                           |
| --- | --------------------------------------------------------------------------------------------------- |
| C1  | Un schéma demandé s'affiche dans la réponse, lisible, en clair, en sombre et à 390 px               |
| C2  | On touche une boîte, on voit en grand, on garde l'image, on la télécharge, on la range              |
| C3  | Un schéma faux est corrigé tout seul ; si rien n'y fait, son texte s'affiche, jamais un écran cassé |
| C4  | Un schéma ne charge rien du dehors, n'ouvre aucun lien, n'exécute rien                              |
| C5  | Une formule s'affiche comme une formule ; « 5 $ et 10 $ » reste du texte                            |
| C6  | Le code est coloré, en clair et en sombre, et se copie                                              |
| C7  | Dans un PDF et un fichier Word, un schéma est une image nette et une formule se lit                 |
| C8  | Les anciennes conversations (les six formes) se relisent sans perte de contenu                      |
| C9  | À la voix, un schéma demandé s'affiche                                                              |
| C10 | Une vérification automatique refuse une forme traitée hors du registre                              |
| C11 | Les pages sans schéma ni formule ne chargent ni Mermaid, ni KaTeX, ni le colorieur                  |
| C12 | Les graphiques des vues et des réponses gardent leurs gestes, dessinés par le même code             |
| C13 | Générique : aucun usage dans le code                                                                |

## Grille d'usage

| Question de la personne      | Où elle a sa réponse                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Que veut dire cette boîte ?  | On la touche : « Détailler », « Modifier »                                                    |
| C'est trop petit ?           | « Voir en grand »                                                                             |
| Je peux le mettre ailleurs ? | « Copier » donne le Mermaid, que GitHub, Notion et Obsidian dessinent ; l'image se télécharge |

## Choix

- Mermaid 13 dessine sans navigateur : le même code à l'écran, dans un PDF et dans Word, et le serveur vérifie avant.
- Dans un PDF ou Word, une formule est écrite en caractères (x², √, ∑), pas en image.
- Le graphique des pages montrées dans un assistant relié reste à part : cette page est un fichier seul, sans la console.
