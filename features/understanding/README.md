# understanding

Ce que chaque collection veut dire pour une personne (spec 101).

- **À qui** : à la personne seule (`meanings`), même dans un espace partagé. La collection n'est jamais modifiée.
- **Un sens** : une phrase, des rôles génériques (`ROLES`), les champs qui le prouvent, un état.
- **Apprendre** (`learn`) : la forme d'abord, sans aucune fiche ; puis cinq fiches au plus, là où rien d'intime n'a
  été vu. L'IA n'a qu'un geste, et sa réponse est tenue contre les vrais champs (`heldAgainst`).
- **Quand** (`startLearning`) : deux minutes après une écriture, pour qui a écrit. Seul ce qui a changé est relu :
  la forme, ou le passage à 5, 10, 20 et 40 fiches. Rien n'interroge la base.
- **La parole de la personne** (`answerMeaning`) : confirmer, écrire le sien, accepter ou laisser de côté. L'IA ne
  réécrit jamais dessus.
- **Droits** : `alone` coupé, ce qui était deviné est oublié. `private` attend un oui ; `left_out` n'est jamais lu.
- **Donné** (`meaningLines`) à l'assistant de Trame et aux assistants de la personne, jamais à un programme.

`domain.ts` : rôles, formes, consigne. `application.ts` : la vie d'un sens. `server.ts` : `/v1/me/understanding`,
`/v1/spaces/:id/meanings`. L'IA vient d'un port (`Reader`), branché dans `apps/server`.
