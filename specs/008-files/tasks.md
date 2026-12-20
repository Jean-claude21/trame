# 008 · Tâches

- [x] Adaptateurs : `google-drive` (OAuth `drive.file`, dossiers, envoi multipart, lecture) et `local-files`
- [x] Migration `files/0001_files.sql` : `drive_links`, `uploads`, `files`, empreinte unique par espace, RLS
- [x] Brancher / débrancher le Drive (état scellé, jeton chiffré par compte, révocation)
- [x] Dépôt : taille, empreinte, doublon, texte lu (texte, PDF), original rangé dans Trame › <App>
- [x] Tuyau : `file.add`, `file.version`, `file.forget`, `{fileOp: n}`, annulations, nom du fichier dans l'opération
- [x] Contenu servi depuis le Drive du propriétaire, en ligne seulement pour les formats sûrs
- [x] Tests : six scénarios sur une vraie base, adaptateur Drive sur un faux réseau
- [x] Console : écran Fichiers, fiche d'un fichier, champ Fichier des fiches, Structure, Galerie, réglage Drive
- [x] Résumés des Changements de fichiers ; messages et erreurs FR et EN ; pages de confidentialité
- [x] Essai navigateur à trois rôles, bureau et téléphone, FR et EN
