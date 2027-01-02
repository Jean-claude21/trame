# 132 · A tidy interface

The console’s 214 files stood in one folder, `apps/web/src/console`. Each now stands with the need it serves, as the server’s already do. **Nothing changes on the screen.**

## What is done

- `features/<need>/`: one folder by need, entered by its `index.ts` alone. 27 needs, listed in `apps/web/README.md`.
- `shared/`: what several needs use. `data/` (the API, the console’s context), `words/` (dates, amounts, names), `ui/` (small pieces of screen).
- Needs never use each other in a loop, and `shared/` uses none of them.
- `pnpm check:tidy` keeps it so, and refuses a file over 500 lines. The 50 already over are listed in `scripts/long-files.json`: they may only shrink. Splitting them is spec 133.

## Criteria

| #   | Passed when                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- |
| T1  | No file left in `console/`, `mail/`, `shares/`, `sources/`, `admin/`, `companion/`, `shell/` under `apps/web/src`                  |
| T2  | Same HTML before and after on every page of a full space, at 1440 and 390; pictures differ by moving pieces alone                  |
| T3  | No error in the browser’s console on those pages                                                                                   |
| T4  | The code a page loads first is not heavier than before                                                                             |
| T5  | Side door, loop, `shared/` using a need, stray folder, new long file, longer long file: each refused by the check, each has a test |
| T6  | Types, lint, format, the other checks and the tests pass                                                                           |
| T7  | On staging: signing in, home, a topic, an entry, settings and the conversation open                                                |
