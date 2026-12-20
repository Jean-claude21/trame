# 011 · Historique, réglages, export, suppression du compte

Branche `011-history`. Critères écrits avant les tests.

## Critères

| #   | Critère                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Historique filtré par le serveur : Tout, Toi, Membres (espace à plusieurs), IA et agents, Routines (seulement si l'espace en a) ; et par app                                                                     |
| C2  | « Voir plus » charge les changements plus anciens, filtre gardé ; « Rien pour ce filtre. » quand il n'y a rien                                                                                                   |
| C3  | Réglages du compte (maquette) : nom modifiable, e-mail et date d'acceptation des conditions, langue, thème, exporter, se déconnecter, supprimer le compte                                                        |
| C4  | Export : un `.zip` lisible ; par espace, une fiche Markdown par entrée (dossier app/type), les notes, l'historique, et les originaux des fichiers                                                                |
| C5  | Suppression du compte après le mot écrit (SUPPRIMER / DELETE) : espaces dont on est seul membre effacés, appartenance retirée ailleurs, sessions fermées                                                         |
| C6  | Refus si la personne est la dernière propriétaire d'un espace partagé avec d'autres membres (on nomme les espaces) ; un espace partagé n'est jamais effacé par la suppression d'un compte qui l'a seulement créé |
| C7  | Après suppression, l'historique des espaces restants ne garde ni son nom ni son e-mail (« Compte supprimé »)                                                                                                     |
| C8  | FR et EN, téléphone 390 px, aucune erreur dans la console du navigateur ; pages légales à jour (export, suppression)                                                                                             |
