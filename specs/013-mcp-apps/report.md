# 013 · Rapport

Preuve : `features/connector/connector.test.ts` (test « serves the screens »), essai dans le
navigateur avec un hôte d'essai qui suit le protocole MCP Apps (`ui/initialize`, résultat d'outil,
`tools/call`, `ui/open-link`, taille), captures dans `proofs/`.

| #   | Résultat | Preuve                                                                                                                                                |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅ test  | trois ressources, type `text/html;profile=mcp-app`, CSP vide, aucune adresse `http` dans les pages                                                    |
| C2  | ✅       | liste des projets (dates et montants en français), clic sur une ligne → `ui/open-link` vers la fiche ; fiche avec provenance et fichier (`01`, `02`)  |
| C3  | ✅       | changement proposé, « Refuser » cliqué dans l'écran → `decide` → « Refusé : rien n'a changé. » (`03`, `04`) ; Pia (rôle proposer) n'a pas les boutons |
| C4  | ✅       | fichier choisi, app Maison, « Déposer » → `upload` → message traduit ; le même fichier une seconde fois → « déjà dans Trame » (`05`, `06`)            |
| C5  | ✅ test  | chaque outil garde sa réponse texte complète ; `upload` sans fichier explique à une IA sans écrans comment faire                                      |
| C6  | ✅       | anglais et thème sombre suivis (`02`, `07`), 390 px (`05`, `07`)                                                                                      |

Dit franchement :

- **L'hôte de l'essai est le mien** (une page qui joue le rôle de Claude.ai ou ChatGPT). L'essai dans
  une vraie IA demande l'adresse https de staging ; à faire au déploiement (019).
- Pour l'essai du dépôt, le fichier a été placé dans le champ par script (une boîte de dialogue du
  système ne se pilote pas) ; le clic sur « Déposer » est réel.
- En local, les originaux vont dans un dossier et non dans le Drive : le message « est dans ton
  Drive » décrit la production.
- Le fichier d'essai `devis-electricien.txt` reste dans l'espace Foyer de la base locale.
