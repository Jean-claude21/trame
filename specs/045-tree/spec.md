# 045 · L'arbre

Plan validé le 22/12/2026 (D-042).

## Ce qui change

**La vue « Arbre »** : des entrées qui en contiennent d'autres, sur autant de niveaux qu'il faut. Un plan, un
organigramme, un projet découpé, une liste de lieux.

## Critères

- **C1** On crée un arbre avec un nom ; si la collection n'a pas de lien vers elle-même, Trame ajoute le champ
  « Fait partie de ».
- **C2** On ouvre et on replie ; ce choix est gardé sur l'appareil ; « 2 sur 3 » dit où en est chaque branche.
- **C3** On ajoute sous n'importe quelle entrée, plusieurs à la suite ; on coche sur place.
- **C4** On déplace une branche entière en la glissant, ou on la sort de toute branche ; la fiche fait la même
  chose par le champ, au téléphone et au clavier.
- **C5** Une entrée ne peut ni se contenir, ni être contenue par ce qu'elle contient : l'écran ne le propose pas,
  le serveur le refuse avec une phrase claire. Un lien ordinaire garde le droit de tourner en rond.
- **C6** Rien ne se perd : une boucle déjà écrite ou un contenant supprimé laisse l'entrée visible ; un filtre
  garde ce qui contient les entrées trouvées.
- **C7** L'IA crée et lit un arbre ; dans le chat, il s'ouvre, se replie et se coche.
- **C8** 390 px sans débordement, cibles d'au moins 44 px, sombre, français et anglais, aucun usage dans le code.

## Grille d'usage

| Question de la personne     | Ce que l'écran répond en premier | Geste                    |
| --------------------------- | -------------------------------- | ------------------------ |
| De quoi est-ce fait ?       | Les branches, ouvertes           | Lire, replier            |
| Où en est cette partie ?    | « 2 sur 3 » à côté du nom        | Cocher                   |
| J'oublie quelque chose      | « + » au bout de la ligne        | Écrire, Entrée           |
| Ce n'est pas au bon endroit | La branche suit la souris        | Glisser, ou par la fiche |

## Rapport

| #   | Résultat | Preuve                                                                                                                       |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `01` : un nom ; Trame a ajouté « Fait partie de »                                                                            |
| C2  | Réussi   | `02` ; les branches ouvertes au PC le sont encore après rechargement (`05`) ; « 2 sur 3 »                                    |
| C3  | Réussi   | `03` : deux entrées écrites à la suite sous « Carrelage »                                                                    |
| C4  | Réussi   | `04` : « Budget » glissé dans « Cuisine », puis sorti ; la fiche porte le champ « Fait partie de »                           |
| C5  | Réussi   | « Cuisine » dans « Meubles » n'est pas proposé ; `connector.test.ts` : `value_link_loop`, et un lien ordinaire tourne encore |
| C6  | Réussi   | `tree.test.ts` : boucle coupée sans perte, contenant supprimé, filtre                                                        |
| C7  | Réussi   | `connector.test.ts` « spec 045 » ; `06`, `07`                                                                                |
| C8  | Réussi   | `05`, `07` : 390 px sans débordement, cibles de 44 px, sombre, anglais ; `check:generic`                                     |

Limites : l'hôte du chat est le mien, pas un vrai compte. Dans le chat on coche et on replie ; pour déplacer ou
ajouter, on le dit à l'assistant.
