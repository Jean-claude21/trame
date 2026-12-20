# 008 · Les fichiers

Branche `008-files`. Critères écrits avant les tests. D5 : le Fichier est un objet à part que les
fiches référencent (avec un rôle) ; l'original est dans le Drive de la personne qui l'a déposé
(Mon Drive › Trame › <App>) ; Trame garde la référence, l'empreinte, le texte lu et les versions.
Maquette : écran Fichiers, fiche d'un fichier, champ fichier d'une fiche, Galerie.

## Critères

| #   | Critère                                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Brancher son Drive : le lien d'autorisation demande seulement l'accès aux fichiers créés par Trame ; le retour enregistre le lien (jeton scellé, lié au compte) ; débrancher le révoque |
| C2  | Déposer : l'original part dans le Drive de qui dépose, dans Trame › <App> ; sans Drive branché, refus avec le moyen de le brancher ; au-delà de 25 Mo, refus                            |
| C3  | Le dépôt ne crée le fichier que par un Changement (`file.add`) : annulable, et proposable par qui peut proposer, appliqué à l'accord                                                    |
| C4  | Empreinte : le même contenu déposé deux fois dans un espace n'est pas dupliqué, le fichier existant est rendu                                                                           |
| C5  | Texte lu au dépôt pour les fichiers texte et PDF, gardé pour la recherche ; aucune valeur métier dans le fichier                                                                        |
| C6  | Une fiche référence un fichier dans un champ Fichier, avec un rôle ; dans le même Changement que le dépôt ; une référence inconnue est refusée                                          |
| C7  | Fiche d'un fichier : où (Drive), taille, date, empreinte, utilisé par, texte lu, versions ; nouvelle version (l'ancienne est gardée), annulable                                         |
| C8  | Le contenu est servi depuis le Drive du propriétaire ; images, PDF et texte s'affichent, tout le reste se télécharge (jamais de HTML ou SVG exécuté) ; parti du Drive → « introuvable » |
| C9  | Retirer de Trame : refusé tant qu'une fiche l'utilise ; l'original reste dans le Drive ; annulable                                                                                      |
| C10 | Console : écran Fichiers (Tous, Non rangés, Déposer), fiche du fichier, champ Fichier dans les fiches et l'écran Structure, Galerie avec aperçus, réglage « Drive » du compte           |
| C11 | Rôles : lire ne dépose pas ; FR et EN ; téléphone 390 px ; aucune erreur dans la console du navigateur                                                                                  |
