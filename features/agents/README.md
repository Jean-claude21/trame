# agents

Agents (spec 016): outside programs with a limited key of one space.

- **Clé** `trm_…` montrée une fois ; seule son empreinte SHA-256 est gardée, avec ses quatre
  derniers caractères pour la reconnaître. « Nouvelle clé » arrête l'ancienne.
- **Droits app par app** (rien, lire, proposer, modifier), jamais au-delà du rôle de qui a donné la
  clé. Pas de notes, pas de nouvelle app, pas de routine, pas de décision.
- **Limite par jour** comptée à chaque geste ; **pause** en un geste.
- Donner une clé, changer droits, limite, adresse ou pause, retirer : des Changements
  (`agent.create`, `agent.update`, `agent.revoke`), acceptés seulement depuis ces routes.
- **Réveil** : une routine appelle l'adresse de l'agent avec un numéro ; l'agent lit la consigne
  avec sa clé (`GET /v1/agent/wakes/:id`). Aucun secret partagé n'est gardé.

L'agent passe par le connecteur MCP, la même porte que les IA du chat.
