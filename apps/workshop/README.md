# L'atelier

Les services de Trame, derrière une seule API. Il ne connaît ni base, ni compte, ni clé : il reçoit une entrée et rend des lignes.

| Adresse                        | Rôle                                                              |
| ------------------------------ | ----------------------------------------------------------------- |
| `GET /health`                  | Vivant                                                            |
| `GET /v1/services`             | La liste : entrées, prix, ce que chacun rend                      |
| `GET /v1/services/:name`       | Un seul                                                           |
| `POST /v1/services/:name/runs` | Le lancer : `{ "input": {…}, "key": "…" }` rend `{ "rows": […] }` |

- **Le jeton** (`WORKSHOP_TOKEN`) est demandé partout sauf sur `/health`. L'atelier n'écoute que sur la machine, sauf `WORKSHOP_HOST`.
- **La même `key`** ne travaille qu'une fois pendant une heure (en mémoire).
- **Une erreur** a un code (`page_not_found`, `site_refuses`, `nothing_found`…) et jamais de ligne.
- **Limites** : pages publiques en `https`, 3 Mo, 20 secondes, quatre travaux à la fois, `robots.txt` respecté.

Ajouter un service : un dossier dans `services/`, qui exporte un `Service`, et une ligne dans `services/index.ts`.
