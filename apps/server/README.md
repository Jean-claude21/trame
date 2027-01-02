# @trame/server

Trame's server, one process: the MCP connector, the console's API, webhooks and the orchestrator.
`src/main.ts` is the composition root, with `src/setup/` (one file per role), the only place where adapters are wired to ports.

`GET /health` answers without touching the database; `GET /health/db` checks it.
