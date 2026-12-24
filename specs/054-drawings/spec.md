# 054 : on travaille avec ce que Trame dessine

## Ce qui change

- **La structure d'une app se voit avant d'exister** : ses collections, tous leurs champs, leurs types, leurs choix, et
  une flèche du champ qui relie vers ce qu'il relie. Pareil à l'écrit, à la voix, dans l'application Windows, et dans
  l'assistant relié à Trame.
- Ce qui est proposé est dessiné **depuis la proposition elle-même**, jamais depuis ce que l'IA croit. Un changement
  marque ce qui est nouveau, modifié ou retiré.
- **Une app entière en un seul accord** : l'app, ses collections liées dans les deux sens, ses calculs et ses vues.
- **Toucher** un élément d'un dessin : « Détailler » ou « Modifier ».
- **Garder** : l'image dans Fichiers, ou téléchargée.
- **Rendre réel** : « Créer cette app », ou « Ranger dans Trame ».
- **Question** : des boutons ou un petit formulaire, avec les champs que Trame connaît déjà.

Rien ne connaît un sujet : ce sont des formes et des gestes, écrits une fois pour tous les dessins.

## Critères

| N°  | Réussi si                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------- |
| C1  | « Montre-moi la structure de… » dessine collections, champs, types, choix et liens ; rien n'est créé |
| C2  | Pareil à la voix, dans l'application de bureau                                                       |
| C3  | Un dessin sans les choix d'un champ ou sans la cible d'un lien est refusé et refait par Trame        |
| C4  | Collections liées dans les deux sens, calcul et vues : une proposition, un accord, une annulation    |
| C5  | Le dessin d'une proposition vient du Changement ; l'existant est lu dans Trame                       |
| C6  | Toucher un élément, le détailler ou le modifier                                                      |
| C7  | Garder l'image dans Fichiers ; la télécharger                                                        |
| C8  | « Créer cette app » et « Ranger dans Trame » partent du dessin affiché                               |
| C9  | Une question à boutons, un formulaire ; la réponse devient les mots de la personne                   |
| C10 | Dans un assistant relié, la proposition montre la structure et s'accepte sur place                   |
| C11 | Téléphone 390 px sans débordement, sombre, clavier, FR et EN, aucune erreur dans la console          |

## Grille d'usage

| Question de la personne             | Où elle a sa réponse                                               |
| ----------------------------------- | ------------------------------------------------------------------ |
| À quoi ressemblera mon app ?        | Le dessin : chaque champ, son type, ses choix, les liens, les vues |
| Est-ce déjà créé ?                  | Non tant que « Accepter » est là ; les mots le disent aussi        |
| Je veux changer un champ            | Le toucher, « Modifier », dire quoi                                |
| Qu'est-ce qui change dans mon app ? | « nouveau », « modifié », « retiré » sur chaque partie touchée     |
| Et si je regrette ?                 | « Annuler » retire tout, d'un coup                                 |
| Je veux le montrer à quelqu'un      | L'image, dans Fichiers ou téléchargée                              |

## Rapport

Essai du 24 décembre 2026 avec la vraie IA et la vraie voix, sur le staging (S) et en local (L).

| N°  | Résultat | Preuve                                                                                                                              |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | S : candidatures (3 collections) en 6 s, voyage (4 collections, 4 flèches) ; rien de créé                                           |
| C2  | réussi   | S : demandé puis créé à la voix, dans l'interface de l'application de bureau ouverte dans un navigateur, micro simulé               |
| C3  | réussi   | Test ; L : la voix, qui oubliait la cible d'un lien et les choix, redonne un dessin complet                                         |
| C4  | réussi   | S : auteurs et livres, nombre par auteur, deux vues : un accord, une annulation. Liens dans les deux sens : test sur une vraie base |
| C5  | réussi   | S : « Montre-moi comment est faite ma collection Dépenses » rend ses vrais champs ; test                                            |
| C6  | réussi   | L : toucher, « Modifier ». S : « Secteur » devient une liste de 9 choix, redessinée en 3 s                                          |
| C7  | réussi   | L : image dans Fichiers, image téléchargée et regardée                                                                              |
| C8  | réussi   | S : l'app créée telle que dessinée ; les 5 étapes rangées dans une note, puis annulées                                              |
| C9  | réussi   | S : boutons et formulaire. L : réponse envoyée                                                                                      |
| C10 | partiel  | Contenu et droits vérifiés par un test ; écran regardé hors d'un assistant. Reste à le voir dans un vrai Claude ou ChatGPT relié    |
| C11 | réussi   | S : 390 px sans débordement, aucune erreur. L : sombre, clavier, anglais                                                            |

Trouvé et corrigé pendant l'essai : une vue « dans l'app, sur telle collection » était refusée ; une demande de
modification finissait en question ; une proposition portait une coche verte comme si c'était fait ; l'image
enregistrée gardait le cadre de sélection ; un refus citait un numéro d'étape qui ne correspondait plus.

Non fait : l'application Windows installée n'a pas été rouverte. Elle affiche la même adresse que celle essayée ici.
