# 067 : essai de bout en bout des specs 059 à 066 sur staging

Critères écrits avant l'essai. L'essai se fait sur https://trame-staging.kete.digital, comme une personne.

| N°  | Réussi si                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------- |
| T1  | Le site répond dans la version fusionnée ; page publique, connexion et console sans erreur dans le navigateur |
| T2  | `/` mène à `/fr` ou `/en` ; les dix pages d'aide répondent ; staging se cache des moteurs                     |
| T3  | Un nouveau compte voit les premières étapes, demande une première app à l'IA, l'accepte, et elle existe       |
| T4  | Un compte ancien accepte les nouvelles conditions puis retrouve ses données                                   |
| T5  | Un vrai appel : la voix répond, la mascotte s'affiche, le temps est compté dans les minutes du mois           |
| T6  | Le rangement quotidien, lancé à la main, range une note, et son changement s'annule                           |
| T7  | Un membre ne voit pas l'administration ; un compte administrateur à l'adresse prouvée la voit                 |
| T8  | Sans boutique ni Google branchés : aucune limite, aucun prix, aucun bouton mort                               |
| T9  | Le bot Telegram est joignable par staging, et refuse un message sans sa signature                             |
| T10 | Un message vocal envoyé au bot devient une note mot pour mot                                                  |
| T11 | Une notification arrive sur un vrai téléphone                                                                 |
| T12 | Connexion Google, copie dans le Drive, paiement Chariow : avec les vrais services                             |
| T13 | 390 px : page publique, accueil, appel et réglages sans débordement                                           |

## Rapport, 24/12/2026

| N°  | Résultat | Constaté                                                                                                                                           |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Corrigé  | Douze écrans vus. L'historique avait une erreur : ses heures étaient écrites par le serveur, à son fuseau                                          |
| T2  | Réussi   | `/` mène à `/fr` ou `/en` selon le navigateur ; 20 pages répondent ; « Les forfaits » absente sans boutique, comme prévu ; `robots.txt` ferme tout |
| T3  | Réussi   | Proposition affichée en 8,4 s, acceptée, l'app « Candidatures » existe                                                                             |
| T4  | Réussi   | Accès refusé avant l'accord (403), puis 9 collections et 21 entrées retrouvées                                                                     |
| T5  | Réussi   | Vrai appel avec un micro simulé : réponse à 13,9 s de l'ouverture, graphique à l'écran, 18 s comptées                                              |
| T6  | Réussi   | En 9 s : la perceuse prêtée et la peinture à 42,50 € rangées, la note floue laissée ; un clic remet les trois notes                                |
| T7  | Partiel  | Le membre reçoit un refus et ne voit pas le bouton. L'administrateur reste à voir : il doit prouver son adresse                                    |
| T8  | Réussi   | Aucune limite, aucun prix, aucune offre                                                                                                            |
| T9  | Réussi   | L'adresse du bot est posée par staging, sans erreur ; un message sans signature est refusé (401)                                                   |
| T10 | Non fait | Demande un vrai compte Telegram                                                                                                                    |
| T11 | Non fait | Demande un vrai téléphone                                                                                                                          |
| T12 | Non fait | Attend les adresses de retour chez Google et les produits dans la boutique                                                                         |
| T13 | Réussi   | Accueil, appel, réglages, historique, fichiers : aucun débordement                                                                                 |

Correction : tout ce qui dépend de l'heure de la personne (historique, bonjour et date de l'accueil, échéances, prochaines
routines, rangement, copie, forfait, administration) se dessine sur son appareil. Vérifié avec un navigateur réglé sur un autre
fuseau que le serveur.
