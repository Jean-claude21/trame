# structure

The shape of a space: apps (a life domain), types (what an entry is) and their fields.

- `domain.ts`: field kinds (`text`, `date`, `money`, `number`, `choice`, `file`, `link`) and their
  settings, the title rule, compatible kind changes, stable keys, and `guardType`: never two names
  for the same thing (names and other names, then fields). It never guesses meaning; the AI does,
  from every taken name in the map.
- `application.ts`: read the map, preview the guard, create and change apps and types. A close
  type waits for a decision: use the existing one (the name becomes another name) or keep both
  with a reason.
- `server.ts`: `GET /v1/spaces/:id/structure`, `POST /v1/spaces/:id/types/check`.
- `migrations/`: `apps`, `types` (fields as checked JSON), forced row level security through
  `trame_member_role`.

Writes need the `edit` role. Spec 005 routes them through the single pipe (Changements).

Around it: `apps.ts`, `types.ts`, `views.ts`, `skills.ts` create, change, delete and restore each kind; `domain-guard.ts` finds a type close to another, `domain-views.ts` checks a view.
