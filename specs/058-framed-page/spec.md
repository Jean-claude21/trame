# 058 : une petite page dans un cadre fermé

Suite de 057. Quand ni les mots, ni un schéma, ni un graphique ne suffisent (simulateur, comparaison qu'on règle,
disposition particulière), l'IA peut écrire une petite page. Elle vit dans un cadre qui ne peut rien atteindre.

## Critères

| N°  | Réussi si                                                                                       |
| --- | ----------------------------------------------------------------------------------------------- |
| C1  | « Fais-moi un simulateur… » affiche une page qui marche dans la réponse                         |
| C2  | Elle prend les couleurs de Trame, claires ou sombres, et change avec elles sans perdre son état |
| C3  | À 390 px, elle tient dans la largeur ; sa hauteur suit son contenu                              |
| C4  | Elle n'atteint ni le compte, ni la page de Trame, ni ce qui est gardé dans le navigateur        |
| C5  | Elle ne joint pas Internet : ni requête, ni image, ni changement d'adresse, ni appel direct     |
| C6  | Elle n'écrit rien : un bouton propose une phrase dans le champ, la personne l'envoie ou non     |
| C7  | Une page fausse (code illisible, appel au réseau) est corrigée seule, sinon son texte s'affiche |
| C8  | Elle s'ouvre en grand et se télécharge ; dans un PDF ou Word, ses mots la remplacent            |
| C9  | Une question simple, un tableau, un schéma ne passent pas par une page                          |
| C10 | Générique : aucun usage dans le code, une pièce de plus dans le registre et sa vue              |

## Grille d'usage

| Question de la personne                     | Où elle a sa réponse                             |
| ------------------------------------------- | ------------------------------------------------ |
| Que se passe-t-il si je change ce chiffre ? | Dans la page, tout de suite                      |
| Et pour mon cas à moi ?                     | Un bouton de la page met la phrase dans le champ |
| Est-ce que ça touche mes données ?          | Non : rien n'en sort, rien n'y entre             |

## Choix

- La langue du bloc est `page`, pas `html` : du code HTML demandé comme code reste du code.
- La console refuse à tout cadre une adresse qui n'est pas la sienne ; la page porte en plus ses propres règles.
