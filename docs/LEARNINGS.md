# Leçons de Trame

Une leçon concrète par travail important, sans secret ni donnée personnelle.

- 2026-12-20 · Un Postgres local en français fait échouer les tests qui lisent le message d'erreur
  RLS : régler `lc_messages = 'C'` sur la base de test, comme en CI.
- 2026-12-20 · testmail peut ne rien recevoir alors que Resend dit « delivered » : pour prouver un
  envoi réel, lire l'e-mail chez l'expéditeur (`GET /emails/{id}` : état et texte envoyé).
- 2026-12-20 · Un script de preuve à la racine du monorepo ne résout pas les paquets : le placer dans
  l'app qui a les dépendances (`apps/server/scripts/`).
- 2026-12-20 · Une annulation par numéro de version bloque à tort : annuler un changement récent
  fait monter la version, et l'ancien ne s'annule plus. Comparer le contenu laissé par le changement.
- 2026-12-20 · Vérifier une proposition sans l'écrire : l'appliquer dans un `savepoint`, puis
  `rollback to savepoint`. Les mêmes règles servent à la proposition et à l'acceptation.
