# L'application de bureau

Une petite fenêtre Windows posée au-dessus du travail (spec 052). Elle affiche `/companion`, une interface à part de
la console, et lui donne sa place sur le bureau : taille, raccourci `Ctrl Maj Espace`, icône près de l'horloge,
démarrage avec Windows. Aucune règle métier ni secret ici.

- `start/` : la première page, qui attend que Trame réponde.
- `src-tauri/src/main.rs` : la fenêtre, sa place (gardée dans le dossier de réglages du programme), et les trois seuls gestes que l'écran peut lui demander.
- `src-tauri/capabilities/` : ces gestes, permis aux seules adresses de Trame.

Elle se construit sur GitHub (`.github/workflows/desktop.yml`), une fois par environnement ; `TRAME_URL` dit laquelle
ouvrir. L'installateur est dans les « Releases » du dépôt.
