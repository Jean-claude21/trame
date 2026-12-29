# Rapport 061

Essais faits en local avec la vraie IA vocale et une voix enregistrée, le 24/12/2026.

| N°  | Résultat | Preuve                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `accueil-telephone.png`                                                                                                   |
| C2  | Réussi   | `appel-ecoute.png`, `appel-parle.png` ; la bouche suit le volume de la voix reçue                                         |
| C3  | Réussi   | `appel-dessin.png` : un graphique demandé à la voix, la mascotte passe de 203 à 64 px ; retour par « Refermer » non filmé |
| C4  | Réussi   | `ordinateur-ecrire.png` : le crayon ouvre la conversation écrite, l'appel continue                                        |
| C5  | Réussi   | `fin.png` et l'essai « note que Paul… » : « C'est rangé », les notes ajoutées, « Annuler »                                |
| C6  | Réussi   | `ordinateur.png`, `petite-fenetre.png` ; la carte de l'accueil n'existe pas sur grand écran                               |
| C7  | Réussi   | `reglages.png`, test « keeps the chosen mascot »                                                                          |
| C8  | Réussi   | test « 061: the month of calls is counted… » : compté, arrêté au plafond, l'appel suivant refusé                          |
| C9  | Réussi   | `accueil-rappels.png` ; fermé, il ne revient pas                                                                          |
| C10 | Partiel  | Écrit dans `sw.js` ; à voir sur un vrai téléphone (vibration, écran verrouillé)                                           |
| C11 | Réussi   | `telephone-sombre-anglais.png` (sombre ; mouvement réduit : aucune animation ; aucun débordement)                         |

## Limites dites

- La capture sombre est en français ; les textes anglais existent, vérifiés par le contrôle des textes, pas par l'œil.
- L'IA a rangé une note dictée en deux entrées pendant un essai : à surveiller à l'usage.
- L'application Windows elle-même n'a pas été rouverte : c'est sa page `/companion` qui a été essayée.
