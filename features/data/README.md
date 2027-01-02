# data

The person's data as a whole (spec 011).

- `GET /v1/me/export`: everything the person can read, as a `.zip` of Markdown. One folder per
  space; one sheet per entry under `App/Type/`, with its markers (`trame_id`, type, dates) in a
  front matter; `Notes/`; `Fichiers/` with the originals Trame can read (250 MB at most, the rest
  listed); `Historique.md`. Written in the person's language.
- `?space=<id>&lists=<list>:csv,<list>:both&rest=1` (spec 128): some lists only, each as Markdown sheets
  (`md`), a table (`csv`) or `both`; their files come along, the rest of the space when asked. `?as=csv`
  gives a format to everything.
- `DELETE /v1/me` with `{ confirm: "SUPPRIMER" | "DELETE" }`: spaces where the person is alone are
  removed with their files; elsewhere the person leaves and the history keeps what was done, not
  who did it. Refused (`account_last_owner`) while the person is the last owner of a space shared
  with others. The Drive link is revoked; originals already in the person's Drive stay theirs.

- `POST /v1/spaces/:space/copy` (`copy.ts`, spec 063) and the routine `copy`: the same sheets (`sheets.ts`) in
  the person's own Drive, one way; `drive_copies` keeps each sheet's place and fingerprint, so only what
  changed is written.

One table of its own; it reads the other features' tables in the person's scope and deletes in the
system scope, in one transaction.
