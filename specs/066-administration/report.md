# Rapport 066

Le 24/12/2026, en local.

| N°  | Résultat | Preuve                                                                    |
| --- | -------- | ------------------------------------------------------------------------- |
| C1  | Réussi   | `captures/barre.jpg`, `telephone.jpg` ; barre relue avec un compte membre |
| C2  | Réussi   | `administration.test.ts` ; page ouverte avec un compte membre             |
| C3  | Réussi   | `accounts.test.ts` et `administration.test.ts`, par le lien reçu          |
| C4  | Réussi   | test sur une vraie base ; `captures/ensemble.jpg`                         |
| C5  | Réussi   | test ; `%` et `_` cherchés tels quels                                     |
| C6  | Réussi   | test et gestes rejoués à l'écran ; `captures/personnes.jpg`               |
| C7  | Réussi   | test : la liste exacte de ce qui est rendu                                |
| C8  | Réussi   | test ; `captures/connexions.jpg`                                          |
| C9  | Réussi   | débordement 0 ; `captures/ensemble-en-sombre.jpg`, `telephone.jpg`        |
| C10 | Réussi   | adresse lue dans la barre : `/fr/help`                                    |

## Limites dites

- L'adresse n'est pas encore posée sur le serveur (`TRAME_ADMINS`) : personne n'est administrateur en ligne.
- Un compte déjà administrateur sans adresse prouvée redevient membre : « Mot de passe oublié » puis une connexion suffit.
- Les coûts sont ceux que Trame calcule à partir des tarifs qu'elle connaît, pas une facture.
- La liste montre les cinquante comptes les plus récents ; les autres se trouvent par la recherche.
