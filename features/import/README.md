# import

A Jarvis export brought into a space (spec 020, decision D9).

- `POST /v1/spaces/:id/import` with the export's `.zip` as `file`: `?preview=1` says what would be
  made (the app, each type with its count and fields, notes, links, files) and writes nothing;
  without it, the import runs and answers its report.
- Each Jarvis kind becomes a type of a new app « Jarvis »; a `note` stays a note. Fields are
  deduced from the values seen (date, number, choice, short or long text); the origin (said, read,
  inferred) becomes the value's provenance. Values no field holds are written in the text.
- Links under « ## Liens » become link fields, one per role and target kind; a link to or from a
  note stays in the text. The file beside an entry is deposited like any file of the space.
- A type name taken in the space becomes « … (Jarvis) »; nothing that exists is changed.
- Everything goes through `submitChange`, in batches of at most 200 operations: app and types,
  link fields, entries, links. Each batch is a Change in the history, undoable.

No table of its own. Needs the right to modify the space (`edit`).
