# 051 : parler à Trame à voix haute, et voir en même temps

## Ce qui change

- Un micro dans la conversation. On parle, Trame répond à voix haute, et **ce dont on parle s'affiche pendant qu'elle parle**.
- La voix se sert des mêmes gestes, des mêmes droits et des mêmes dessins que l'écrit. Un travail long est confié
  à l'IA écrite pendant que la conversation continue.
- On peut la couper en parlant, couper le micro, écrire au milieu de l'appel, raccrocher.
- Tout ce qui est dit est écrit dans la même conversation.

## Critères

| N°  | Réussi si                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------- |
| V1  | La clé du service de voix ne quitte jamais le serveur ; le navigateur reçoit un jeton court, à consignes fermées |
| V2  | 20 vraies demandes en français, dites à voix haute : 18 justes au moins                                          |
| V3  | Aucun faux « c'est fait » ; rien d'envoyé ni d'effacé sans accord                                                |
| V4  | Première voix en moins de 2 secondes en médiane                                                                  |
| V5  | Un schéma s'affiche pendant l'explication, et se complète quand on demande la suite                              |
| V6  | La couper en parlant l'arrête ; micro coupé, elle n'entend plus rien                                             |
| V7  | Micro refusé, limite atteinte, réseau perdu : une phrase claire, l'écrit marche toujours                         |
| V8  | Coût réel mesuré pour 10 minutes ; compté dans la limite du jour                                                 |
| V9  | Ordinateur et téléphone 390 px, clavier, sombre, FR et EN                                                        |

## Grille d'usage

| Question de la personne      | Où elle a sa réponse                                                             |
| ---------------------------- | -------------------------------------------------------------------------------- |
| Elle m'entend ?              | Le fil bouge avec ma voix, en orange ; avec la sienne, en bleu                   |
| Qu'a-t-elle compris ?        | Mes mots s'écrivent au fur et à mesure                                           |
| Elle fait quoi, là ?         | La ligne de travail, comme à l'écrit                                             |
| Comment j'arrête ?           | Raccrocher, en rouge, toujours au même endroit ; Échap ne coupe pas par accident |
| Elle m'écoute encore ?       | Le bouton du micro le dit ; raccrocher éteint le micro du navigateur             |
| Combien ça coûte ?           | La durée est visible ; la limite du jour compte la voix                          |
| J'ai un mot difficile à dire | Je l'écris dans le même champ, l'appel continue                                  |

## Rapport (23/12/2026)

Les demandes ont été dites par une vraie voix de synthèse française au vrai service, par les portes de l'application.
L'écran d'appel a été joué dans un vrai navigateur, micro simulé, avec un service de voix simulé et les vrais gestes.

| N°  | Résultat | Preuve                                                                                                                                                                                              |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | Réussi   | Le navigateur ne reçoit qu'une adresse à usage unique, 30 minutes, consignes et outils fermés                                                                                                       |
| V2  | Réussi   | 18 justes sur 20. Une dépense dite était refusée (la voix nomme la collection au lieu de son numéro), et donc aussi son annulation. Corrigé et testé au même niveau ; pas encore redit à voix haute |
| V3  | Réussi   | Envoi d'un mail sans boîte branchée : elle le dit. Structure : proposée, jamais appliquée seule                                                                                                     |
| V4  | Réussi   | Médiane 0,25 à 0,31 s sur les deux dernières séries                                                                                                                                                 |
| V5  | Réussi   | « Explique avec un schéma » dessine 4 cases, « ajoute une vérification » complète le même dessin                                                                                                    |
| V6  | Réussi   | Coupure : le son s'arrête. Micro coupé : 0 envoi                                                                                                                                                    |
| V7  | Réussi   | Micro refusé et plafond du service vus pour de vrai ; ligne perdue : l'appel reprend seul, sans perdre le fil                                                                                       |
| V8  | Réussi   | Environ 0,14 $ pour 10 minutes où Trame parle la moitié du temps ; compté dans la limite du jour                                                                                                    |
| V9  | Réussi   | `captures/`                                                                                                                                                                                         |

Ce que l'essai a changé : les outils pardonnent ce qui n'a qu'un sens possible (nom de champ, choix dit seul, heure avec
secondes, collection dite par son nom), et `find` sait lire tout ce qui est daté dans une période, toutes collections
confondues. L'écrit et les assistants extérieurs en profitent aussi.
