# 016 · Tâches

- [x] `features/agents` : domaine (droits, limite, adresse de réveil), migration avec RLS, clé `trm_`
      gardée en empreinte
- [x] Opérations `agent.create/update/revoke` dans le tuyau unique, réservées aux routes des agents,
      avec leur annulation ; « Nouvelle clé » hors Changement
- [x] Porte MCP : une clé ouvre l'agent ; pause et limite par jour refusées avec la raison
- [x] Droits app par app dans chaque geste (carte, recherche, comptes, fiches, fichiers, écrits) ;
      jamais de notes, de structure, de routine ni de décision pour un agent
- [x] Droits app par app pour les IA du chat (migration `connector/0002`)
- [x] Routine « Demander à un agent » : réveil par adresse https, lecture de la consigne avec la clé
- [x] Console : agents dans « IA et agents », volet de l'agent, volet « Par app » d'une IA, routine,
      historique, erreurs traduites FR/EN
