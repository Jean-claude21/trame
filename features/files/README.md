# files

Files of a space (D5): the original lives in the Drive of the person who dropped it, at
My Drive › Trame › <App>; Trame keeps the reference, the fingerprint, the read text and versions.

- `domain.ts`: limits, the Drive folder path, which originals show in the page (never HTML or SVG),
  text kept for search.
- `ports.ts`: `DriveClient` (the person's Drive), `LocalStore` (a folder, development and tests),
  `PdfReader`.
- `application.ts`: connect and disconnect the Drive (refresh token sealed by the vault, bound to
  the account), drop an original (stored, fingerprinted, read, held as an upload), and what the
  pipe calls: `file.add`, `file.version`, `file.forget` and their undo. Reading: the list with uses,
  one file with the entries using it, the bytes from the owner's Drive (marked missing when gone).
- `server.ts`: `/v1/me/drive`, `/auth/drive/callback`, `POST /v1/spaces/:id/uploads`,
  `GET /v1/spaces/:id/files[/:file[/content]]`.
- `migrations/`: `drive_links`, `uploads`, `files` (one live file per fingerprint in a space).

A drop stores bytes, then the Change `file.add` makes the file exist (undoable, proposable). Trame
never deletes anything in the person's Drive.

Around it: `drive.ts` (the person's Drive and its shelf), `upload.ts` (a file given), `changes.ts` (a file in a Change, and its undo).
