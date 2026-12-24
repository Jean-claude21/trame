# accounts

Who is there. A person creates an account with an e-mail and a password typed twice, accepts the
current terms (versioned, dated), signs in and out, and resets a forgotten password through a
one-hour, single-use link sent by e-mail. Listed addresses (`TRAME_ADMINS`) are admins.

- `domain.ts`: account, inputs, password rule, terms version (pure).
- `ports.ts`: `Mailer`, implemented in `packages/adapters/`.
- `mail.ts`: the reset e-mail, French and English.
- `application.ts`: sign up, sign in, sessions, reset, terms, language.
- `identity.ts`, `identity-routes.ts`: « Continue with Google ». An address never opens an existing
  account by itself: its password is asked once, then the Google account (`sub`) opens it.
- `server.ts`: `/auth/*` and `/v1/me*`; `requireSession` and `sameOrigin` for other features.
- `migrations/`: `accounts`, `sessions`, `password_resets`, `identities`, `identity_arrivals`, with forced row level security. A
  person changes only their name, language and terms; the rest is Trame's (system scope).

Passwords: scrypt. Sessions and reset links: random tokens, only their SHA-256 kept. An unknown
address and a wrong password give the same answer; a reset request always answers the same.
