# 007 · Les vues et la structure

Branche `007-views`. Ce que montre la maquette (`docs/maquette/index.html`, `V.app` et
`V.structure`) : des vues enregistrées par app, un filtre par mots, le tri du tableau, et l'écran
Structure où les changements de champs attendent puis s'appliquent ensemble. Les règles « rappels »,
« lire les fichiers » et « agenda » de la maquette arrivent avec leurs specs (013, 008, 017) ; la
007 porte « faire les totaux » et « suivre les étapes ».

## Critères

| #   | Critère                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une vue est enregistrée par app (nom, forme) ; créer, renommer, changer de forme et retirer une vue passent par le tuyau, chacun annulable                                                               |
| C2  | Six formes : Tableau, Colonnes, Par échéance, Calendrier, Galerie, Vue d'ensemble ; seules celles que les champs permettent sont proposées, et le serveur refuse les autres                              |
| C3  | Le tableau est toujours le premier onglet ; une vue dont la forme n'est plus possible s'affiche en tableau                                                                                               |
| C4  | Colonnes : une colonne par option du premier choix (règle « suivre les étapes »), « Ajouter » d'une colonne ouvre une fiche déjà dans cette étape                                                        |
| C5  | Par échéance et Calendrier : entrées datées dans l'ordre, groupées par mois pour le calendrier ; une échéance passée ou à moins de 30 jours se voit                                                      |
| C6  | Vue d'ensemble : nombre d'entrées, en cours, totaux, échéances proches, barres par étape, ce qui vient                                                                                                   |
| C7  | Filtre par mots (sans accents ni majuscules) sur toutes les vues, gardé dans l'adresse ; tri du tableau par colonne (montée, descente, ordre de Trame)                                                   |
| C8  | Structure : types d'une app, + Type ; champs avec renommer et retirer (le titre reste) ; ajouter un champ (texte, date avec échéance, montant, nombre, choix avec options)                               |
| C9  | Règles « faire les totaux » et « suivre les étapes », possibles seulement avec le champ qu'il faut ; le serveur refuse sinon                                                                             |
| C10 | Les changements attendent avec ce qu'ils touchent (nombre d'entrées) ; « Appliquer · N changements » en un seul Changement, ou « Tout abandonner » ; un type mis à jour garde ce qu'on ne lui envoie pas |
| C11 | Rôles : proposer → « Proposer · N », l'accueil de qui décide dit ce que fait la proposition ; lecture : aucun bouton d'écriture                                                                          |
| C12 | FR et EN ; téléphone 390 px sans débordement ; en-tête lisible quand le panneau est ouvert ; aucune erreur dans la console du navigateur                                                                 |
