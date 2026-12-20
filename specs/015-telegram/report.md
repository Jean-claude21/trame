# 015 · Rapport

Tests : `features/messenger/messenger.test.ts` (10, vraie base) et
`packages/adapters/telegram/telegram.test.ts` (2) ; suite entière 25 fichiers, 146 tests verts.
Console vérifiée en local avec le bot de développement (webhook appelé à la main avec le secret
local) ; le vrai bot attend son jeton (voir « Reste »).

| #   | Critère                                                                       | Résultat | Preuve                                                          |
| --- | ----------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| C1  | code, lien vers le bot, liaison, état « relié »                               | réussi   | test C1 ; `01-code-a-envoyer`, `02-relie-espace`                |
| C2  | texte → note de l'espace, signée, bot « Gardé »                               | réussi   | test C2 ; historique local : `messenger applied` avec la phrase |
| C3  | photo / document → fichier + légende en note ; sans stockage, dit franchement | réussi   | tests C3 (deux cas)                                             |
| C4  | compte inconnu : rien, le bot explique                                        | réussi   | test C4                                                         |
| C5  | mauvais secret 401 ; même message deux fois = une note                        | réussi   | test C5 ; `curl` sans secret → 401 en local                     |
| C6  | routine vers Telegram ; sans liaison, échec dit                               | réussi   | test C6 (`messenger_not_linked`, raison traduite dans Routines) |
| C7  | espace d'arrivée, délier ; après déliaison rien                               | réussi   | tests C7 ; `02-relie-espace`                                    |
| C8  | sans jeton : « pas encore branché », rien ne casse                            | réussi   | test C8 (statut, code refusé 409, webhook 401)                  |
| C9  | FR/EN, bureau et 390 px ; étape cochée à l'accueil                            | réussi   | `03-bienvenue`, `04-bienvenue-note`, `05-services-en-bureau`    |

## Ajouté en route

- **L'accueil « Bienvenue »** de la maquette n'existait pas : un compte neuf voyait un accueil vide.
  Il montre maintenant les trois étapes, cochées d'après l'état réel (IA branchée, Telegram relié,
  première note), et les notes en attente ; il laisse la place à l'accueil habituel dès la première
  app ou la première entrée rangée.
- **Services** regroupe Telegram et Drive comme la maquette (Drive était une section à part ; son
  contenu est gardé tel quel, présenté en ligne avec logo et état).
- Le canal `messenger` est ajouté aux routines (base, console, geste `schedule`).

## Reste

- Le **vrai bot** : il faut son jeton (`TRAME_TELEGRAM_TOKEN`), créé par le propriétaire chez
  @BotFather. Au démarrage, Trame enregistre lui-même le webhook sur l'adresse https publique.
  Les critères C1 à C3 seront refaits avec le vrai bot sur staging à ce moment-là.
