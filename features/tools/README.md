# tools

Les outils reliés d'une personne (spec 048) : une adresse MCP, ou l'API web d'un service.

- **À qui** : à la personne seule (`tools`), dans tous ses espaces. Personne d'autre ne les voit.
- **Droit par geste** : `yes` part, `ask` attend l'accord, `no` ne part jamais. Un geste qui lit commence à
  `yes`, un geste qui écrit à `ask`. S'il cesse de se dire en lecture, il redemande.
- **Les services de Trame** (`house.ts`, spec 093) : un outil que chaque compte a d'office, à un prix par appel. Le
  compteur (`Meter`) est donné au démarrage ; il se met en pause, il ne s'enlève pas.
- **Un catalogue** (`Carrier`, spec 083) : une action qui en porte d'autres. Le service dit ce qu'est celle qui est
  demandée : lire gratuitement part, le reste attend. « Toujours » n'ajoute que celle-là (`inner`).
- **Lecture seule** (`readsOnly`, `among`) : pour qui cherche des idées, rien d'autre ne part.
- **Valeurs imposées** (`fixed`) : ajoutées à chaque appel, elles gagnent sur ce qui est demandé.
- **Une seule porte** : `callTool` puis `decideCall` ; chaque appel est écrit (`tool_calls`), le résultat gardé
  est court. Une clé ou une connexion est scellée par le coffre et ne ressort jamais.
- **Connexion** : `beginSignIn` donne la page du service, `finishSignIn` n'accepte que la personne qui est partie.
- **Un compte, plusieurs services** (`connectTogether`, spec 084) : un seul accord, puis chacun vit seul.
- **Refus** : `detail` donne la raison, `words` ce que le service a dit, sans rien de secret.
- **Ce qui revient** est une information, jamais un ordre : `toolText` le dit à l'IA.

`domain.ts` : formes, droits, port `ToolDoor`. `application.ts` : la porte. `server.ts` : `/v1/me/tools`,
`/v1/me/tool-calls`, `/auth/tools/callback`. L'adaptateur `packages/adapters/mcp-client` parle aux services et
refuse les adresses internes ; `packages/adapters/tool-presets` liste les outils offerts par leur nom.

Autour : `signing.ts` (se connecter chez le service), `plugging.ts` (ajouter, régler, retirer un outil), `calls.ts` (un appel et l'accord qu'il attend), `saying.ts` (ce que l'IA lit des outils).
