# calendar

L'agenda (spec 017) : à côté des fiches datées d'un espace, les événements de l'agenda de la
personne, en lecture seule.

- **Lien** : un par compte (`calendar_links`). Seul le jeton de renouvellement est gardé, scellé
  par le coffre et lié au compte. Débrancher le supprime et le révoque chez le prestataire.
- **Lecture** : `GET /v1/me/calendar/events?from&to&tz` lit les événements à l'affichage ; rien
  n'est copié en base. Période de 62 jours au plus, 250 événements au plus.
- **États** : `unavailable` (pas de client configuré), `off`, `connected`, `broken` (accès refusé
  pour de bon : « à reconnecter »), et `unreachable` pour une panne passagère.
- **Développement** : `localCalendar` revient tout de suite du consentement et donne quelques
  événements d'exemple.

`domain.ts` : formes, période, port `CalendarClient`. `application.ts` : lien et lecture.
`server.ts` : routes. L'adaptateur du prestataire vit dans `packages/adapters`.
