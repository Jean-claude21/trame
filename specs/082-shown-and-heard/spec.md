# 082 — Montré et entendu

Demandé le 26/12/2026, corrections 53 à 56 : les services se voient d'emblée ; ce qui se montre pendant un appel est montré comme dans
le chat ; un même graphique ne revient pas deux fois ; on parle et on écoute aussi dans le chat.

## Constats

- Réglages › Services : les services proposés sont derrière un petit bouton en bas de page. Google Agenda et Drive sont ailleurs.
- En appel, la voix porte elle-même la notation des dessins. Elle l'a dite à voix haute, et Trame l'a affichée telle quelle.
- « Un diagramme de mes dépenses » puis « la répartition » : les mêmes chiffres, sous deux noms, donc deux dessins.
- Dans le chat, « Parler » ouvre un appel : on ne peut ni envoyer un message vocal, ni écouter une réponse.

## Analyse de l'écran Services

| Question de la personne                   | Avant                       | Après                                             |
| ----------------------------------------- | --------------------------- | ------------------------------------------------- |
| Qu'est-ce que je peux relier ?            | Un bouton, puis un volet    | La liste, dès l'ouverture, avec les vrais logos   |
| Qu'est-ce qui est déjà relié, et marche ? | Deux blocs séparés          | « Connectés », en tête, l'état sur chaque ligne   |
| Mon service n'est pas là ?                | Un formulaire sous la liste | « Ajouter un nouveau », en haut, visible          |
| Je cherche un nom précis                  | Rien                        | Une recherche, connectés et disponibles à la fois |
| Je suis dans le chat                      | Quitter la conversation     | La même liste, depuis le champ                    |

Mode « Operate » : le système de design ne change pas. Pas de cartes : des lignes, comme le reste des réglages.

## Décisions

- **Une seule liste.** Messagerie, Drive, agenda et outils y sont des services comme les autres.
- **Une seule voie pour montrer.** En appel, la voix n'a plus d'outil de dessin ni de notation. Elle confie ce qui se montre à l'IA du
  chat, qui répond comme dans le chat ; sa réponse s'affiche telle quelle. Aucune forme, aucune phrase n'a de traitement à part.
- **Mêmes données, même dessin.** Un graphique fait des mêmes chiffres prend la place du premier, quel que soit son nom ou sa forme.
- **Un message vocal** devient des mots, montrés comme dits à voix haute. L'enregistrement n'est pas gardé.
- On répond à voix haute à qui a parlé ; ailleurs, « Écouter » sur chaque réponse.

## Critères

| #   | Critère                                                                                                                  | Preuve            |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| E1  | À l'ouverture de Services, tous les services sont visibles avec logo, état ou « Connecter », sans aucun clic             | capture           |
| E2  | « Ajouter un nouveau » est visible sans défiler, ordinateur et téléphone ; il demande nom, adresse et façon de connecter | capture           |
| E3  | La recherche trouve sans accents ni majuscules, dans les deux groupes ; sans résultat, elle propose d'ajouter            | test, capture     |
| E4  | Un service connecté passe en tête et garde ses réglages d'avant ; aucun réglage ne disparaît                             | capture           |
| E5  | La même liste s'ouvre depuis le champ de la conversation                                                                 | capture           |
| E6  | En appel, une demande à montrer (liste, tableau, graphique, diagramme) s'affiche mise en forme                           | vraie voix        |
| E7  | Aucune notation n'apparaît ni ne se dit : la voix n'en reçoit aucune ; s'il en vient, elle n'est ni montrée ni gardée    | test, vraie voix  |
| E8  | L'IA du chat, sollicitée en appel, connaît ce qui vient d'être dit                                                       | test              |
| E9  | Mêmes chiffres redemandés autrement : un seul dessin dans la conversation, sous sa dernière forme                        | test, vraie IA    |
| E10 | Des chiffres différents restent deux dessins                                                                             | test              |
| E11 | Un message vocal s'enregistre, s'annule, s'envoie ; ses mots apparaissent ; la réponse est écrite et dite                | test, vraie voix  |
| E12 | « Écouter » lit une réponse sans lire ni code, ni adresse, ni dessin ; on l'arrête                                       | test, vraie voix  |
| E13 | Micro refusé, silence, limite du jour atteinte : chaque cas le dit et ne perd rien                                       | test              |
| E14 | Français et anglais ; téléphone et ordinateur ; clavier                                                                  | contrôle, capture |
