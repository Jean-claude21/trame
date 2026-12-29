# Rapport 062

Essais locaux avec la vraie IA et la vraie transcription, le 24/12/2026.

| N°  | Résultat | Preuve                                                                                                                             |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Partiel  | Test du bot de bout en bout avec un faux Telegram ; transcription réelle d'un fichier ogg en français, exacte. Reste un vrai vocal |
| C2  | Réussi   | test « a spoken message becomes a note… »                                                                                          |
| C3  | Réussi   | même test : « Je n'ai pas pu écouter ce message : son enregistrement est gardé »                                                   |
| C4  | Réussi   | `reglage.png`                                                                                                                      |
| C5  | Réussi   | Trois notes : un prêt et une dépense rangés avec date, personne et montant ; « Penser au truc de Léa » restée. 4 secondes          |
| C6  | Réussi   | tests « the notes that wait are filed alone… » et « once a space »                                                                 |
| C7  | Réussi   | Déplacements par un Changement ordinaire (annulable) et conversation « Range mes notes. »                                          |
| C8  | Réussi   | « Trame le range lundi 7 janvier à 21:00. »                                                                                        |
| C9  | Réussi   | test « a spoken message is written out, counted… »                                                                                 |
| C10 | Réussi   | `telephone.png`, aucun débordement ; anglais vérifié par le contrôle des textes, pas à l'œil                                       |

## Limites dites

- Le bot `@jarvisoss_bot` répond et n'a pas d'adresse d'appel : il sera branché sur staging quand la CI pourra tourner.
- Quand la collection d'arrivée n'a pas de champ de texte long, les mots d'origine de la note se relisent dans l'historique.
- Quarante notes au plus par passage.
