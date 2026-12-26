# 080 — Des compétences qu'on retrouve, une fenêtre qui s'ouvre vraiment

Demandé le 26/12/2026, pendant les essais du propriétaire.

## Constats

- Compétences : la page mesure 1420 de haut dans une fenêtre de 798 et **rien ne défile** ; ce qui dépasse est inaccessible. Au
  téléphone, toucher une compétence ouvre son texte sous la liste, hors de l'écran.
- Application Windows : ouverte, la fenêtre garde la hauteur du repos (56). Depuis la 074, la conversation est étirée à la hauteur
  de la fenêtre, alors que c'est la fenêtre qui doit suivre la conversation.

## Décisions

- La liste et le texte défilent chacun de son côté. Au téléphone, on voit la liste, puis la compétence, avec un retour.
- Une compétence peut avoir **une catégorie, un mot libre** de la personne. Aucune n'est fournie ni imposée ; sans catégorie, la liste
  reste comme avant.
- Les groupes se replient, et chacun garde son état sur l'appareil. Un champ cherche dans le nom, l'usage et la catégorie.
- Les IA lisent et écrivent la catégorie : « range mes compétences par catégorie » est une seule proposition.
- La catégorie voyage dans le SKILL.md et dans la copie des données.

## Critères

| #   | Critère                                                                                                                      | Preuve         |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | -------------- |
| S1  | Avec vingt compétences, la dernière s'atteint en défilant ; la liste et le texte défilent séparément                         | essai, capture |
| S2  | Une catégorie se donne, se change, se retire, et s'annule comme le reste                                                     | test           |
| S3  | La liste est groupée par catégorie, les « sans catégorie » après, celles de Trame à la fin ; un groupe se replie et le reste | essai, capture |
| S4  | Chercher trouve par nom, usage ou catégorie, sans accents ; rien trouvé est dit                                              | test, capture  |
| S5  | La même catégorie écrite avec d'autres majuscules ou accents ne fait qu'un groupe                                            | test           |
| S6  | Une IA voit les catégories et peut les donner                                                                                | test           |
| S7  | Le SKILL.md exporté puis importé garde la catégorie ; la copie des données aussi                                             | test           |
| S8  | Au téléphone : la liste, puis la compétence seule avec son retour ; français et anglais, clair et sombre                     | capture        |
| D1  | Fenêtre Windows ouverte : 468 de large (420 si quelque chose attend), haute comme son contenu, 760 au plus                   | essai          |
| D2  | Réduite de nouveau : 56 × 56 ; au survol, sa petite largeur                                                                  | essai          |
| D3  | La vraie fenêtre Windows s'ouvre à la taille d'une page chargée, essayé à chaque construction                                | essai GitHub   |
