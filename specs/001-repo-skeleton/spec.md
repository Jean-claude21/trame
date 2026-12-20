# 001 · Socle du dépôt

Branche `001-repo-skeleton`. Critères écrits avant le code, chacun réussi ou échoué.

## But

Un dépôt privé `trame` qui a la structure de Pono v3, sa plateforme, le design de la maquette
validée et la marque Trame, avec la CI et les branches protégées, et les deux projets Neon.

## Critères

| #   | Critère                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `pnpm check` passe : types, lint, format, architecture, textes                                                                         |
| C2  | `pnpm test` passe sur une vraie base Postgres (RLS forcée, journal, migrations)                                                        |
| C3  | `/health` répond `ok` sans base ; `/health/db` dit `unconfigured`, `ok` ou `down`                                                      |
| C4  | La console sert une page avec la marque, le titre et le choix FR / EN visible en haut ; le choix change la langue et se garde (cookie) |
| C5  | La feuille de style est celle de la maquette (accent indigo, rayons 2/3/4 px) ; la marque et le favicon existent                       |
| C6  | Aucun reste de Pono : ni `@pono`, ni `PONO_`, ni feature de Pono                                                                       |
| C7  | Dépôt GitHub privé, branches `main` et `staging`, protégées (PR, CI requise, administrateurs compris)                                  |
| C8  | CI verte sur la PR vers `staging`                                                                                                      |
| C9  | Projets Neon `trame` et `trame-staging` créés (0,25 CU), adresses rangées dans `.secrets/kete/` seulement                              |
| C10 | Documents : PRODUCT, ARCHITECTURE, DECISIONS (D1–D9, D-001), ROADMAP, constitution, AGENTS                                             |
