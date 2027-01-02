# entries

Entries and the single pipe. Every write of a space (entries, apps, types) is a Change: a batch of
operations that applies in full or not at all, proposed or applied, signed (who, through what, the
person's words), and undoable. « À valider » and the history are the same Changes.

- `domain.ts`: values checked by field kind (exact amounts, calendar dates, existing options, file
  references with a role, links), required fields (the title unless set otherwise), provenance
  (said, read, deduced), operations and effects. Every entry is in a collection; `entry.create`
  without one lands in the space's collection for quick notes, and `entry.move` changes an entry's
  collection, same id (spec 021).
- `application.ts`: submit (apply now with `edit`, wait with `propose`, checked in full either
  way), accept (checked again), refuse, undo (last operation first; refused when something changed
  since, naming it), list Changes, list entries, count them per collection (spec 031), read an
  entry with its history.
- `server.ts`: `/v1/spaces/:id/changes*`, `/v1/spaces/:id/entries*`, `/v1/spaces/:id/counts`.
- `migrations/`: `changes`, `entries` (never removed, only marked deleted), forced row level
  security through `trame_member_role`.

Around it: `operations.ts` (what a Change may contain), `applying.ts` (its operations done in one transaction), `undo.ts`, `impact.ts` (what it touches), `values.ts` (values checked), `reading.ts` (lists, one entry, search), `kept.ts` (rows and their shape).
