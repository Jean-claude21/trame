# calendar

L'agenda de la personne : affiché à côté des fiches datées (spec 017), et suivi dans les deux sens
par les collections qu'elle choisit (spec 050).

- **Lien** : un par compte (`calendar_links`). Seul le jeton de renouvellement est gardé, scellé
  par le coffre et lié au compte ; `writes` dit si elle a autorisé l'écriture. Débrancher le
  supprime et le révoque chez le prestataire. Seule la personne partie au consentement en revient.
- **Lecture** : `GET /v1/me/calendar/events?from&to&tz`, à l'affichage, jamais copiée. 62 jours et
  250 événements au plus. Un événement qui est déjà une fiche n'y paraît pas.
- **Réunion** (spec 084) : invités, lieu, note, lien vidéo. Un événement qui a des invités ne change qu'avec
  `tell`, et ils sont prévenus ; ceux qui restent gardent leur réponse.
- **Suivi** (`calendar_syncs`, `calendar_mirrors`) : une collection, un champ date. `mirror.ts` dit
  comment une date et un événement disent la même chose, et quel côté parle quand ils diffèrent.
  `sync.ts` lit les changements des deux côtés puis écrit chacun de l'autre, un passage à la fois.
- **Déclencheurs** : après chaque écriture de l'espace (`onWrite`), quand le service frappe à
  `POST /v1/calendar/hook` avec le sceau donné, et à l'ouverture de l'agenda. Rien n'interroge.
- **États** : `unavailable`, `off`, `connected`, `broken` (« à reconnecter »), `unreachable`.
- **Développement** : `localCalendar` garde ses événements en mémoire et revient aussitôt.

`domain.ts` : formes et port `CalendarClient`. `application.ts` : lien et lecture. `server.ts` :
routes. L'adaptateur du prestataire vit dans `packages/adapters`.
