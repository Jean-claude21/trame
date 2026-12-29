# copies

Une copie de toute la base chaque nuit, gardée hors de son hébergeur (spec 090).

- **Quand** : à 2 h UTC, à l'heure pile. Si la dernière date de plus de 26 h (redémarrage, panne), à l'heure suivante.
- **Où** : le dossier `TRAME_COPIES_DIR`, un volume du serveur. Sans lui, aucune copie n'est faite et l'administration le dit.
- **Sûre** : écrite à côté, relue par `pg_restore --list`, puis seulement comptée. Lisible par le compte du serveur seul.
- **Quatorze copies** sont gardées. Tant qu'aucune nouvelle n'est faite, aucune n'est jetée.
- **Un échec** est écrit au journal du serveur et par e-mail aux administrateurs, comme toute panne.

## Prouver une copie

`pnpm --filter @trame/copies check`, sur le serveur : fait la copie du jour si elle manque, la restaure dans une base
créée pour cela, compare chaque table à la base vivante, puis retire cette base.

## Revenir en arrière

1. Créer une base **vide** (une branche ou un projet Neon neuf), jamais celle qui sert.
2. `TRAME_RESTORE_URL=<son adresse> pnpm --filter @trame/copies restore <fichier>` : refuse une base non vide, et
   rapporte tout ou rien.
   Avec `TRAME_RESTORE_ROLE=trame_app`, le rôle du serveur retrouve ses droits (il doit déjà exister).
3. Changer `DATABASE_URL` et `DATABASE_OWNER_URL`, redéployer.

Ce qui n'y est pas : les originaux des fichiers (dans le Drive de chacun) et `TRAME_SECRETS_KEY`, sans laquelle les
accès reliés ne se rouvrent pas. Elle se garde à part.
