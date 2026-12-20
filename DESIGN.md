# Trame : système visuel

Hérité de la maquette Nettio (`nettio/maquette/index.html`), qui n'a pas de DESIGN.md. Décrit d'après la maquette construite (`maquette/index.html`).

## Monde

- Fond sombre par défaut, thème clair complet ; même structure : barre latérale 244 px, panneau encadré, fiche latérale 420 px.
- Traits fins (`--b1`, `--b2`), aucune ombre décorative ; ombre de carte à peine marquée.
- Rayons : 2 px (repères, étiquettes), 3 px (contrôles), 4 px (conteneurs).

## Couleur

- Une seule couleur d'accent, indigo (`--acc-fill` #5358de en sombre, #4a50d6 en clair) : action principale, sélection, compteurs « à valider ».
- Couleurs d'état seulement pour un sens précis : orange = lu ou bientôt dû, rouge = en retard, vert = à jour, bleu = déduit.
- La couleur d'une app n'est qu'un petit carré devant son nom.

## Typographie

- Inter (400 à 700) pour tout le texte ; Geist Mono pour les heures, dates, montants, adresses et étiquettes de provenance.
- Corps 13 px, titres de panneau 15 px, salutation 21 px.

## Composants

- Boutons rectangulaires de style Porsche : `.btn` (bordure), `.btn.pri` (indigo plein), `.btn.ghost`.
- `.seg` (choix segmenté), `.chip` (app), `.tag` (provenance : dit · lu · déduit), `.state` (pastille + mot).
- `.blk` (bloc à en-tête de 42 px), `.it` (ligne), `.props` (fiche clé → valeur), `.qi` (élément à valider avec ses gestes).

## Mouvement

- Un seul moment voulu : valider ou annuler fait passer la ligne en retrait et pulser le témoin « À jour », avec un toast qui propose Annuler. Désactivé si `prefers-reduced-motion`.

## Téléphone (< 760 px)

- Barre du bas : Aujourd'hui, À valider, Chercher, Ma vie, Mes apps ; la marque mène à Aujourd'hui ; la fiche passe en plein écran.
