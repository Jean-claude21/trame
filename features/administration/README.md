# Administration

The platform's own space (spec 066, D-064): who uses Trame, what it costs, what is sold, what is
connected. For the addresses of `TRAME_ADMINS`, once proved (accounts, `requireAdmin`).

- It counts; it never reads. No query here returns a title, a text, a file or a conversation.
- An administrator can offer a period or minutes, and stop a period. Each act is a line of the
  journal, with who did it and for whom.
- `services` says what this installation has connected, never a key nor its shape.
- Costs are for administrators only: nobody else is ever shown an amount spent.

Routes: `GET /v1/admin/overview`, `GET /v1/admin/people?q=`, `POST /v1/admin/people/:id/plan`.
