# 042 · Six graphiques et un tableau de bord

Plan validé le 22/12/2026 (D-042), formes montrées à l'auteur le même jour.

## Ce qui change

1. **La vue « Graphique »**, en six formes : chiffre, courbe, colonnes, barres classées, grille de jours,
   progression. Camembert, radar, jauge ronde, nuage de points et double échelle sont refusés.
2. **La vue d'ensemble devient un tableau de bord** : ses trois blocs d'avant restent, on y pose des vues,
   on les ordonne et on choisit leur largeur.
3. **Dans le chat** : l'IA dessine un graphique à la demande, sans rien enregistrer, ou montre une vue.

## Critères

- **C1** On crée un graphique avec un nom et une forme ; tout le reste a une bonne valeur de départ, modifiable.
- **C2** Le graphique et le tableau donnent le même chiffre, au centime : un seul moteur de calcul.
- **C3** Une période sans entrée montre zéro (somme, nombre) ou un vide (moyenne), jamais un trou caché.
- **C4** Ce qui n'est pas dessiné est dit : sans date, avant la période, plusieurs monnaies, regroupé en « Autres ».
- **C5** Le chiffre se compare à la période d'avant arrêtée au même jour ; la progression montre l'avance ou le
  retard sur le temps passé.
- **C6** Cliquer une marque liste les entrées qu'elle compte ; un tableau des chiffres sert au clavier.
- **C7** Les filtres d'une vue s'appliquent au graphique, à l'écran comme dans le chat.
- **C8** Le tableau de bord d'avant s'affiche comme avant ; ajouter, déplacer, élargir, retirer ; une vue
  supprimée ne casse rien ; chaque réglage s'annule.
- **C9** Un réglage impossible est refusé en nommant le champ ; un champ retiré depuis est dit à l'écran.
- **C10** L'IA crée un graphique, le lit, en dessine un sans l'enregistrer.
- **C11** Couleurs vérifiées par calcul, clair et sombre ; 390 px sans débordement ; français et anglais ;
  aucun usage dans le code.

## Grille d'usage

| Question de la personne   | Forme           | Ce qu'elle voit en premier                     |
| ------------------------- | --------------- | ---------------------------------------------- |
| Combien, là, maintenant ? | Chiffre         | Le nombre, puis l'écart à la même date         |
| Ça monte ou ça descend ?  | Courbe          | La ligne et sa dernière valeur                 |
| Quel mois a pesé ?        | Colonnes        | Les colonnes ; empilées si on les découpe      |
| Où part l'essentiel ?     | Barres classées | La plus longue en haut, sa part                |
| Suis-je régulier ?        | Grille de jours | Vingt-six semaines, un carré par jour          |
| Vais-je y arriver ?       | Progression     | La barre, l'objectif, le repère du temps passé |

## Rapport

| #   | Résultat | Preuve                                                                                                 |
| --- | -------- | ------------------------------------------------------------------------------------------------------ |
| C1  | Réussi   | `08` : un nom, une forme choisie à l'œil ; le reste a déjà une valeur ; `chart.test.ts` pour les six   |
| C2  | Réussi   | `chart.test.ts` : le total est celui de `summarize`, 0,10 + 0,20 = 0,30 €                              |
| C3  | Réussi   | Même test : février à zéro en somme, vide en moyenne                                                   |
| C4  | Réussi   | `03`, `05` : « sans date », « plus anciennes » ; test pour les monnaies et « Autres »                  |
| C5  | Réussi   | Test : le 15 mars se compare au 15 février, le 31 mars au 28 février ; `11` pour l'écart au rythme     |
| C6  | Réussi   | `07` : le mois ouvert, ses vingt entrées, le tableau des chiffres ; ses lignes sont des boutons        |
| C7  | Réussi   | Console : la vue filtre avant de dessiner ; chat : `connector.test.ts` « spec 042 » avec un filtre     |
| C8  | Réussi   | `09` (rien n'a bougé), `10`, `11` ; `views.test.ts` : annulation, vue supprimée puis rendue            |
| C9  | Réussi   | `views.test.ts` : `invalid_layout` avec le champ ; l'écran dit qu'un champ n'existe plus               |
| C10 | Réussi   | `connector.test.ts` : dessiné sans enregistrer, puis vue créée et relue, mêmes points ; `15`, `16`     |
| C11 | Réussi   | Palettes passées au vérificateur (daltonisme) ; `13`, `14` : 390 px, sombre, anglais ; `check:generic` |

Limites : l'hôte du chat est le mien, pas un vrai compte. En thème clair, trois couleurs contrastent peu avec le
fond : la légende et le tableau des chiffres portent alors l'information.

Trouvé en regardant : « Atteint » ne disait rien d'un objectif dépassé, « en retard » jugeait un budget à l'envers
(le texte dit maintenant l'écart au rythme, sans juger), et un nom de style déjà pris salissait la grille de jours.
