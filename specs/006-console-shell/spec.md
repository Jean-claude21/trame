# 006 · La console

Branche `006-console-shell`. Critères écrits avant le code. La fenêtre de la maquette
(`docs/maquette/index.html`), branchée sur l'API des specs 002 à 005. Ce qui n'existe pas encore
dans le code n'apparaît pas à l'écran (recherche, dépôt de fichier, agenda, agents, routines,
conseil « vide mon inbox ») : ces éléments arrivent avec leurs specs.

## Critères

| #   | Critère                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une personne connectée arrive dans son premier espace (le personnel) ; le logo mène à l'accueil ; un espace dont on n'est pas membre affiche « introuvable »                                                                    |
| C2  | Barre latérale de la maquette : sélecteur d'espace (liste, nouvel espace), Accueil, Notes, apps de l'espace, Historique, Réglages ; menu du compte (langue, thème, espaces, déconnexion) ; barre du bas sur téléphone           |
| C3  | Accueil : salutation, date, « À toi de décider » (les Changements proposés, avec Accepter et Refuser pour qui peut modifier), notes en attente, échéances des 14 jours, nombre de changements récents et lien vers l'historique |
| C4  | Nouvelle app : nom, type, champs (nature, options, échéance) en un seul Changement ; la garde des types répond si le nom est pris                                                                                               |
| C5  | App : un tableau par type (colonnes de la maquette, total des montants), « Ajouter » ouvre le formulaire dans le panneau de droite                                                                                              |
| C6  | Fiche : valeurs mises en forme (dates, montants), provenance (lu, déduit), histoire, Modifier, Supprimer ; chaque écriture passe par le tuyau et propose « Annuler »                                                            |
| C7  | Notes : liste, nouvelle note                                                                                                                                                                                                    |
| C8  | Historique : qui, quoi, par où, les mots dits, l'heure, l'état ; Annuler ; filtres Tout, Toi, Les autres                                                                                                                        |
| C9  | Réglages : renommer l'espace, membres et rôles, inviter (vrai e-mail), annuler une invitation, partir, supprimer en retapant le nom ; compte et langue                                                                          |
| C10 | Le rôle se voit : lecture sans bouton d'écriture ; proposer → « proposé, attend l'accord »                                                                                                                                      |
| C11 | FR et EN partout ; téléphone 390 px sans débordement, cibles d'au moins 44 px ; aucun bouton inerte, aucune erreur dans la console du navigateur                                                                                |
