# access

Accès (specs 016, 039) : tout ce qui lit ou écrit à la place de la personne. Une IA se branche par OAuth
(feature `connector`), un programme par une **clé** gardée ici. Mêmes droits, même limite, même relecture,
même pause, même porte (le connecteur MCP).

- **Droits app par app** : rien, lire, modifier ; jamais au-delà du rôle de la personne.
- **À relire** : ce que l'accès écrit arrive « à vérifier » ; il ne confirme jamais ses propres valeurs.
- **Limite par jour** : chaque geste est compté sur la ligne de l'accès ; vide, pas de limite.
- **Clé** `trm_…` d'un seul espace, montrée une fois : seule son empreinte SHA-256 est gardée, avec ses
  quatre derniers caractères. « Nouvelle clé » arrête l'ancienne. Une clé ne touche ni la structure, ni les
  routines, ni les décisions.
- Donner une clé, la régler, la retirer : des Changements (`access.create`, `access.update`,
  `access.revoke`), acceptés seulement depuis ces routes, annulables.

Trame n'appelle jamais un programme : il vient quand il veut, ou l'assistant suit sa propre tâche planifiée.
