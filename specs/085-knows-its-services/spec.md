# 085 — Trame connaît ses services, et range où on veut

Demandé le 27/12/2026 (corrections 61 à 65) : ne plus devoir nommer le service, voir lequel travaille, et choisir l'espace d'une
entrée envoyée par la messagerie.

## Constats

- L'IA reçoit le nom des services reliés, pas ce qu'ils couvrent : elle dit « je n'ai pas accès » sans avoir cherché.
- Pendant un appel à un service, une phrase seule ; ensuite, plus aucune trace.
- « Attend ton accord juste en dessous » est écrit par l'IA dans sa réponse : la phrase reste une fois l'accord donné.
- Une réunion est demandée, acceptée, puis refusée : l'agenda n'était pas relié.
- Un message envoyé par la messagerie arrive dans un seul espace, réglé d'avance.

## Analyse des écrans (mode « Operate », système de design inchangé)

| Question de la personne       | Avant                    | Après                                                         |
| ----------------------------- | ------------------------ | ------------------------------------------------------------- |
| Qui travaille en ce moment ?  | « Je demande à … »       | Le logo, le nom du service et ce qu'il fait                   |
| D'où vient cette réponse ?    | Rien                     | Sous la réponse, le logo, le nom et ce qui a été fait         |
| Est-ce que ça attend encore ? | La phrase reste          | La carte seule le dit, et part avec la réponse                |
| Où va ma note ?               | Toujours au même endroit | Gardée tout de suite, puis un bouton par espace pour déplacer |

## Décisions

- Chaque service dit en une phrase ce qu'il couvre ; un service ajouté à la main le dit par ses notes, sinon par ses actions.
- Avant tout « je n'ai pas accès », l'IA cherche dans ce qui est relié, catalogues compris. Même règle pour le chat, l'appel et le MCP.
- La carte dit ce qui attend ; l'IA dit seulement ce que l'action fera.
- La note est gardée **avant** le choix de l'espace : ne rien toucher ne perd rien, et aucune IA n'est utilisée.
- Déplacer, c'est écrire dans le nouvel espace puis annuler dans l'ancien ; une note déjà rangée ou corrigée ne bouge plus.

## Critères

| #   | Critère                                                                                                               | Preuve      |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------- |
| S1  | Dix demandes réelles sans nommer de service : le bon service est utilisé au moins 9 fois sur 10, jamais « pas accès » | vraie IA    |
| S2  | Une question sans rapport avec les services ne les appelle pas                                                        | vraie IA    |
| S3  | Le MCP et l'appel reçoivent les mêmes phrases                                                                         | test        |
| S4  | Pendant le travail : logo, nom, action ; ensuite, une trace sous la réponse, gardée en rouvrant la conversation       | test, écran |
| S5  | Après l'accord, plus aucune phrase ne dit que cela attend                                                             | vraie IA    |
| S6  | Agenda absent, coupé ou en lecture seule : dit avant de demander le oui, avec le lien pour le relier                  | test        |
| S7  | Un message arrive dans l'espace par défaut, avec un bouton par autre espace où la personne peut écrire                | test        |
| S8  | Un toucher déplace note, vocal et fichier ; la réponse dit où ; on peut encore changer                                | test        |
| S9  | Une note modifiée depuis, un espace quitté, le bouton d'un autre : rien ne bouge, rien ne se perd, c'est dit          | test        |
| S10 | Un seul espace : aucun bouton                                                                                         | test        |
| S11 | Français et anglais, ordinateur et téléphone                                                                          | captures    |
