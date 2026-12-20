# @trame/connector

Trame in the person's assistant (claude.ai, ChatGPT, Claude Code, Codex): an MCP server at `/mcp`
and the OAuth that lets the assistant act for the person. Structure taken from Pono v3.

- `oauth.ts`: dynamic client registration, authorization code with PKCE (S256), one-hour access
  tokens and rotating refresh tokens, all kept hashed; consent and disconnection.
- `domain.ts`: the instructions and the tools the assistant sees (pure).
- `tools.ts`: the gestures `find`, `count`, `show`, `remember`, `upload`, `shape`, `schedule`, `decide`. They
  call the same use cases as the console; every write is a Change with `via: 'chat'` and the
  assistant's name as `agent`. `schedule` comes with the routines (014).
- `server.ts`: OAuth metadata and endpoints, the MCP endpoint (JSON-RPC over HTTP), the console's
  consent and the list of connected assistants.

The assistant only sees the spaces of the person who connected it, with their role there.
Decision: D-012.
