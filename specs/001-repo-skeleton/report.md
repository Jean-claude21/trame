# 001 · Rapport

| #   | Résultat | Preuve                                                                                                                                                                              |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | `pnpm check` : types, lint, format, « Architecture rules hold », « No hard-coded visible text »                                                                                     |
| C2  | ✅       | `pnpm test` : 41 tests sur Postgres 17 local ; CI verte sur `main` et `staging` (Postgres 17)                                                                                       |
| C3  | ✅       | tests de `app.test.ts` ; serveur en production sur `trame-staging` : `/health` et `/health/db` → `ok`, aucun refus RLS                                                              |
| C4  | ✅       | `proofs/c4-entry-en.jpg` : marque, titre, choix de langue en haut ; après rechargement `lang=en`, cookie `trame_locale=en`                                                          |
| C5  | ✅       | `design.test.ts` : accent `#4a50d6`, rayons 2/3/4 px, marque `m-trame` ; `apps/web/public/favicon.svg`, `packages/design/brand/`                                                    |
| C6  | ✅       | aucune occurrence de `@pono` ni `PONO_` hors de cette spec ; `features/` ne contient que son README                                                                                 |
| C7  | ✅       | `Jean-claude21/trame` privé ; `main` et `staging` : PR obligatoire, contrôle `check` requis, administrateurs compris                                                                |
| C8  | ✅       | CI de cette PR (voir la PR)                                                                                                                                                         |
| C9  | ✅       | Neon (Kete, aws-eu-central-1, 0,25 CU) : `trame` et `trame-staging` ; adresses dans `.secrets/kete/trame*.env` ; `trame_app` sans BYPASSRLS ; migration 0001 appliquée sur les deux |
| C10 | ✅       | `PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `.specify/memory/constitution.md`, `AGENTS.md`                                                        |

Écart : le socle initial a été poussé directement sur `main` et `staging` à la création du dépôt,
avant la pose des protections (aucune autre voie possible pour un dépôt vide). Tout ce qui suit
passe par une PR.
