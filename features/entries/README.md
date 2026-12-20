# entries

Entries and the single pipe. Every write of a space (entries, apps, types) is a Change: a batch of
operations that applies in full or not at all, proposed or applied, signed (who, through what, the
person's words), and undoable. « À valider » and the history are the same Changes.

- `domain.ts`: values checked by field kind (exact amounts, calendar dates, existing options, file
  references with a role, links), notes (no type: a text, an optional title), provenance (said,
  read, deduced), operations and effects.
- `application.ts`: submit (apply now with `edit`, wait with `propose`, checked in full either
  way), accept (checked again), refuse, undo (last operation first; refused when something changed
  since, naming it), list Changes, list entries, read an entry with its history.
- `server.ts`: `/v1/spaces/:id/changes*`, `/v1/spaces/:id/entries*`.
- `migrations/`: `changes`, `entries` (never removed, only marked deleted), forced row level
  security through `trame_member_role`.
