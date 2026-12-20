# 012 · Rapport

Preuve : `features/connector/connector.test.ts` (3 tests sur une vraie base), un vrai client OAuth
et MCP lancé contre la console locale (`proofs/05-real-client-run.txt`), captures dans `proofs/`.

| #   | Résultat | Preuve                                                                                                                                                                      |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | test : métadonnées, inscription, PKCE, consentement, code à usage unique (rejeu refusé), jeton d'une heure, renouvellement qui tourne (l'ancien refusé) ; navigateur (`01`) |
| C2  | ✅       | test : sans jeton ou jeton faux → 401 avec `www-authenticate` ; `initialize` (serveur « trame »), sept outils                                                               |
| C3  | ✅       | carte réelle de la base locale (Personnel, Foyer, apps, types, champs, notes en attente) ; recherche « peintre » identique à la console (`05`)                              |
| C4  | ✅ test  | `count` : 2 factures, somme 202,40 EUR, 82,40 EUR filtré ; `show` : valeur avec « said », historique ; fichier : texte lu et fiche qui l'utilise                            |
| C5  | ✅       | note écrite par le client réel, signée « Claude (essai local) · dans le chat · pour Ada Lovelace » avec la phrase dite, annulable (`04`) ; `shape` proposé puis accepté     |
| C6  | ✅       | test : l'IA de Pia ne voit pas l'espace d'Ada, plafonnée à « proposer » dans Maison ; Proposer ne tranche pas ; Lire refuse l'écriture ; pause → 401 ; déconnexion → 401    |
| C7  | ✅       | réglages : adresse et trois étapes, IA connectée avec son droit et sa dernière utilisation, pause et droit changés depuis l'interface (`02`, `03`)                          |
| C8  | ✅       | anglais, 390 px sans débordement (`06`, `07`) ; refus → l'IA reçoit `access_denied` (`08`) ; console sans erreur de la page en cours                                        |

Choix assumés, dits franchement :

- **Sept gestes sur huit.** `schedule` (programmer un rappel ou une routine) n'a rien à piloter tant
  que les routines n'existent pas : il arrive avec la 014.
- **Le droit de l'IA vaut pour tous les espaces**, toujours plafonné par le rôle de la personne. La
  maquette règle ce droit app par app : ce réglage fin vient avec les agents (016), qui partagent le
  même modèle de droits.
- **Pas d'écran MCP Apps ici** : c'est la spec 013. Les réponses sont du texte, ce qui marche dans
  toutes les IA.
- **Essai avec Claude.ai lui-même** : il faut une adresse publique en https (le tunnel ou le
  staging). Le client utilisé ici suit le même protocole (inscription, PKCE, consentement, jeton,
  JSON-RPC) ; l'essai dans Claude.ai se fera sur staging.
- Pendant l'essai, la carte de consentement restait vide le temps que le serveur réponde : elle
  affiche maintenant « Lecture de la demande… ».
