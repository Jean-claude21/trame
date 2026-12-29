# 089 — Rapport, critère par critère

Essais du 29/12/2026, en local, avec de vraies clés OpenAI et Gemini. Aucune clé Anthropic n'était disponible.

| #   | Résultat               | Preuve                                                                                                                                                                             |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Réussi                 | `own.test.ts` : sans clé, l'IA de Trame répond et sa limite compte                                                                                                                 |
| O2  | Réussi                 | `own.test.ts` ; fausse clé refusée pour de vrai par OpenAI, Claude et Gemini ; `key-refused.png`                                                                                   |
| O3  | Réussi                 | `own.test.ts` : ni la réponse, ni la base, ni le journal, ni l'erreur gardée ne contiennent la clé ; la page non plus                                                              |
| O4  | Réussi en partie       | Chat, geste et recherche essayés en vrai ; image par test. Rangement, routines et noms passent par la même porte (`aiOf`), sans essai réel avec une clé personnelle                |
| O5  | Réussi                 | `own.test.ts` : coût à part, arrêt à la limite, limite relevée sans retaper la clé                                                                                                 |
| O6  | Réussi                 | `own.test.ts` : refus, crédit vide, modèle fermé, trop de demandes ; l'IA de Trame ne répond jamais à la place                                                                     |
| O7  | Réussi                 | `own.test.ts` : une autre personne ne lit rien ; une clé déplacée ne s'ouvre pas                                                                                                   |
| O8  | Réussi                 | `own.test.ts` : la clé est effacée au retour ; la suppression du compte emporte la ligne                                                                                           |
| O9  | Réussi                 | `gpt-6-luna` : réponse juste (60 €), dépense ajoutée, recherche avec source. Les trois modèles lisent une image et un PDF                                                          |
| O10 | Réussi                 | `gemini-helium` : mêmes gestes, mêmes résultats, 4 à 11 s. Les trois modèles lisent une image et un PDF                                                                            |
| O11 | Réussi, sans vraie clé | `anthropic.test.ts` : pensée rendue telle quelle, geste, coût, refus, image, PDF ; fausse clé refusée par le vrai service. **Aucune vraie réponse de Claude n'a encore été reçue** |
| O12 | Réussi                 | La conversation commencée avec OpenAI continue avec Gemini, qui en rappelle la première question                                                                                   |
| O13 | Réussi                 | `my-ai.png`, `key-refused.png`, `phone-en.png` : rien ne déborde, aucune erreur, champ au clavier                                                                                  |
| O14 | Réussi                 | Confidentialité, français et anglais : « Le fournisseur de ton IA »                                                                                                                |

## Trouvé en route

- L'adresse courte `/settings?tab=…` n'existait pas. Elle mène maintenant au bon onglet du premier espace.
- La dépense affichée est une estimation : pour Gemini, ce qui est relu est compté au prix plein, donc jamais en dessous.
