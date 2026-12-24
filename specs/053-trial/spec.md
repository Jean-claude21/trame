# 053 : l'essai complet sur staging

Critères écrits avant l'essai. L'essai se fait sur https://trame-staging.kete.digital, avec le compte d'essai, comme une personne.

| N°  | Réussi si                                                                                        |
| --- | ------------------------------------------------------------------------------------------------ |
| E1  | Le site répond dans la version fusionnée, sans erreur dans la console du navigateur              |
| E2  | L'IA intégrée répond à une question sur l'espace, et dessine un schéma demandé                   |
| E3  | Elle crée une collection : la proposition attend, on accepte, elle existe ; on annule, elle part |
| E4  | Une demande avec plusieurs rappels crée les bons rappels, à la bonne heure                       |
| E5  | Un outil relié répond à travers l'IA ; ce qui agit dehors attend un oui                          |
| E6  | À la voix, dans un navigateur : elle répond, dessine pendant qu'elle parle, modifie le dessin    |
| E7  | À la voix : une écriture se fait vraiment, puis s'annule vraiment                                |
| E8  | L'application Windows : raccourci, conversation parlée avec schéma, bilan de fin, réouverture    |
| E9  | L'installateur se télécharge depuis GitHub                                                       |
| E10 | L'agenda se synchronise dans les deux sens avec un vrai compte Google                            |
| E11 | Quand le modèle de voix est au bout de son quota, l'autre prend le relais sans rien demander     |
| E12 | Téléphone 390 px : conversation et compagnon sans débordement                                    |

## Rapport, 24/12/2026

| N°  | Résultat | Constaté                                                                                                                                                                                            |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | Réussi   | Huit écrans, aucune erreur. L'agenda en avait une autour de minuit (heure du serveur) : corrigée                                                                                                    |
| E2  | Réussi   | Total du mois et plus gros poste en 7 s ; schéma des collections, 9 boîtes, en 5 s                                                                                                                  |
| E3  | Réussi   | D'abord échoué (« Nom » au lieu du titre) : corrigé, puis deux demandes sur deux sur staging                                                                                                        |
| E4  | Réussi   | Un rappel, deux moments, demain 9 h et 14 h                                                                                                                                                         |
| E5  | Réussi   | Solde lu chez Treg ; l'appel à un service de météo a attendu un oui, puis a été refusé                                                                                                              |
| E6  | Réussi   | Dans la console en local et dans l'application sur staging : le dessin se fait, puis se modifie à la voix                                                                                           |
| E7  | Réussi   | Dépense de 12,50 € écrite puis retirée, à la voix                                                                                                                                                   |
| E8  | Partiel  | Raccourci, appel, schéma, fermeture et réouverture connectée : vus dans la vraie application. Le bilan de fin et le démarrage avec Windows : le premier vu dans le navigateur, le second pas essayé |
| E9  | Réussi   | `trame-windows.exe`, 1,5 Mo, dans la version `desktop-staging`. Application lancée, installateur non exécuté                                                                                        |
| E10 | Non fait | Google refuse encore l'adresse de staging : l'autoriser demande le compte Google de l'auteur                                                                                                        |
| E11 | Réussi   | Premier modèle refusé, le second a pris le même appel                                                                                                                                               |
| E12 | Réussi   | Aucun débordement ; des étiquettes de flèches se chevauchaient : corrigé                                                                                                                            |

Voix : 20 demandes parlées sur 20 avec la voix de secours (en local), première voix à 0,3 s en médiane.
Coût mesuré : environ 0,02 $ pour six demandes. Le micro était simulé, avec des phrases enregistrées : une vraie voix dans une vraie pièce
reste à essayer.
