# Rapport — 081

Comptes d'essai locaux, agenda local, vraie IA. Les tests sont dans `apps/server/src/everything.test.ts` et `doors.test.ts`.

| Critère | Résultat | Preuve                                                                                             |
| ------- | -------- | -------------------------------------------------------------------------------------------------- |
| E1      | réussi   | test ; vraie IA (« qu'est-ce que j'ai cette semaine ») ; connecteur par OAuth ; route de l'appel   |
| E2      | réussi   | test sur près de quatre mois                                                                       |
| E3      | réussi   | test ; vraie IA (« annule ça », « qu'est-ce qui a changé aujourd'hui »)                            |
| E4      | réussi   | test                                                                                               |
| E5      | réussi   | test                                                                                               |
| E6      | réussi   | test                                                                                               |
| E7      | réussi   | test                                                                                               |
| E8      | réussi   | test ; vraie IA : créé à 15 h, déplacé à 16 h 30, supprimé après « oui »                           |
| E9      | réussi   | test ; vraie IA : espace créé, invitation envoyée après « oui », suppression refusée puis acceptée |
| E10     | réussi   | test ; vraie IA (nom, langue)                                                                      |
| E11     | réussi   | test ; case de l'accès : `access-fr-1280.png`, `access-en-390.png` ; accord : `connect-fr-390.png` |
| E12     | réussi   | test ; connecteur : oui immédiat refusé, accepté ensuite                                           |
| E13     | réussi   | test                                                                                               |
| E14     | réussi   | test ; vraie IA (« ferme mon compte », « une clé pour un programme »)                              |
| E15     | réussi   | le contrôle a trouvé `DELETE /v1/me/identity`, oubliée, dès son premier lancement                  |
| E16     | réussi   | contrôle `generic`                                                                                 |

Trouvé par la vraie IA et corrigé : elle parlait d'un bouton qui n'existait pas ; elle perdait le code d'un message à l'autre ; un oui était
demandé pour une action incomplète ; l'espace nommé à côté était ignoré.

Trouvé sur staging et corrigé : effacer la conversation dans laquelle on parle coupait la suite ; les mots suivants en ouvrent une nouvelle.

Non essayé : un vrai Gmail ou un vrai Notion par le connecteur, et un appel parlé à voix haute (sa route a été appelée directement).
