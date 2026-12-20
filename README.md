# Trame

Ton système de vie : tu ranges tout ce que tu veux, comme tu veux, et tu changes la structure quand
tu veux. L'IA de ton choix (Claude, ChatGPT, par MCP) comprend, retrouve et rappelle ; Trame se
souvient, calcule juste, se réveille au bon moment et montre tout ce qui a été fait.

- Produit : `PRODUCT.md` · Architecture : `docs/ARCHITECTURE.md` · Feuille de route : `docs/ROADMAP.md`
- Maquette validée : `docs/maquette/index.html` · Schémas : `docs/schemas.html`
- Travailler dans le dépôt : `AGENTS.md`

Monorepo pnpm : `apps/server` (Hono : API, MCP, webhooks, réveils), `apps/web` (TanStack Start :
la console), `features/` (un dossier par besoin), `packages/` (plateforme, contrats, design,
messages, faux pour les tests, adaptateurs). Structure reprise de Pono v3.
