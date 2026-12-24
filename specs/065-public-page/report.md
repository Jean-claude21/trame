# Rapport 065

Le 24/12/2026, sur la version construite, en local.

| N°  | Résultat | Preuve                                                                                               |
| --- | -------- | ---------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | captures comparées à la maquette ; douze gestes rejoués sans erreur ; débordement 0 à 1440 et 390 px |
| C2  | Réussi   | `/` renvoie vers `/fr` ou `/en` selon la langue ; `/xx` et `/fr/nope` répondent 404                  |
| C3  | Réussi   | après EN sur une page d'aide, la connexion s'ouvre en anglais                                        |
| C4  | Réussi   | environ 1 300 mots dans la réponse du serveur                                                        |
| C5  | Réussi   | `landing.test.ts` : adresse, jumelle, plan du site, robots                                           |
| C6  | Réussi   | page relue avec les animations réduites                                                              |
| C7  | Réussi   | 25 phrases par langue ; `landing.test.ts` vérifie que les deux langues disent la même chose          |
| C8  | Réussi   | sources et date en bas de page                                                                       |
| C9  | Réussi   | sans boutique : ni forfaits, ni prix, ni page « Les forfaits »                                       |
| C10 | Réussi   | pages relues contre les specs 060 à 064 ; chacun accepte la nouvelle version à sa prochaine visite   |

## Limites dites

- ChatGPT : l'aide d'OpenAI ne nomme que Business, Enterprise et Edu. La page le dit et propose Claude, gratuit compris.
- L'aide de Mistral n'a pas pu être relue en entier : les étapes viennent de sa documentation, pas d'un essai.
- Aucun moteur n'a encore lu ces pages : la place dans les résultats se mesurera après l'ouverture.
- Le premier chargement pèse environ 320 Ko compressés, surtout le socle commun à la console.
- Sur l'installation d'essai, il faut poser `TRAME_HIDDEN=1`.
