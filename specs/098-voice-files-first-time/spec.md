# 098 — La voix range du premier coup

Demandé le 30/12/2026, après un essai réel en production : en appel, « le formatage de la date bloquait » et
une collection était difficile à créer.

## Constats

- Un champ jour n'accepte que `2026-12-28`. Avec une heure, des secondes ou un fuseau, tout l'enregistrement
  est refusé, sans dire quelle écriture est attendue. Un montant dit « 12 € » est refusé de la même façon.
- La voix n'a pas l'outil `shape` : elle passe par `delegate`. Mais ses consignes et les réponses des outils
  lui disent d'appeler `shape`, et Trame répond alors que cet outil n'existe pas.
- Aucune trace d'un refus : la cause ne se retrouve pas après coup.

## Critères

- **C1** Date : heure, secondes, fuseau, espace à la place du `T`, `28/12/2026`, `28.12.2026` sont compris, pour un jour,
  un moment ou une période. Ce qui a deux sens (`03/04/2026`) est refusé.
- **C2** Montant et nombre : `12 €`, `12 euros`, `1 234,50 €`, `EUR 12`, `80 kg` si l'unité est celle du champ. Une autre
  monnaie que celle écrite n'est jamais devinée ; `1.999` et « entre 12 et 15 € » sont refusés.
- **C3** Case et choix : « oui », « non », la casse et les accents d'une option.
- **C4** Un refus dit l'écriture attendue à l'assistant.
- **C5** En appel, aucune consigne ni réponse ne nomme `shape` ; s'il est appelé quand même, la demande passe à `delegate`.
- **C6** Chaque refus laisse une trace technique : porte, outil, code, sorte de champ. Jamais une valeur, un nom ni une phrase.
- **C7** Le chat, l'appel, MCP et l'API écrivent par le même chemin et comprennent la même chose.
- **C8** De vrais appels sur un compte neuf : dépense datée, tâche avec l'heure, collection créée après le « oui ».
