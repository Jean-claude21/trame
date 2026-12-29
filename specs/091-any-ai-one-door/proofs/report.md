# 091 — Rapport, critère par critère

Essais du 29/12/2026, en local. **Aucune clé de routeur n'était disponible** : les routeurs ont été essayés jusqu'au refus
d'une fausse clé, et le format commun avec de vraies clés OpenAI et Gemini, par « Un autre service ».

| #   | Résultat             | Preuve                                                                                                                                                                     |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Réussi               | Vraies listes : RodiumAi 111 modèles, OpenRouter 424, Vercel 235, avec fabricants et prix ; `rodiumai-models.png`                                                          |
| R2  | Réussi               | Fausse clé refusée par les trois vrais services ; le choix d'avant reste en place ; `key-refused.png`                                                                      |
| R3  | Réussi en partie     | Vraies clés, deux services : réponse juste (60 €), dépense ajoutée, graphique, suite de la conversation, image. Le PDF est lu par OpenAI, refusé par Gemini dans ce format |
| R4  | Réussi               | `routers.test.ts`                                                                                                                                                          |
| R5  | Réussi               | `routers.test.ts` : coût dit, jetons, arrondi au dixième, sans décompte                                                                                                    |
| R6  | Réussi               | `own.test.ts` ; `rodiumai-models.png`                                                                                                                                      |
| R7  | Réussi, en imitation | `routers.test.ts` : image, PDF et recherche passent par le petit modèle du même routeur, avec la même clé                                                                  |
| R8  | Réussi               | `own.test.ts` ; essai réel : `http`, `localhost`, `127.0.0.1`, `169.254.169.254`, adresse sans IA ou inconnue, toutes refusées ; `another-service.png`                     |
| R9  | Réussi               | `own.test.ts`                                                                                                                                                              |
| R10 | Réussi               | `own.test.ts`                                                                                                                                                              |
| R11 | Réussi               | `own.test.ts`                                                                                                                                                              |
| R12 | Réussi               | Chercher, puis choisir au clavier ; téléphone en anglais ; rien ne déborde ; `my-ai.png`, `phone-en.png`                                                                   |
| R13 | Réussi               | Confidentialité, français et anglais                                                                                                                                       |
| R14 | **Pas fait**         | Il faut une clé RodiumAi avec du crédit, que seule la personne peut créer                                                                                                  |

## Trouvé en route

- `gpt-6-luna` refuse les outils dans ce format tant que le raisonnement n'est pas coupé. L'adaptateur apprend ces
  réglages des refus du service, et la clé est désormais essayée avec un outil.
- Deux demandes simultanées : la seconde n'apprenait pas le réglage. Corrigé, avec son test.
- Les modèles « automatiques » des routeurs n'ont pas de prix publié : ils ne sont pas proposés, la limite ne tiendrait pas.
