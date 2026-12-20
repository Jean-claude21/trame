# 016 · Rapport

Preuves : `features/connector/agents.test.ts` (7 tests, porte MCP, droits, limite, pause, clé,
réveil), `features/connector/connector.test.ts` (droits par app d'une IA), essai dans la console,
captures dans `proofs/`. Suite complète : 23 fichiers, 132 tests.

| #   | Résultat | Preuve                                                                                                                                                               |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | Bob (proposer) refusé (403) ; adresse `http` refusée ; app d'un autre espace refusée ; clé `trm_` montrée une fois, absente de la base et du Changement (`01`, `02`) |
| C2  | ✅ test  | carte réduite à l'espace et aux apps lisibles ; « Loyer » (Comptes) introuvable, note privée invisible, autre espace refusé ; essai réel par MCP avec la clé (`04`)  |
| C3  | ✅       | proposer → « À toi de décider », signé « Service Atelier » par l'API ; modifier → appliqué ; Comptes et notes refusés ; shape, schedule, decide refusés (`07`)       |
| C4  | ✅ test  | limite atteinte : « reached its limit of N calls today » ; usage du jour dans la liste (`03`)                                                                        |
| C5  | ✅       | pause en un geste, refus « is paused », annulation depuis l'historique ; nouvelle clé : l'ancienne rend 401 ; retirée : 401                                          |
| C6  | ✅       | création, réglages, pause, retrait : quatre Changements « agent.* » ; historique « donne une clé à l'agent », « met un agent en pause » (`07`)                       |
| C7  | ✅       | réveil reçu avec un numéro seul, consigne lue avec la clé, mauvaise clé 401 ; en pause, sans adresse, injoignable, retiré : la routine dit pourquoi (`05`, `06`)     |
| C8  | ✅       | IA réglée « Lire » sur une app : écrire refusé, notes gardées par son droit général ; « Proposer » propose ; « Rien » cache l'app ; volet « Par app » (`08`)         |
| C9  | ✅       | liste et volets en français au bureau (`03`, `04`), volet en anglais à 390 px (`09`)                                                                                 |

Corrigé en chemin :

- **Bouton « Nouvelle clé » hors de son cadre à 390 px** : le cadre de la clé grandit avec le bouton.
- **Règles dupliquées** : les styles du volet existaient déjà dans le thème (repris de la maquette) ;
  la copie ajoutée a été retirée.

Dit franchement :

- **Le réveil par https n'est essayé qu'en test** : en local, Trame refuse d'appeler une adresse
  privée (protection), et il n'y a pas encore d'adresse publique. L'essai réel vient avec la mise en
  ligne (019).
- **Historique** : la création d'une routine d'agent s'y lit « demander à un agent … » sans le nom
  de l'agent ; le nom est dans Réglages et dans le volet de l'agent.
- **Un seul serveur** : le compteur d'appels est en base, mais l'horloge des routines suppose
  toujours un seul serveur (D-014).
