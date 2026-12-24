# 059 : la première app

La page publique promet « Quelle app te faudrait-il ? Tu la demandes, elle se crée. » L'accueil doit le montrer, et
l'IA doit proposer une app sans que la personne sache que cela existe.

## Critères

| N°  | Réussi si                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------ |
| C1  | L'accueil d'un nouvel espace a une étape « Crée ta première app », avec une phrase qui dit ce qu'est une app |
| C2  | Quatre phrases à choisir ; chacune se copie pour son assistant, ou se demande à Trame d'un toucher           |
| C3  | Demandée à Trame, la structure est proposée entière ; acceptée, l'app existe et l'accueil change             |
| C4  | L'écran « Nouvelle app » montre les mêmes phrases au-dessus du formulaire                                    |
| C5  | Plusieurs notes semblables sans collection : l'IA propose une app en une phrase, sans la créer               |
| C6  | Un refus n'est pas suivi d'une seconde proposition ; deux notes sans rapport n'en donnent aucune             |
| C7  | Brancher un assistant : le texte vaut pour tout assistant qui accepte un connecteur                          |
| C8  | Aucune barre de couleur à gauche dans Trame : agenda, citations, éditeur, historique d'une entrée            |
| C9  | Ordinateur et téléphone 390 px, clair et sombre, français et anglais, sans débordement                       |
| C10 | Générique : les phrases sont des textes d'exemple, aucun usage dans le code                                  |

## Grille d'usage

| Question de la personne             | Où elle a sa réponse                         | Son geste                     |
| ----------------------------------- | -------------------------------------------- | ----------------------------- |
| C'est quoi une app ici ?            | La phrase de l'étape                         | Lire                          |
| Qu'est-ce que je pourrais avoir ?   | Les quatre exemples                          | Toucher un exemple            |
| Comment je la crée ?                | « Demander à Trame » ou « Copier la phrase » | Un toucher                    |
| Et si ce n'est pas la bonne forme ? | La structure proposée, avant de dire oui     | Corriger en parlant, accepter |

## Choix

- La règle de l'IA est une consigne commune à l'IA de Trame et à tout assistant relié : elle vit dans `INSTRUCTIONS`.
- Les traits gris de l'agenda (entre les jours) restent : ils séparent, ils ne décorent pas.
