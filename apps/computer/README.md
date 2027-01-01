# remote-computer

Le programme de l'ordinateur d'une personne (spec 113). Une machine par personne, à part de son navigateur.

- **Un programme à la fois** (`POST /run`), enfermé par `bubblewrap` : son dossier, rien d'autre, pas d'internet.
- **Ce qu'il reçoit** : `in/` (les fichiers), `data.json` (ce que Trame a déjà lu). **Ce qu'il rend** : `out/`.
- **Contrôle** (`check.py`, enfermé aussi) : chaque fichier s'ouvre, et ses mots sont relus.
- **La fin** est dite à Trame par une adresse à usage unique ; rien n'y est écrit, Trame vient lire (`GET /run`).
- Les travaux restent trente jours sur le disque, moins s'il se remplit.

`box.ts` : les portes. `job.ts` : un travail. `main.ts` : le départ sur la machine, qui refuse de partir sans
`bubblewrap`. L'image se construit par `packages/adapters/machines/image.ts computer`.
