# Working in trame

Read first: `.specify/memory/constitution.md`, then `docs/ARCHITECTURE.md` and `docs/ROADMAP.md`.
The validated mockup is `docs/maquette/index.html`: screens reproduce it, class for class.

## Rules

- One spec = one branch `NNN-slug` from `staging` = one PR to `staging`. Never push to `staging` or
  `main`. CI must be green; never merge with `--admin`.
- A feature lives in `features/<name>/` with `README.md` (under 40 lines), `index.ts` and a pure
  `domain.ts`. Import another feature only by its package name (`@trame/entries`).
- Provider names only in `packages/adapters/` and `apps/server/src/main.ts`.
- No visible text in components: messages live in `packages/i18n/messages/{fr,en}.json`.
- Code, comments, routes and commits in English; `docs/` in French. No `Co-Authored-By` line.
- No secret anywhere in the repository, logs or answers. `.env.example` documents each variable.
- The repository is public (D-065): no real person's data, cost or internal strategy in specs, captures, commits or pull requests; captures use demo accounts.
- `/health` never touches the database; nothing polls the database.
- Every write to the person's data goes through the entries feature's single pipe (a Change).
- **Generic everywhere** (constitution II bis): no use case in code (no review, task, expense,
  brief… feature). Every use case is data: collections, fields, views, routines, skills. Shipped
  defaults are ordinary data. No special case: notes are a collection like any other. Each spec has
  a genericity criterion.

## Commands

```
pnpm install
pnpm check      # types, lint, format, architecture, strings
pnpm test       # needs TRAME_TEST_DATABASE_URL for database tests
pnpm dev:server # http://localhost:8787/health
pnpm dev:web    # http://localhost:3000
```

## Finishing a spec

`specs/NNN-slug/spec.md` (criteria written before the code) and `tasks.md`, tests, proofs in
`specs/NNN-slug/proofs/`, `report.md` criterion by criterion, one D-xxx in `docs/DECISIONS.md`,
its line in `docs/ROADMAP.md`.
