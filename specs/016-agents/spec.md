# 016 · Agents

Branche `016-agents`. Critères écrits avant les tests. Ce que montrent la maquette (Réglages › IA et
agents, volet d'un agent) et les scénarios S12, S18, S19, S26 : un agent est un programme extérieur
qui reçoit une clé limitée d'un espace. Il passe par la même porte que les IA du chat (MCP), avec
des droits app par app.

Décisions de la spec (D-016) : la clé `trm_…` n'est montrée qu'une fois (seule son empreinte est
gardée) ; créer un agent et changer ses droits sont des Changements (historique, annulable) ; une
routine réveille un agent par son **adresse de réveil**, qui ne reçoit qu'un numéro : l'agent lit la
consigne chez Trame avec sa clé, aucun secret n'est stocké.

## Critères

| #   | Critère                                                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Donner une clé : nom, droits app par app (rien, lire, proposer, modifier), appels par jour au plus, adresse de réveil facultative ; la clé est montrée une fois ; seuls modifier et propriétaire peuvent le faire |
| C2  | La clé n'ouvre qu'un espace ; un agent ne voit que les apps qu'il peut lire (carte, recherche, comptes, fiches, fichiers) et jamais les notes                                                                     |
| C3  | Écrire : modifier → appliqué, proposer → « À toi de décider » ; une app sans droit d'écriture est refusée ; jamais créer d'app, de routine, décider, ni dépasser le rôle de qui a donné la clé                    |
| C4  | Limite par jour : au-delà, refusé avec la raison ; la console montre l'usage du jour                                                                                                                              |
| C5  | Pause en un geste : un agent en pause est refusé ; ses routines le disent ; nouvelle clé : l'ancienne ne marche plus ; retirer : plus rien ne marche                                                              |
| C6  | Chaque réglage (création, droits, limite, pause, retrait) est un Changement visible dans l'historique, annulable ; chaque écrit de l'agent est signé de son nom (« IA et agents »)                                |
| C7  | Routine « Demander à un agent » : à l'heure dite, Trame appelle l'adresse de réveil avec un numéro ; l'agent lit la consigne avec sa clé ; sans adresse ou en pause, la routine dit pourquoi                      |
| C8  | Les IA du chat aussi reçoivent des droits app par app (par défaut, leur droit général), sans jamais dépasser le rôle de la personne                                                                               |
| C9  | Console FR/EN, bureau et 390 px : une seule liste « IA et agents », volet de l'agent (droits, limite, clé, routines, derniers changements, pause, retrait)                                                        |
