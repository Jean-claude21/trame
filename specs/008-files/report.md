# 008 · Rapport

Preuve : jouée dans le navigateur sur la base locale avec ada (propriétaire), bob (proposer) et
cleo (lire), dans l'app « Projets » à laquelle un champ « Documents » a été ajouté par l'écran
Structure. Fichiers réels : une image PNG, un devis PDF, une note texte, une seconde version de
l'image. Captures dans `proofs/`. Tests : 105 au vert, dont six dans `features/entries/files.test.ts`
(vraie base Postgres) et quatre pour l'adaptateur Drive (`google-drive.test.ts`, faux réseau).

Le Drive réel n'est pas encore joué : il demande un client OAuth propre à Trame (voir plus bas). Le
local garde les originaux dans un dossier ; la connexion Drive est testée de bout en bout contre un
faux Drive (état scellé, refus d'un état falsifié, jeton jamais en clair, dépôt, lecture, fichier
disparu, révocation).

| #   | Résultat | Preuve                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅ test  | lien d'autorisation `drive.file`, état falsifié refusé, jeton scellé, débrancher révoque (`connects a Drive…`) ; réglage Drive (`16`) |
| C2  | ✅       | original rangé dans Trame › Projets (`02`) ; sans Drive branché : `drive_not_connected` (test) ; limite de 25 Mo non jouée            |
| C3  | ✅       | dépôt + liaison en un Changement annulable (`02`) ; bob propose, ada lit « ajoute un fichier » et accepte (`08`, `09`, `10`)          |
| C4  | ✅ test  | le même contenu redéposé rend le fichier existant (`never duplicates…`)                                                               |
| C5  | ✅       | texte du devis PDF lu et affiché (`03`)                                                                                               |
| C6  | ✅       | champ Documents avec rôle « devis » (`05`) ; référence inconnue : `value_file_invalid` (test)                                         |
| C7  | ✅       | où, taille, date, empreinte, utilisé par, texte, versions (`03`) ; nouvelle version gardée et annulable (`06`, test)                  |
| C8  | ✅       | image affichée depuis l'original (`02`, `07`) ; HTML seulement téléchargé, texte sous `sandbox` (test) ; disparu → `file_missing`     |
| C9  | ✅       | « Retirer de Trame » grisé tant qu'une fiche l'utilise ; retiré puis annulable (`04`) ; `file_in_use` (test)                          |
| C10 | ✅       | écran Fichiers Tous / Non rangés (`10`), fiche (`03`), champ (`02`), Structure (`01`), Galerie avec image (`07`), réglage (`16`)      |
| C11 | ✅       | cleo : ni dépôt, ni lien, ni version, ni retrait (`11`, `12`) ; anglais et 390 px sans débordement (`13` à `16`)                      |

Corrigé pendant les tests :

- Un PDF était enregistré vide : la lecture du PDF (pdf.js) s'empare du tampon d'octets, et
  l'original était écrit après. Le lecteur reçoit maintenant une copie ; un test reproduit un lecteur
  qui s'empare du tampon et vérifie l'original servi.
- La garde d'origine refusait tout envoi de fichier (elle n'acceptait que du JSON) : un envoi exige
  maintenant l'en-tête `x-trame-upload` et notre origine, qu'un formulaire d'un autre site ne peut pas
  poser.
- Une nouvelle version changeait de dossier ; elle suit maintenant le dossier de l'original.
- Après une nouvelle version, le navigateur pouvait montrer l'ancienne image (même adresse) :
  l'adresse porte l'empreinte.
- Les propositions et l'historique ne nommaient pas le fichier : le serveur écrit son nom dans
  l'opération (`file.add`, `file.version`, `file.forget`).
- « 94 byte » en anglais, « Fichier » en majuscule parmi des natures en minuscules, boutons
  « Retirer de cette fiche » identiques pour un lecteur d'écran, liens Structure et Ajouter sans nom
  quand leur texte est masqué.

Reste ouvert :

- Celle ou celui qui décide d'une proposition de dépôt voit le nom du fichier mais pas son contenu
  avant d'accepter ; l'aperçu d'un dépôt en attente viendra avec la boîte de réception (009).
- Le Drive réel attend le client OAuth de Trame : `TRAME_DRIVE_CLIENT_ID`,
  `TRAME_DRIVE_CLIENT_SECRET` et `TRAME_SECRETS_KEY` sur le serveur. Sans eux, la production refuse les
  dépôts et le dit dans l'écran Fichiers et dans les réglages.
