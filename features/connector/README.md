# @trame/connector

Trame in the person's assistant (claude.ai, ChatGPT, Claude Code, Codex): an MCP server at `/mcp`
and the OAuth that lets the assistant act for the person. Structure taken from Pono v3.

- `oauth.ts`: dynamic client registration, authorization code with PKCE (S256), one-hour access
  tokens and rotating refresh tokens, all kept hashed; consent and disconnection.
- `domain.ts`: the instructions and the tools the assistant sees (pure).
- `tools.ts`: the gestures `find`, `count`, `show`, `remember`, `upload`, `shape`, `schedule`, `decide`. They
  call the same use cases as the console; every write is a Change with `via: 'chat'` and the
  assistant's name as `access`. `schedule` comes with the routines (014).
- `domain-actions.ts`: everything else Trame does, each action by the console's own route; and what is
  reserved to the person, with why. `manage.ts` asks that route in their place, `confirm.ts` holds what
  waits for their yes (081). A new route that is in neither list fails `apps/server/src/doors.test.ts`.
- `server.ts`: OAuth metadata and endpoints, the MCP endpoint (JSON-RPC over HTTP), the console's
  consent and the list of connected assistants.

The assistant only sees the spaces of the person who connected it, with their role there, and
its rights by app or by collection on its own (spec 016, 021: one without a setting follows its
general access). The map says where quick notes land; `find` on a collection gives every value of
each entry, and sorting a quick note is an `entry.move`. The map ends with the points worth a look
(spec 031), from the same engine as the console's map (`@trame/contracts`).

A program's key (`trm_…`, spec 016) opens the same door: one space, the apps and collections it was
given, never structure, routines or decisions; its writes are signed `via: 'api'` with its name. A pause
or the daily limit refuses the call with the reason. Decisions: D-012, D-016, D-079.

`tools.ts` only sends each gesture to its file: `tool-find.ts`, `tool-show.ts`, `tool-write.ts`, `tool-others.ts`. The actions are in `domain-actions-*.ts`, one file per subject. What answers are made of: `answer.ts`, `tables.ts`, `charts.ts`, `dates.ts`, `map.ts`, `around.ts`, `outside.ts`; `person.ts` says who asks and with which right.
