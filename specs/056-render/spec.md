# 056 : un seul moteur de rendu, et des réponses complètes dans le chat

Première de trois specs : 056 le moteur, le Markdown et les liens ; 057 Mermaid, formules, code et la suppression des
formes en double ; 058 le HTML encadré.

## Ce qui change

- **La réponse est dans le chat**, en Markdown, aussi complète que la question le demande : titres, listes, tableaux.
  Un dessin n'est plus la réponse : il l'accompagne quand il apporte plus que le texte, ou quand on le demande.
- **Un dessin se place dans la réponse**, à l'endroit où Trame le montre. Il s'ouvre en grand et se referme.
- **Une réponse se copie** en un geste, en Markdown.
- **Le lien d'un document** : Trame le donne, cliquable, dans le chat comme dans un assistant relié.
- **Un seul lecteur Markdown**, `@trame/render`, pour l'écran, les PDF et Word. L'ancien lecteur de l'écran est supprimé.
- À la voix, Trame parle court ; ce qui se lit s'affiche.

## Critères

| N°  | Réussi si                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | « Quelle est la structure d'une app pour… » répond dans le chat : une partie par collection, un tableau des champs, types et liens ; aucun panneau à part |
| C2  | Une comparaison et un plan détaillé tiennent dans le chat, sans dessin non demandé                                                                        |
| C3  | « Dessine… » ou « en graphique » montre le dessin dans la réponse ; il s'ouvre en grand et se referme ; toucher, garder et télécharger marchent           |
| C4  | Titres, listes imbriquées, cases, tableaux, citations, code, liens, retours à la ligne : même lecture à l'écran, en PDF et en Word                        |
| C5  | Les cases des textes longs se cochent sur la bonne ligne ; les liens entre fiches s'ouvrent                                                               |
| C6  | « Donne-moi le lien de… » donne le lien du document, vers le Drive de la personne si c'est le sien, sinon vers Trame ; aussi par le connecteur            |
| C7  | Un lien vers l'extérieur s'ouvre depuis l'application Windows                                                                                             |
| C8  | Les anciennes conversations se relisent avec leurs dessins                                                                                                |
| C9  | Copier la réponse donne son Markdown                                                                                                                      |
| C10 | À la voix, rien n'est lu en Markdown ; ce qui est long s'affiche                                                                                          |
| C11 | Téléphone 390 px, sombre, clavier, FR et EN, aucune erreur dans la console                                                                                |
| C12 | Générique : aucun usage dans le code ; les apps, documents et sujets des essais sont des données                                                          |

## Grille d'usage

| Question de la personne       | Où elle a sa réponse                                                 |
| ----------------------------- | -------------------------------------------------------------------- |
| Où est ma réponse ?           | Dans le chat, en entier, dans l'ordre où elle se lit                 |
| Le schéma est trop petit ?    | « Voir en grand » sous le dessin ; « Refermer » revient à la réponse |
| Comment réutiliser ce texte ? | « Copier » sous la réponse                                           |
| Où est mon document ?         | Son nom, en lien, dans la réponse                                    |

## Choix

- Le serveur place le dessin dans le texte là où il est fait : la place ne dépend pas de la mémoire de l'IA.
- Un lien Drive n'est donné qu'à son propriétaire : un autre membre reçoit l'adresse du fichier dans Trame, qui vérifie ses
  droits.
- Depuis l'application Windows, un lien extérieur passe par une page de Trame qui dit où il mène.
