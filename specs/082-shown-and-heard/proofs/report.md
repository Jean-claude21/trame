# Rapport — 082

Comptes d'essai locaux, vraie IA, vraie ligne vocale. Les phrases sont dites par une voix de synthèse dans un micro simulé.
Tests : `features/assistant/assistant.test.ts` (« 082: »), `packages/render/render.test.ts`.

| Critère | Résultat         | Preuve                                                                                                          |
| ------- | ---------------- | --------------------------------------------------------------------------------------------------------------- |
| E1      | réussi           | `services-en-1280.png`, `services-en-390.png`                                                                   |
| E2      | réussi           | `add-fr-1280.png`, `services-en-390.png`                                                                        |
| E3      | réussi           | navigateur : « TACHES » trouve Todoist ; « zzz » propose d'ajouter                                              |
| E4      | réussi en partie | les réglages d'avant sont tous là ; aucun vrai compte Google, Notion ou Telegram n'a été connecté ici           |
| E5      | réussi           | `services-from-chat-fr-1280.png` ; Échap ferme                                                                  |
| E6      | réussi           | vraie voix : plan 3/3, tableau 3/3, schéma 3/3, liste 3/3 ; graphique 38/38 par la moitié écrite (voir dessous) |
| E7      | réussi           | test ; aucune notation dans les appels essayés                                                                  |
| E8      | réussi           | test                                                                                                            |
| E9      | réussi           | test ; vraie IA : mêmes chiffres, même place ; `one-drawing-fr-1280.png`                                        |
| E10     | réussi           | test                                                                                                            |
| E11     | réussi           | vraie voix : 5 s entre l'envoi et le premier son de la réponse ; `voice-message-fr-390.png`                     |
| E12     | réussi           | test ; navigateur : écouter puis arrêter                                                                        |
| E13     | réussi           | navigateur : silence, micro refusé ; test : limite du jour                                                      |
| E14     | réussi           | contrôle `strings` ; captures en deux langues et deux tailles                                                   |

Trouvé par les vrais appels et corrigé :

- la voix disait « ton diagramme s'affiche » alors que rien n'était montré : chaque recherche lui dit maintenant que l'écran est vide ;
- la voix récitait une liste au lieu de la montrer ;
- la moitié écrite annonçait un graphique sans le dessiner, en appel et dans le chat : lire des chiffres « en graphique » lui semblait
  l'avoir fait. Le résultat le dit, un dessin écrit en toutes lettres est dessiné pour de vrai, et un manque est signalé une fois ;
- dans la fenêtre Windows, la réponse s'ouvrait par sa fin.

Non essayé : un vrai microphone et de vrais comptes de services.
