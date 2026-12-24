# render

What Trame shows, whatever shows it. Markdown is read here once (`blocksOf`) into blocks; the console draws them
(`apps/web/src/render`), the office adapter writes them in PDF and Word. No surface parses Markdown on its own.

- Nothing in a text can run: tags are words, only `http`, `https`, `mailto` and `trame:` links open.
- A drawing stands in an answer as a fence that names it (`placing.ts`).
