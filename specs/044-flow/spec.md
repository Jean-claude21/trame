# 044 · Fil de lecture et frise

Plan validé le 22/12/2026 (D-042).

## Ce qui change

1. **Le fil de lecture** : les textes longs l'un sous l'autre, avec d'où ils viennent, leur image, et « fait » à
   portée de clic. Pour lire ce que l'assistant a rapporté, ou des notes.
2. **La frise** : chaque entrée est une barre, de sa date de début à sa date de fin. On la déplace, on l'étire.

## Critères

- **C1** On crée l'une ou l'autre avec un nom ; Trame trouve seul le texte, l'adresse, l'image et les dates.
- **C2** Le fil montre le texte mis en page, replié s'il est long, l'adresse de la source et l'image.
- **C3** Cocher « fait » se voit tout de suite et ne fait pas sauter la page ; ensuite, l'entrée quitte le fil. On
  peut revoir ce qui est fait.
- **C4** La frise montre un mois, trois mois ou l'année, avec la ligne du jour ; ce qui est avant, après ou sans
  date est compté, et on y va d'un clic.
- **C5** Une barre se déplace ou s'étire à la souris et au clavier ; une fin ne passe jamais son début ; l'heure
  reste ; chaque geste s'annule.
- **C6** Les dates de la frise se choisissent quand Trame s'est trompé ; un mauvais choix est refusé en nommant
  le champ ; un champ retiré depuis fait revenir au choix de Trame.
- **C7** L'IA crée et lit les deux formes ; dans le chat, le fil se lit et se coche, la frise se regarde.
- **C8** 390 px sans débordement, cibles d'au moins 44 px, sombre, français et anglais, aucun usage dans le code.

## Grille d'usage

| Question de la personne         | Ce que l'écran répond en premier  | Geste               |
| ------------------------------- | --------------------------------- | ------------------- |
| Qu'ai-je à lire ?               | « 4 restent », le premier texte   | Lire, cocher        |
| D'où ça vient ?                 | Le nom du site, sous le titre     | Ouvrir la source    |
| Qu'est-ce qui se chevauche ?    | Les barres, l'une sous l'autre    | Regarder            |
| Et si je décale d'une semaine ? | La barre suit, les dates changent | Glisser, ou flèches |

## Rapport

| #   | Résultat | Preuve                                                                                                                       |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `01`, `03` : créées avec un nom seul ; `flow.test.ts` pour le texte, l'adresse, l'image et les dates                         |
| C2  | Réussi   | `01`, `07` : texte mis en page, « Lire la suite », site de la source ; l'image passe par le code de la galerie, sans capture |
| C3  | Réussi   | Mesuré : le texte suivant reste à 487 px après « Lu » ; « Masquer » décoché rend les trois textes                            |
| C4  | Réussi   | `03`, `05`, `08` : trois étendues, ligne du jour, « 1 après », « 1 sans date »                                               |
| C5  | Réussi   | `04` : déplacée de 11 jours, étirée de 7, ramenée de 3 aux flèches ; `flow.test.ts` : ni croisement, ni heure perdue         |
| C6  | Réussi   | `06` ; `connector.test.ts` : début lu dans un texte, refusé ; test pour le champ retiré                                      |
| C7  | Réussi   | `connector.test.ts` « spec 044 » ; `09` à `12`                                                                               |
| C8  | Réussi   | `07`, `08`, `11`, `12` : 390 px sans débordement, sombre, anglais ; `check:generic`                                          |

Limites : l'hôte du chat est le mien, pas un vrai compte. Au téléphone, une barre ne se glisse pas : on touche
l'entrée et on change ses dates. Sur la frise du chat, on regarde ; pour déplacer, on le dit à l'assistant.
