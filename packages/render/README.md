# render

What Trame shows, whatever shows it. Markdown is read here once (`blocksOf`) into blocks; the console draws them
(`apps/web/src/render`), the office adapter writes them in PDF and Word. No surface parses Markdown on its own.

- Nothing in a text can run: tags are words, only `http`, `https`, `mailto` and `trame:` links open.
- A format beyond words (diagram, formula) is a **piece**: `pieces.ts` lists them. To add one, write its file,
  list it, give its fence a view in `apps/web/src/render/fences.tsx`; what the AI is told, the check before it is
  shown, PDF, Word and the words that stand for it follow. `pnpm check:shapes` refuses one handled elsewhere.
- A page (`page.ts`) lives in a closed frame: no origin, no network, no storage; it may only propose a sentence.
- A picture only draws: `safeSvg` refuses what would fetch, open or run something.
- A drawing stands in an answer as a fence that names it (`placing.ts`).
- What is heard (`aloud.ts`): an answer without tables, code, drawings nor addresses, cut in parts to be said.
