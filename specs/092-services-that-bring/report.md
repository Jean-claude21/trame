# Rapport — 092 Des services qui rapportent et qui agissent

29/12/2026. Essais en local avec un vrai compte de démonstration, un faux service (aucun envoi réel) et la vraie IA de Trame.

| #                  | Résultat                                                                                | Preuve                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1, C2             | Réussi                                                                                  | `features/services/domain.test.ts` ; à l'écran, [match.png](proofs/match.png)                                                                                     |
| C3                 | Réussi                                                                                  | Deux passages : 3 fiches puis rien ; une nouvelle ligne : une seule fiche en plus                                                                                 |
| C4, C5, C6, C7, C8 | Réussi                                                                                  | `features/services/services.test.ts`, sur une vraie base                                                                                                          |
| C9                 | Réussi                                                                                  | Envoi reçu une fois, avec `CV.txt`, fiche passée à « Postulée ». Un envoi lancé à la main ne repart pas à son heure                                               |
| C10, C11           | Réussi                                                                                  | `services.test.ts`                                                                                                                                                |
| C12                | Réussi                                                                                  | [proposal.png](proofs/proposal.png) : tout ce qui est demandé est montré avant le oui                                                                             |
| C13                | Réussi                                                                                  | [match.png](proofs/match.png), [match-end.png](proofs/match-end.png), [act.png](proofs/act.png), [list.png](proofs/list.png), [phone-en.png](proofs/phone-en.png) |
| C14                | Réussi dans le chat ; assistants prouvés par les tests ; **appel non essayé à la voix** | `features/connector/serving.test.ts` ; l'appel utilise les mêmes outils                                                                                           |
| C15                | Réussi                                                                                  | `scripts/check-generic.mjs` ; deux usages différents dans les tests                                                                                               |

## Trouvé pendant les essais, et corrigé

- L'IA devinait les noms des champs du service. Son réglage est maintenant **essayé sur le vrai service avant d'être proposé** :
  s'il est faux, elle reçoit les vrais noms et recommence.
- Un identifiant inventé par l'IA cassait la conversation. C'est maintenant un refus en mots.
- « Essayer » puis l'heure prévue envoyaient deux fois. Le moment est maintenant consommé.
