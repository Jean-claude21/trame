# Rapport 060

| N°  | Verdict    | Preuve                                                                                              |
| --- | ---------- | --------------------------------------------------------------------------------------------------- |
| C1  | Réussi     | `connexion.png`, `inscription.png`                                                                  |
| C2  | Réussi     | `nouveau.png`, `identity.test.ts` ; sans la case, le compte n'est pas créé                          |
| C3  | Réussi     | parcours au navigateur : deuxième entrée dans le même espace, sans étape                            |
| C4  | Réussi     | `identity.test.ts`                                                                                  |
| C5  | Réussi     | `identity.test.ts`, `refus-telephone-anglais.png`                                                   |
| C6  | Réussi     | `identity.test.ts` (invitation gardée)                                                              |
| C7  | Réussi     | `reglages.png`, `identity.test.ts`                                                                  |
| C8  | Réussi     | `identity.test.ts`                                                                                  |
| C9  | Réussi     | test de l'adaptateur : `openid email profile` seulement ; confidentialité et cookies, deux langues  |
| C10 | Réussi     | `telephone-sombre.png`, `refus-telephone-anglais.png`, aucun débordement                            |
| —   | Non essayé | le vrai Google : les adresses de retour ne sont pas encore enregistrées dans la console de l'auteur |

Les essais au navigateur passent par un remplaçant local de Google, absent en production.

Défaut trouvé et corrigé en chemin : un formulaire envoyé avant que la page soit prête mettait le mot de passe dans
l'adresse. Tous les formulaires d'entrée sont maintenant en `POST`.
