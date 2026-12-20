# 014 · Rapport

Preuves : `features/routines/domain.test.ts` (horloge, fuseaux, patch),
`features/entries/routines.test.ts` (tuyau, envoi, horloge, échecs),
`features/connector/connector.test.ts` (geste `schedule`), essai dans la console, captures dans
`proofs/`.

| #   | Résultat | Preuve                                                                                                                                         |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅ test  | lire refusé (403) ; Pia propose, Ada accepte, la routine parle à Pia ; pause, suppression et création annulées                                 |
| C2  | ✅ test  | 07:00 Paris = 06:00 UTC, puis 05:00 UTC après le passage à l'heure d'été ; 7,5 h refusé ; pause → pas de réveil                                |
| C3  | ✅ test  | « Trame : rappel » avec le texte ; prochain réveil après, toujours à l'heure pile ; un second passage ne renvoie rien                          |
| C4  | ✅ test  | « Toiture : Échéance 2027-01-19 (dans 30 jours) », « Peinture » absente ; jour sans échéance → état « nothing », aucun e-mail                  |
| C5  | ✅ test  | brief de Pia en anglais, sans les changements (elle ne décide pas) ; la carte de l'IA commence par le message, une seule fois (`08`)           |
| C6  | ✅ test  | `next()` connaît la nouvelle routine plus tôt ; au démarrage sans table, le serveur reste en marche (vu en local, corrigé)                     |
| C7  | ✅       | Pia retirée : « not_a_member » affiché et rejouable ; Léo (lire) voit, ne réessaie pas (403) ; console : « Envoyé », « Rien à envoyer » (`03`) |
| C8  | ✅ test  | liste « every day at 08:00 (Europe/Paris)… », création, pause, une IA « proposer » propose la suppression                                      |
| C9  | ✅       | volet échéance et brief avec aperçu (`01`, `02`), pause + Annuler (`04`), historique FR/EN (`05`, `07`), anglais bureau (`06`)                 |

Corrigé en chemin :

- **Patch sans valeurs par défaut** : `RoutineInput.partial()` gardait les défauts de zod ; une
  pause écrivait aussi `timeZone: Europe/Paris`. `RoutinePatch` est maintenant explicite, avec un test.
- **Horloge au démarrage** : une table absente (migration pas encore passée) arrêtait le serveur ;
  l'erreur est maintenant consignée et l'horloge réessaie à l'heure suivante.
- **Volets sur téléphone** : la barre du bas recouvrait les boutons de tous les volets (défaut
  ancien) ; elle se cache quand un volet est ouvert.

Dit franchement :

- L'horloge garde le prochain réveil en mémoire : c'est juste avec **un seul serveur**. Si la
  production en lance plusieurs, il faudra une tâche planifiée externe (019).
- En local, l'e-mail va dans la boîte de développement ; le vrai envoi passe par le service
  d'e-mail de staging et de production, déjà configuré.
- Les heures sont pleines (07:00, pas 07:30) : c'est la règle de sommeil de la base (D-014).
