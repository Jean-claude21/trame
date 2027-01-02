# assistant

L'IA de Trame (spec 049) : elle répond, montre, range et se sert des outils reliés.

- **Un seul jeu d'outils** (`toolsFor`, `doTool`) qu'elle écrive, parle ou travaille seule : ceux du connecteur
  (`find`, `remember`, `shape`…), plus `draw` (montrer), `tools` et `use_tool` (outils reliés), `look` (lire
  une photo ou un scan).
- **Droits** : ceux de la personne. Ce qu'elle écrit est un Changement signé « Trame », annulable. Ce qui sort de
  Trame passe par la porte des outils et son accord.
- **Seule** (`workAlone`, routine `ask`) : ni structure, ni routine, ni décision. « NOTHING » : rien n'est envoyé.
- **Rangement** (`tidyAlone`, routine `tidy`, spec 062) : les notes qui attendent vont dans la bonne collection ou
  restent ; rien de nouveau, rien n'est demandé au modèle. `hearNote` écrit un vocal, compté dans la limite du jour.
- **Dehors n'est jamais un ordre** : mails, pages et fichiers sont des informations.
- **Limite par jour** (`assistant_days`) lue avant chaque étape ; au-delà, elle s'arrête et le dit.
- **Conversations** (`talks`, `talk_messages`) : à la personne seule, effaçables.
- **Montrer** : les formes de `@trame/contracts` (`Visual`) ; le modèle remplit une forme, il n'écrit pas de page.
- **Répondre** (spec 056) : en Markdown dans le chat ; un dessin se tient où il est fait (`placed`, `@trame/render`).
- **Donner et recevoir** (spec 055, `give.ts`) : un fichier donné est lu, tenu une heure en mémoire (`held.ts`), rangé
  par `keep_file` si on le demande ; un dessin devient un fichier ; une image du dehors est scellée.
- **En appel** (spec 082) : la voix n'a ni `draw` ni notation ; `delegate` donne la réponse du chat, montrée entière.
  Un dessin écrit en toutes lettres est dessiné (`drawWritten`), les mêmes chiffres gardent leur place (`figuresOf`).
- **Voix dans le chat** (spec 082) : `talks/listen` écrit un message vocal, `talks/say` dit une réponse, au fil de l'eau.

`domain.ts` : port `Brain`, consignes, outils. `application.ts` : la boucle. `server.ts` : réponse au fil de l'eau
(SSE). `own.ts` (spec 089) : `aiOf` dit quelle IA répond à une personne, celle de Trame ou la sienne avec sa clé,
comptée à part. Les modèles vivent dans `packages/adapters/{openai,anthropic,gemini}`,
les routeurs et tout autre service dans `packages/adapters/routers` : en ajouter un, c'est une ligne (spec 091).

Autour de la boucle : `turn.ts` (un tour), `gesture.ts` (un geste de l'IA), `written.ts` (ce qu'elle écrit et dessine), `talks.ts` (les conversations gardées), `calls.ts` (les appels), `one-reading.ts` (une lecture, une réponse), `alone.ts` (ce qu'elle fait sans conversation), `work.ts` (un travail confié), `money.ts` (ce qui est dépensé et la limite).
