# Décisions de Trame

Chaque décision tranchée, datée. « Décidé » = parole de l'auteur ; « Pris en autonomie » = ma
recommandation appliquée pendant la construction autonome du 20/12/2026, révisable sur un mot.

## Avant le code (document `docs/schemas.html`, section 20)

| #   | Sujet                         | Décision                                                                            | Statut                        |
| --- | ----------------------------- | ----------------------------------------------------------------------------------- | ----------------------------- |
| —   | Dépôt                         | Nouveau dépôt privé ; le cœur testé de Jarvis est porté, le reste reconstruit       | Décidé 20/12                  |
| —   | Nom                           | Trame                                                                               | Décidé 20/12                  |
| —   | Qui comprend                  | L'IA de la personne ; ce qui arrive sans IA attend en note ; « vide mon inbox »     | Décidé 20/12                  |
| D1  | Modèle de données             | a) une table d'entrées + types (structure modifiable sans migration)                | Pris en autonomie             |
| D2  | Vocabulaire                   | Neuf notions : Espace, App, Type, Entrée, Fichier, Vue, Routine, Agent, Changement  | Décidé 20/12                  |
| D3  | Gestes de l'IA                | `remember`, `upload`, `find`, `count`, `show`, `shape`, `schedule`, `decide`        | Pris en autonomie             |
| D4  | Agent de Trame qui pense seul | a) pas dans la première version                                                     | Pris en autonomie             |
| D5  | Fichiers                      | b) original dans le Drive de la personne ; Fichier = objet à part référencé ; MCP   | Décidé 20/12                  |
| D6  | Espaces partagés              | a) dès la v1 : membres, rôles, invitations, sécurité par espace                     | Décidé 20/12                  |
| D7  | Recherche par sens            | Pas de fournisseur tant qu'aucune clé n'est choisie : recherche par mots (Postgres) | Pris en autonomie             |
| D8  | Environnements                | Neon `trame` (main seule) et `trame-staging` ; branches `staging` et `main`         | Pris en autonomie (REGLES.md) |
| D9  | Données de Jarvis             | Déposées comme fichiers ; l'IA lit tout et propose la structure (D-028)             | Décidé 21/12                  |

## Pendant le code

### D-049 · Trame relie des outils, a sa propre IA et parle

Décidé par l'auteur le 2026-12-23. Remplace, dans la constitution, « Trame ne fait jamais tourner
d'IA » (D-031, D-041) : une routine doit pouvoir lire un outil relié et tenir une app à jour sans
que la personne ouvre un autre assistant. Les assistants extérieurs restent des Accès, inchangés.

- **Trame est le bureau** : les données, les étapes, les règles. Pas d'ordinateur dans le nuage.
- **Outil**, onzième notion : un service extérieur relié par une personne, pour elle seule (adresse MCP, ou API décrite par
  la personne). Un catalogue d'outils est un outil comme un autre. Chaque geste a un droit : oui, me
  demander, non. Un geste qui écrit demande un accord tant que la personne n'a pas dit oui.
- **La porte unique** : accord, clé scellée, prix, historique, pour tout ce qui sort de Trame.
  Construite avec la bibliothèque officielle MCP, sans outil central entre les deux.
- **L'IA de Trame** écrit par le tuyau unique, signée, annulable, avec les droits de la personne.
  Ce qu'elle lit dehors est une information, jamais un ordre. Le modèle est un port : le nom du
  fournisseur ne vit que dans les adaptateurs.
- **Les rappels** restent des routines : un nouveau genre d'heure, « moments », et non un système à côté.

## D-001 · Structure de Pono v3 (spec 001, 20/12/2026)

Trame reprend la structure et l'architecture de Pono v3 (demande de l'auteur) : monorepo pnpm,
`features/` atteintes par leur `index.ts`, `domain.ts` pur, adaptateurs isolés, contrôles
d'architecture et de textes, CI sur vraie base, RLS forcée. Le paquet `platform` est repris tel
quel. Le design est la feuille de style de la maquette validée, recopiée verbatim dans
`packages/design/styles/trame.css`, avec ses 56 icônes et la marque (le T tissé, accent indigo).

### D-002 · Comptes par e-mail et mot de passe (spec 002, 20/12/2026)

Entrée par e-mail et mot de passe (scrypt, 10 caractères au moins, saisi deux fois), conditions
versionnées par leur date (`TERMS_VERSION`) et acceptées à l'inscription. Mot de passe oublié :
lien d'une heure, à usage unique, envoyé par Resend depuis `trame@mail.kete.digital` ; la demande
répond toujours pareil. La connexion par Google viendra avec le Drive (spec 008). Sans clé d'envoi,
le développement garde les e-mails dans une boîte locale ; la production refuse de démarrer.

### D-003 · Espaces et rôles (spec 003, 20/12/2026)

Quatre rôles : lire, proposer, modifier, propriétaire. Un lien d'invitation ne donne jamais le rôle de
propriétaire ; il sert une fois, sept jours, et seulement à l'adresse invitée. L'espace personnel est
privé, ni partagé ni supprimé. La sécurité de toutes les tables d'un espace passe par
`trame_member_role(space)` ; une personne ne lit directement que ses propres appartenances, Trame
liste les autres membres après vérification. Supprimer un espace demande de retaper son nom.

### D-004 · Structure et garde des types (spec 004, 20/12/2026, pris en autonomie)

Natures de champ : celles de la maquette (texte, date, montant, nombre, choix, fichier) plus le lien
vers une autre fiche (schémas, section 3). Les champs d'un type vivent dans un tableau JSON vérifié
par le domaine ; chaque type a un champ titre. La garde compare les noms (sans accents, majuscules
ni pluriel) puis les champs ; elle ne devine jamais le sens : l'IA le fait, avec tous les noms pris
que la carte lui donne. Un changement de nature n'est permis qu'entre natures compatibles.

### D-005 · Le seul tuyau (spec 005, 20/12/2026, pris en autonomie)

Toute écriture d'un espace est un Changement : un lot d'opérations (fiches, apps, types) appliqué en
entier ou pas du tout. Qui peut modifier applique tout de suite ; qui peut proposer propose, et la
proposition est vérifiée en entier dès qu'elle arrive puis de nouveau à l'acceptation. Les fiches ne
sont jamais effacées, seulement marquées supprimées. Une annulation compare le contenu laissé par le
Changement (pas un numéro de version) et refuse en nommant ce qui a changé. Les montants sont gardés
en texte décimal exact. Le canal de messagerie s'appelle `messenger` dans le code (Telegram est son
adaptateur).

### D-006 · La console (spec 006, 20/12/2026, pris en autonomie)

La console lit l'API depuis le serveur web (fonction serveur qui relaie le cookie, chemins `/v1/`
seulement) et écrit toujours par le tuyau (`via: console`). Une adresse par écran :
`/s/<espace>/…`, la fiche ouverte en `?e=` et l'ajout en `?add=`, pour qu'un lien ouvre la même vue.
Un Changement peut renvoyer à une opération plus ancienne du même lot (`appOp`, `typeOp`) : une
app, son type et ses premières fiches naissent ensemble. Ce que la console ne sait pas encore faire
n'apparaît pas (recherche, fichiers, agenda, agents, routines) : chaque élément arrive avec sa spec.

### D-007 · Vues et structure (spec 007, 20/12/2026, pris en autonomie)

Une vue est une donnée de l'espace (app, nom, forme), écrite par le tuyau comme le reste. Six formes ;
la forme possible dépend des champs, vérifiée au serveur et à l'écran, et une vue devenue impossible
s'affiche en tableau. Le tableau de l'app est toujours là, sans être enregistré. Filtre et tri vivent
dans l'adresse (`?q=`, `?s=`), pas dans la vue : partageables, sans écriture. Un type porte ses
règles en JSON ; la 007 n'en fait que deux (totaux, étapes), les autres arrivent avec leurs specs.
L'écran Structure envoie un seul Changement de `type.update` ; une mise à jour garde ce qu'on ne lui
envoie pas, pour que l'IA puisse ne dire que ce qui change.

### D-008 · Fichiers (spec 008, 20/12/2026, pris en autonomie)

Le Fichier est un objet de l'espace que les fiches référencent (`{file, role}`), jamais une valeur
copiée. L'original part dans le Google Drive de qui dépose (Mon Drive › Trame › <App>), avec la
seule autorisation `drive.file` : Trame ne voit que ce qu'il a créé et ne supprime jamais rien dans
le Drive. Déposer met l'original de côté (« dépôt ») ; seul le Changement `file.add` en fait un
fichier, donc un dépôt est proposable et annulable comme le reste, et une fiche peut le lier dans le
même lot (`{fileOp: n}`). L'empreinte SHA-256 empêche les doublons dans un espace. Le texte des
fichiers texte et PDF est lu au dépôt et gardé pour la recherche ; aucune valeur métier n'en est
tirée ici. Retirer un fichier est refusé tant qu'une fiche l'utilise. Le contenu est servi par Trame
depuis le Drive du propriétaire : images, PDF et texte s'affichent, le reste se télécharge (pas de
HTML ni de SVG exécuté). Un envoi de fichier exige l'en-tête `x-trame-upload` et notre origine.
Sans client OAuth propre à Trame, la production refuse les dépôts ; le développement et les tests
gardent les originaux dans un dossier local. Le client OAuth d'un autre projet n'est jamais réutilisé.

### D-009 · Boîte de réception (spec 009, 20/12/2026, pris en autonomie)

Ranger une note la change sur place en entrée typée (`note.file`) au lieu de créer une entrée et de
supprimer la note : la même identité garde l'historique, les liens futurs et la provenance, et
l'annulation rend la note exacte. Un lot peut créer le type puis y ranger des notes (`typeOp`) :
c'est la forme que prendra « vide mon inbox » par l'IA. Le formulaire reprend le titre et le premier
montant de la note comme point de départ ; la personne valide, rien n'est rangé sans elle.

### D-010 · Recherche par mots (spec 010, 20/12/2026, pris en autonomie)

La recherche demande chaque mot, sans accents ni majuscules, sur les valeurs texte des entrées, le
nom de leur type, et le nom et le texte lu des fichiers. Le pliage est fait par une fonction SQL
(`trame_fold`, sans extension, pour rester portable sur Neon) et son double en code (`fold`), tenus
identiques par les tests. Pas d'index ni de recherche par le sens en v1 : le volume d'un espace
personnel ne le demande pas, et la palette n'annonce que ce qui existe. La palette est aussi le
geste « noter vite » : ce qui ne trouve rien se garde en note, par le même tuyau.

### D-011 · Historique filtré, export, suppression du compte (spec 011, 20/12/2026, pris en autonomie)

L'historique est filtré par le serveur (qui, app, page), pour rester juste au-delà des 50 dernières
lignes. Les données de la personne forment un paquet à part (`features/data`) : l'export `.zip` en
Markdown (une fiche par entrée, avec ses repères pour un futur import) et la suppression du compte.
La suppression efface les espaces où la personne est seule et son journal ; ailleurs elle part, et
l'historique garde ce qui a été fait sans son nom. Elle est refusée tant qu'elle est la dernière
propriétaire d'un espace partagé : on ne laisse pas un espace sans personne pour le gérer. Un espace
partagé ne dépend plus de son créateur.

### D-012 · Le connecteur : OAuth maison, sept gestes, un droit par IA (spec 012, 20/12/2026, pris en autonomie)

Repris de Pono v3 : OAuth 2.1 avec inscription dynamique et PKCE, MCP en JSON-RPC sur HTTP, sans
SDK. L'IA agit au nom de la personne, jamais au-delà de son rôle ; au consentement, la personne lui
donne un droit (Modifier, Proposer, Lire), réglable ensuite, avec pause et déconnexion. Tout écrit
est un Changement « via chat » signé du nom de l'IA ; les changements de structure attendent toujours
un accord (règle de la maquette). Sept gestes : `schedule` arrive avec les routines (014). Le droit
par app vient avec les agents (016).

### D-013 · Écrans dans le chat (spec 013, 20/12/2026, pris en autonomie)

Trois écrans MCP Apps, comme Pono v3 : montrer (fiche ou tableau), valider (changements en
attente, Accepter ou Refuser) et déposer un fichier. Ils ne chargent rien de l'extérieur, passent
chaque action par l'hôte (un appel d'outil), suivent sa langue et son thème, et chaque outil garde sa
réponse texte complète pour les IA sans écrans. Les valeurs arrivent typées et sont mises en forme
dans l'écran.

### D-014 · Routines (spec 014, 20/12/2026, pris en autonomie)

Une routine est un objet de l'espace, écrit par un Changement (proposé, accepté, annulable), qui
parle à l'auteur du Changement. Quand : chaque jour ou chaque semaine à une heure pile, ou chaque
jour pour les échéances d'un champ date (N jours avant, quatre au plus). Quoi : un rappel dans les
mots de la personne, ou le brief (7 prochains jours, changements à décider, notes à ranger). Où :
e-mail ou chat ; Telegram avec la 015, les agents avec la 016.

Heures pleines seulement : l'horloge bat une seconde après chaque heure pile et ne réveille la base
que si une routine est due (REGLES §2). Le prochain réveil est calculé à l'écriture et gardé en
mémoire, ce qui suppose un seul serveur. Une exécution n'est pas un Changement : elle n'écrit rien
dans les données, elle envoie ; son dernier état (envoyé, rien, échec et raison) reste sur la routine.

### D-015 · Telegram, la porte du téléphone (spec 015, 20/12/2026, pris en autonomie)

Telegram appelle Trame par webhook, jamais l'inverse : aucune interrogation, la base dort. Chaque
appel porte un secret dérivé du jeton du bot ; sans lui, 401. Relier se fait avec un code à usage
unique de dix minutes (seule son empreinte est gardée), envoyé au bot ; un compte Trame relie un seul
compte Telegram, et choisit l'espace d'arrivée (son espace personnel d'abord). Un texte devient une
note signée « messagerie » ; une photo ou un document est déposé comme fichier (Drive) avec sa
légende en note ; la personne qui peut seulement proposer envoie des propositions. Un même message
reçu deux fois ne compte qu'une fois. Un compte Telegram inconnu ne crée rien. Les routines peuvent
envoyer sur Telegram ; sans liaison, elles échouent en le disant. En développement sans jeton, un bot
local écrit dans le journal ce qu'il dirait (jamais en production).

L'accueil « Bienvenue » de la maquette (trois étapes cochées d'après l'état réel) arrive avec cette
spec : il reste tant que l'espace personnel n'a que des notes.

### D-016 · Agents (spec 016, 20/12/2026, pris en autonomie)

Un agent est un programme extérieur à qui une personne qui peut modifier l'espace donne une clé
limitée à cet espace. Il passe par la même porte que les IA du chat (MCP), avec des droits app par
app (rien, lire, proposer, modifier), sans jamais dépasser le rôle de qui a donné la clé. Il ne voit
jamais les notes, ne touche jamais la structure, les routines ni les décisions. Seule l'empreinte de
la clé est gardée ; « Nouvelle clé » arrête l'ancienne. Donner une clé, régler, mettre en pause,
retirer : des Changements annulables, acceptés seulement depuis les routes des agents (le tuyau
refuse `agent.*` venu d'ailleurs). Une limite d'appels par jour est comptée en base.

Les routines déclenchent, les agents exécutent : une routine « Demander à un agent » appelle l'adresse
de réveil https de l'agent avec un simple numéro ; l'agent lit la consigne chez Trame avec sa clé.
Aucun secret partagé n'est gardé, aucune adresse privée n'est appelée.

Les IA du chat reçoivent aussi des droits app par app ; une app sans réglage suit leur droit général.

## D-048 · Les tests obéissent aux règles d'accès de la base (spec 046, 22/12/2026)

- **Un super utilisateur voit tout** : une lecture que les règles vident passait les tests et rendait une liste vide
  en ligne. Les tests prennent un rôle soumis aux règles.
- **Le propriétaire de la base ne sert qu'aux migrations**, comme en production.

## D-047 · Un arbre est un lien vers soi (spec 045, 22/12/2026)

- **Pas de notion nouvelle** : une entrée dit par un lien ce qui la contient. Trame crée ce lien au besoin.
- **Les boucles ne sont refusées que dans un arbre** : ailleurs, deux entrées ont le droit de se viser.
- **Une boucle déjà écrite est coupée à la lecture**, jamais cachée : toute entrée reste visible.

## D-046 · Le fil et la frise se règlent seuls (spec 044, 22/12/2026)

- **Trame lit les champs** : premier texte long, première adresse, première image ; de la première date qui n'est
  pas une échéance à la suivante. On ne règle que ce qui est faux.
- **Ce qui est coché dans le fil reste à sa place** jusqu'au changement de page : la lecture ne saute pas.
- **Une frise dit ce qu'elle ne montre pas** : avant, après, sans date.
- **Au doigt, une barre s'ouvre et ne se glisse pas** : glisser ferait perdre le défilement.

## D-045 · Cocher crée une entrée, et un choix dit ce qui est terminé (spec 043, 22/12/2026)

- **Une case cochée est une entrée d'un journal**, pas un état caché : elle se compte, se dessine, s'ouvre et
  s'annule comme le reste. Trame crée le journal si la collection n'en a pas.
- **Décocher n'efface que ce qui ne dit rien d'autre** ; sinon l'entrée s'ouvre.
- **« À placer »** ne liste que ce qui peut être « fait » : un anniversaire passé n'est pas en retard.
- **`done` sur un choix** remplace « la dernière option veut dire terminé » (spec 041), faux pour une liste de
  catégories. Une étape finale au nom inhabituel se règle une fois, dans le champ.

## D-044 · Un graphique est une vue, le tableau de bord aussi (spec 042, 22/12/2026)

Six formes, chacune répond à une question ; camembert, radar, jauge ronde, nuage et double échelle refusés.

- **Un seul moteur**, dans `contracts`, sur les calculs du tableau : la console, le chat et le tableau donnent
  le même chiffre. Ce qui n'est pas dessiné est toujours dit.
- **`views.layout`** porte ce qu'une forme demande (`chart`, `blocks`) ; les formes suivantes y ajoutent leur clé.
- **La comparaison s'arrête au même jour** de la période d'avant. Le rythme dit un écart, jamais « bien » ou
  « mal » : Trame ne sait pas si l'objectif est un but ou un plafond.
- **La vue d'ensemble garde ses trois blocs** tant qu'on ne l'arrange pas.

## D-043 · Une étape est une entrée liée (spec 041, 22/12/2026)

Pas de onzième notion : une étape, une séance ou un achat est une entrée d'une collection dont un lien vise
la fiche. La fiche les ajoute et les coche sur place, avant ses boutons secondaires.

- **Fait** se lit tout seul : la première case, sinon la dernière étape d'un choix simple.
- **Un agrégat prend des conditions**, écrites comme les filtres. Elles ne lisent que les champs gardés des
  entrées liées : ni valeur calculée, ni lien suivant, ni « moi », car la valeur doit être la même pour tous.
- **« Part » est un pourcentage**, vide quand rien n'est lié. Une condition dont le champ a été retiré laisse
  l'agrégat vide : un compte faux serait pire.

## D-042 · L'IA d'abord, et ses écrans suivent chaque ajout (spec 040, 22/12/2026)

Décidé par l'auteur : le connecteur est la porte principale ; les écrans servent à voir, vérifier et
cocher. Une nature de champ ou une opération nouvelle doit donc exister dans les écrans du chat le jour
où elle existe dans la console : un test parcourt toutes les opérations. Chaque lot de P5 livre son
écran dans la console et dans le chat. On crée avec un nom et un choix ; le reste a une valeur de
départ. Services, Packs et Facturation, réservés avant sous 040 à 042, prendront les numéros suivants.

## D-041 · « Accès » remplace « Agent », un seul circuit de contrôle (spec 039, 22/12/2026)

Décidé par l'auteur : Trame ne fait tourner aucune IA. Les tâches planifiées de ChatGPT et de Claude
sont les agents ; Trame garde la compétence, la vue qui dit ce qui attend, et les droits.

- **Accès** réunit les IA (OAuth) et les programmes (clé) : une liste, une fiche, les mêmes droits
  (rien, lire, modifier), la même limite par jour, la même pause, le même journal.
- **Un circuit** : ce qu'une IA ou un programme écrit est gardé tout de suite et marqué « à vérifier »
  quand l'accès est « à relire » ou que la valeur est lue ou déduite. L'accueil liste ces entrées ;
  seule une personne confirme. Le droit « proposer » des accès disparaît ; les accès qui l'avaient
  deviennent « modifier », à relire.
- **Ce qui attend encore un accord** : la structure demandée par une IA, et ce qu'écrit un membre
  dont le rôle est « proposer » (une règle entre personnes, pas la relecture d'une machine).
- **Le réveil d'agent est supprimé** : l'adresse, la table, l'action de routine. Une routine qui en
  réveillait un est gardée, en pause, avec ses mots.
- **Deux clés d'un espace ne portent jamais le même nom** : c'est leur nom qui signe.
- Le guide d'une tâche planifiée ne dit que ce que l'aide des assistants écrit, lue le 22/12/2026.
  Celle de ChatGPT ne dit pas si une tâche atteint un connecteur ajouté à la main : l'écran le dit.

## D-040 · Un rappel sonne, ou il n'est pas un rappel (038)

Pris en autonomie, plan validé le 22/12/2026. Les rappels arrivent sur les appareils de la personne par les
notifications de son navigateur : ni application à publier, ni compte tiers. Le contenu est chiffré pour
chaque appareil. La clé d'envoi se déduit du secret de l'installation (`TRAME_SECRETS_KEY`) : rien à régler,
mais changer ce secret oblige chacun à réactiver ses appareils.

Un appareil est à la personne, pas à l'espace. Il se retire tout seul quand le navigateur ne répond plus, au
moment d'un envoi : aucune tâche de fond. Se déconnecter le rend muet.

Le chat ne garde que ce qu'une IA doit suivre, une compétence, et l'écran dit que rien ne sonne à cette heure.
Un rappel n'y est plus accepté ; ceux qui y étaient partent par e-mail.

## D-039 · Un modèle est un réglage, une entrée qui revient est une routine (037)

Pris en autonomie, plan validé le 22/12/2026. Un modèle n'a de sens que pour les champs de sa
collection : il vit dedans, pas dans une notion de plus, et oublie ce que la structure retire. Une entrée
qui revient n'est pas un réglage de l'entrée : c'est une routine dont l'action est « créer une entrée
depuis un modèle », car le « quand » existe déjà. Elle écrit par le même Changement que tout le monde,
signé « routine » et annulable, dans la même transaction que son prochain réveil : jamais deux fois.

Une personne est un membre de l'espace, gardé par son identifiant. « Moi » se garde tel quel dans un
filtre et vaut pour qui regarde ; dans une entrée il devient la personne qui écrit. Un membre parti reste
lisible là où il était nommé.

## D-038 · Le texte gardé est celui qui est tapé (036)

Pris en autonomie, plan validé le 22/12/2026. L'éditeur montre la forme en cachant les signes, il ne
réécrit jamais le texte : ce que l'IA a écrit ressort au caractère près. C'est pourquoi l'éditeur est
CodeMirror et non un traitement de texte qui convertit dans les deux sens. Il n'est chargé que quand on
écrit (183 Ko compressés).

Un lien vers une entrée est un lien Markdown ordinaire, `[titre](trame:<id>)` : lisible ailleurs, sans
syntaxe propre à Trame. Il compte dans « Liées ici » sans créer de champ. Le nom d'une entrée sans titre
est sa première ligne sans les signes, calculé à un seul endroit (`entryName`) pour la console, le
serveur, le connecteur et l'export.

## D-037 · Une règle vaut pour ce qu'on écrit ensuite (035)

Obligatoire, bornes et valeur de départ se vérifient à l'écriture, jamais sur ce qui existe : une
ancienne entrée reste modifiable, et la structure dit combien d'entrées n'ont pas encore de valeur.
Seul « sans doublon » exige que la collection soit déjà propre, car sinon la règle serait fausse dès le
départ. La valeur de départ est posée par le serveur, donc aussi quand l'IA écrit ; `null` veut dire
« laissé vide exprès ». Une valeur posée ainsi n'a pas de provenance : personne ne l'a dite.

L'export CSV sort ce que l'écran montre (filtre, ordre, colonnes). La sauvegarde complète reste
l'export de l'espace. L'import CSV est abandonné : l'IA lit le fichier.

## D-036 · Les étapes sont un regard, pas une règle

Pris en autonomie, plan validé le 22/12/2026 (spec 034). La règle « Suivre les étapes » disparaît,
et avec elle la notion de règle d'une collection : tout champ à choix simple peut donner les
colonnes, et c'est la vue qui dit lequel. La migration garde à chaque vue ce qu'elle montrait. La
vue « Par échéance » devient la liste du calendrier, qui ne s'arrête plus au mois ; une vue peut
fixer comment son calendrier s'ouvre. Un filtre lit aussi un champ de l'entrée liée, sur un seul lien :
avec plusieurs liées, une suffit, et « n'est pas » veut dire aucune. Pour l'IA, un tel filtre est
refusé si elle ne peut pas lire la collection liée, sinon elle la devinerait par ses réponses.

## D-035 · Une question posée à un tableau se garde dans une vue

Spec 033, construite en autonomie le 22/12/2026. Filtres, tri, groupes, résumés et colonnes sont des
réglages d'une vue, rangés par collection (`views.tables`). Un seul moteur pur,
`packages/contracts/table.ts`, sert l'écran et le connecteur : ils donnent les mêmes chiffres.
Essayer ne change rien pour les autres : un réglage vit dans l'adresse jusqu'à « Enregistrer dans la
vue ». La règle « Faire les totaux » disparaît : elle additionnait tout, sans choix ; la migration
0006 garde les totaux existants en résumés d'une vue. Les réglages impossibles sont refusés à
l'écriture, ceux d'un champ supprimé ensuite sont ignorés à la lecture.

## D-034 · On corrige là où on lit

Spec 032, construite en autonomie le 22/12/2026. Une valeur se change dans la cellule du tableau ;
le nom, lui, ouvre toujours la fiche. Au doigt, la ligne ouvre la fiche : une cellule est trop
petite pour y écrire. La saisie d'un champ est un seul composant (`FieldInput`), pour la fiche, la
cellule et la barre d'actions groupées. Une action groupée est un seul Changement, 200 entrées au
plus, donc une seule annulation ; ce qui ferait perdre une valeur est dit avant.

Déplacer une collection se confirme, et son ancienne adresse mène à sa nouvelle place.

## D-033 · La carte de l'espace se calcule, ne se garde pas

Spec 031, construite en autonomie le 22/12/2026. La carte et ses points à regarder sont lus de la
structure à chaque visite : rien n'est gardé à part, donc rien ne peut être faux ou périmé. Un seul
moteur pur, `packages/contracts/map.ts`, sert la console et le connecteur : l'écran et l'IA disent
la même chose. Chaque point est une règle sur des genres (champ montant ou nombre, lien, date
d'échéance, agrégat, routine), jamais sur un usage. Le placement est automatique (colonnes selon
les liens, rangées selon la forme de l'écran) : pas de positions à la main, pas de table de plus.

Le nombre d'entrées par collection passe par une seule fonction (`countEntries`), lue par la carte
(`GET /v1/spaces/:id/counts`) et par le connecteur.

## D-032 · Le connecteur donne tout et écrit sans doublon

Spec 030, construite en autonomie le 22/12/2026. La carte (`find`) donne la définition entière de
chaque champ, en JSON qu'une IA peut renvoyer telle quelle : options et couleurs, collection visée
par un lien (avec son nom), formule, source d'un agrégat, réglages d'affichage, et la description
de la collection. `type.update` ne change que ce qu'on lui envoie : déplacer ou renommer une
collection ne demande plus de renvoyer ses champs ; une liste `fields` envoyée remplace la liste
entière. Les consignes disent qu'une nouvelle collection va dans l'app à laquelle elle appartient.

`entry.create` accepte `match`, la clé d'un champ texte unique : l'entrée qui porte déjà cette
valeur est mise à jour au lieu d'être doublée, dans le même Changement. Le dédoublonnage reste de
la donnée : la personne ou son IA choisit le champ unique (un lien, une référence, une empreinte
composée). Un programme sans IA passe par la même porte, avec une clé : `docs/API.md`.

## D-031 · Recentrage du 22/12 : ce qu'on garde, refond et retire

Pris avec le propriétaire le 22/12/2026, après un recul sur tout le produit. Trame ne lance aucune
IA : les tâches planifiées des assistants (ChatGPT, Claude) font le travail qui demande de
réfléchir, et Trame garde les données, les règles et le journal.

- Retiré du plan : tableau croisé, import CSV (l'import par l'IA le couvre), champ « script »,
  réveil d'agents par Trame, routines qui appelleraient un service sans IA, prix à l'appel.
- Refondu : un seul circuit de contrôle (« à vérifier » et annulation, sans niveau « proposer »
  pour les valeurs) ; la règle « totaux » devient les résumés des vues ; la règle « étapes » devient
  un réglage de tout champ choix ; la vue « Échéances » rejoint le calendrier ; le canal « chat »
  des routines ne sert qu'aux compétences ; la notion « Agent » devient « Accès » (assistants et
  programmes, mêmes droits) ; l'entrée récurrente devient une action de routine depuis un modèle.
- Plan : specs 030 à 039 (`docs/ROADMAP.md`). Services, packs et facturation restent à discuter.

## D-030 · Champs calculés et formats : calculés à la lecture, jamais gardés

Décidé le 21/12/2026 par l'auteur (« Oui, merci. Les formats d'affichage m'intéressent également »,
lot A proposé : liens inverses, agrégats, formules). Deux natures de champ en plus : **agrégat**
(nombre, somme, moyenne, minimum, maximum des entrées liées, dans un sens ou dans l'autre) et
**formule** (petit langage : + − × ÷, comparaisons, et/ou/non, today, days, round, min, max, abs, if,
empty, mots en français ou en anglais). Leur valeur est calculée par le serveur à chaque lecture, à
un seul endroit, pour la console, le connecteur et les agents : rien n'est gardé, donc rien ne
périme et aucune migration. Les montants se calculent en centimes. Un calcul impossible (champ vide,
monnaies mêlées, division par zéro) donne une valeur vide, jamais une erreur. Écrire dans un champ
calculé est refusé (`value_computed`). Une formule fausse, une boucle, un agrégat sans lien sont
refusés à l'enregistrement de la structure. Le moteur vit dans `@trame/contracts` pour que la console
vérifie une formule en direct exactement comme le serveur. « Liées ici » montre l'autre côté de
chaque lien, sans rien écrire. Les **formats d'affichage** (adresse e-mail, téléphone, web cliquables ;
décimales, pourcentage, barre, unité ; montant signé et coloré ; date courte, longue ou relative ;
couleur des options) ne changent jamais la valeur gardée. Le tableau garde ses cinq premières
colonnes saisies et ajoute les champs calculés après, pour qu'un total ne soit jamais caché ; le choix
des colonnes vient avec le lot B.

: chaque écran tient à 20 collections et dit ce qui est branché

Décidé le 21/12/2026 par l'auteur (« Lance les corrections » après l'audit `specs/028-ux-audit`).
Réglages en six onglets (Espace, IA et agents, Routines, Services, Données, Compte), l'onglet dans
l'adresse (`?tab=`) ; IA et agents en deux blocs titrés. L'Accueil dit ce qui est branché (IA,
routines actives, agents actifs), chaque élément ouvre son onglet. Une page de plusieurs collections
en montre une seule au choix (`?t=`) ; une vue garde « toutes », « une seule » ou « plusieurs »
collections. Les sources de l'agenda sont une liste groupée par app, et la grille s'ouvre au plus
tard sur le premier événement des jours montrés. Une entrée déplacée montre sa note d'origine, lue
dans le premier `entry.moved` de son historique (rien de nouveau en base). Une compétence dit
quelles routines la suivent. Une case jamais cochée se lit « non ».

## D-028 · Reprendre des données : l'IA lit tout, puis propose

Décidé le 21/12/2026 par l'auteur : « il faut que l'IA puisse aller lire tout… proposer une
structure de reprise… il n'y a pas de règles à mettre ». L'import à règles de la 020 (genres de
Jarvis devenus types, champs devinés par le code) est retiré. Reprendre des données, de Jarvis ou
de tout autre outil, se fait en deux temps. 1) Dans Réglages, « Reprendre des données » : la
personne dépose des fichiers ou un `.zip` ; le `.zip` est ouvert dans le navigateur, chaque fichier
devient un fichier de l'espace (Drive de la personne), son chemin gardé dans son nom, par le tuyau
unique (Changements annulables). 2) Son IA lit tout par MCP : la carte dit combien de fichiers
attendent, `find {files:"unfiled"}` les liste, `show {file}` lit chacun ; elle propose apps,
collections et champs avec `shape`, que la personne valide, puis écrit les entrées avec la
provenance « lu dans » le fichier, que la personne vérifie (D-027). Aucune règle de conversion dans
Trame : le code ne connaît aucun format d'outil.

L'export de Trame devient sans perte : en plus des fiches Markdown, un `trame.json` par espace garde
apps, collections et champs, vues, compétences, routines, chaque valeur telle qu'elle est stockée et
sa provenance ; les compétences sortent aussi en `SKILL.md`, et une case à cocher se lit « oui » ou
« non ». Un export de Trame se reprend donc comme le reste : déposé, puis lu par l'IA.

## D-027 · Une valeur lue ou déduite attend qu'une personne la vérifie

Pris en autonomie le 21/12/2026. Une valeur peut être dite, lue dans un fichier ou déduite. Les deux
dernières viennent d'une IA ou d'un agent : la personne les voit « à vérifier » sur la fiche, avec
leur source et la phrase lue. « C'est juste » les rend confirmées (opération `entry.confirm`, la
source et la phrase gardées) ; « Corriger » écrit la bonne valeur, qui devient dite par la personne.
Chaque geste est un Changement annulable. Un agent ne confirme jamais : seule une personne vérifie
(dans la console, ou par ses mots dans le chat de son IA). Une vue peut ne garder que les entrées
avec une valeur à vérifier (filtre `unsure`), et s'épingler à l'accueil.

## D-026 · Une routine se règle à la minute ; l'agenda montre ses passages

Demandé par le propriétaire (« les routines doivent pouvoir être programmées à l'horaire qu'on
veut »), construit en autonomie le 21/12/2026. Une routine porte une heure et une minute ; une
routine enregistrée avant n'a pas de minute et garde l'heure pile. L'horloge ne tourne plus à chaque
heure : elle dort jusqu'au prochain réveil connu (une heure au plus, sans rien lire), et apprend en
mémoire tout réveil plus proche écrit entre-temps. La base n'est donc touchée que lorsqu'une routine
est due, comme avant.

Écart assumé avec REGLES §2 (« toutes à l'heure pile ») : deux routines à 07:15 et 07:45 réveillent
la base deux fois au lieu d'une. C'est le choix de la personne, pour ses propres routines ; les tâches
techniques de Trame restent à l'heure pile. À surveiller avec `node bases.mjs status`.

L'agenda montre chaque routine aux moments où elle passe dans les jours affichés : chaque jour, son
jour de la semaine, ou, pour une échéance, les jours où une entrée tombe le nombre de jours surveillé.
Une routine en pause n'apparaît pas ; une source « Routines » se masque comme les autres ; un clic
ouvre Réglages › Routines. Un passage n'a pas de durée : seule son heure est écrite.

## D-025 · La compétence est la dixième notion ; le « brief » codé disparaît

Pris le 20/12/2026 avec le propriétaire, construit en autonomie le 21/12/2026. Une compétence dit,
en Markdown, comment faire une chose (un bilan, une façon de ranger, une réponse type) ; sa
description dit quand s'en servir. Elle appartient à un espace et s'écrit par le Changement unique
(`skill.create`, `skill.update`, `skill.delete`, chacun annulable), comme le reste de la structure.

Toute IA la lit par le connecteur : la carte de `find` liste les compétences, l'outil `skill` en
donne le texte. Une routine peut « suivre une compétence » : Trame ne fait tourner aucune IA, donc
la routine dépose dans le chat de la personne un message qui demande à son IA de lire la compétence
et de la suivre ; envoyer une compétence par e-mail ou au téléphone est refusé
(`skill_needs_assistant`). Un agent réveillé par une routine reçoit la compétence avec les mots.

Le « brief » (prochains 7 jours, changements en attente, notes) était un usage écrit dans le code :
il est retiré. Une routine fait désormais l'une de trois choses (rappeler, suivre une compétence,
réveiller un agent), contrainte vérifiée par la base. Aucune routine « brief » n'existait en
production ni en staging. Le format d'échange est le fichier SKILL.md (en-tête `name`,
`description`, puis le Markdown) : importé tel quel, exporté tel quel.

## D-024 · Une vue peut couvrir tout l'espace ; « à faire » est une vue, pas un écran

Pris en autonomie le 21/12/2026. Une vue montre une app, une collection seule, ou tout l'espace
(ni app ni collection). Elle garde un filtre lu par genre de champ, donc valable d'une collection à
l'autre : certaines collections, les entrées avec une case non cochée, les dates d'aujourd'hui, des
7 prochains jours, à venir ou passées. Elle peut être épinglée à l'accueil, qui montre ses premières
entrées et coche une case en un Changement. Une liste « à faire », « à payer » ou « cette semaine »
n'est donc qu'une vue enregistrée par la personne : aucun écran ni mot d'usage dans le code.

L'agenda et la forme « Calendrier » d'une vue sont un seul calendrier : jour, semaine, mois, liste,
de 00:00 à 24:00. Chaque champ date place ses entrées avec son heure et sa fin ; un créneau libre
ajoute une entrée à cette heure (on choisit la collection s'il y en a plusieurs) ; glisser une entrée
change sa date en gardant sa durée, dans un Changement annulable. Le mode choisi et les collections
masquées restent sur l'appareil. Les routines apparaîtront dans l'agenda avec la spec 025.

## D-023 · Trois réglages de champ plutôt que de nouveaux genres

Pris en autonomie le 21/12/2026. Une heure et une durée ne font pas un nouveau genre de champ : un
champ date reçoit deux réglages, « avec l'heure » et « avec une fin ». Sa valeur reste du texte
ISO, triable et lisible par toute IA : `AAAA-MM-JJ`, `AAAA-MM-JJTHH:MM`, ou `début/fin`. Un jour seul
dans un champ avec l'heure commence à minuit ; une fin avant le début est refusée. Les sept premiers
caractères comparent toujours les jours, donc routines, échéances et agenda lisent les trois formes
sans cas à part. Le seul genre ajouté est « case à cocher » (oui ou non), qu'aucun autre ne
remplaçait proprement. Le texte long se lit en Markdown partout (fiches, fichiers `.md`) ; le rendu
fabrique des éléments, jamais du HTML, et ne suit que les liens http, https et mailto. Les réglages
d'un champ existant se changent comme son nom, dans le même Changement annulable.

## D-022 · Tout est collection : plus de notes à part

Décidé le 2026-12-21 (spec 021), en application de D-021. Les notes étaient des entrées sans type,
avec leur écran, leur opération `note.file` et une règle à part pour les agents. Désormais toute
entrée appartient à une collection, et chaque espace reçoit à sa création une collection ordinaire
« Notes » (titre facultatif, texte obligatoire), dans la langue de qui le crée. L'espace nomme sa
collection d'arrivée (`capture_type_id`) : la palette, Telegram et l'assistant y écrivent une note
rapide ; son propriétaire la change dans Réglages › Espace, ou n'en choisit aucune, et une note
rapide est alors refusée avec la raison.

Ranger, c'est déplacer : `entry.move` change la collection d'une entrée, même identifiant, avec les
valeurs de la nouvelle collection, annulable. La migration a réécrit l'historique ancien
(`note.file` devient `entry.move`, `note.filed` devient `entry.moved`), si bien que les anciens
rangements restent annulables. Une collection vit seule ou dans une app, avec ses vues et ses
droits (assistants, agents) comme une app. Chaque champ peut être obligatoire ; sans réglage, seul
le titre l'est.

## D-021 · Générique partout, et la Compétence comme dixième notion

Décidé par l'auteur le 2026-12-21. Trame ne connaît aucun usage : bilan, tâche, brief ou dépense ne
sont jamais des fonctions, mais des données (collections, champs, vues, routines, compétences).
La règle était posée dès le départ ; des cas à part sont pourtant entrés dans le code (notes sans
type, brief écrit en dur, Agenda écran à part, heures fixes). Elle devient le principe II bis de la
constitution, avec un critère dans chaque spec, et le code est repris pour la tenir (spec 021).

La Compétence (option A, plutôt qu'une collection traitée à part) dit comment faire une chose : ce
qu'elle lit, les étapes, la forme du résultat en Markdown, où le ranger. Une routine = quand +
compétence + qui + où. Toute IA branchée la charge par le connecteur ; elle s'importe et s'exporte
au format `SKILL.md`. Les textes longs et les fichiers `.md` se lisent rendus dans l'application.

## D-020 · Jarvis entre par les réglages, pas par un script

Remplacée par D-028 : l'import à règles a été retiré.

D9 prévoyait un script lancé par l'auteur contre la base. Il devient une ligne des réglages
(« Importer depuis Jarvis ») : la personne y dépose le `.zip` que donne « Exporter » dans Jarvis,
voit l'app, les types, leurs champs et les nombres, puis confirme. Ainsi l'import passe par le tuyau
unique, au nom et avec les droits de la personne (modifier l'espace), sans accès à la base, et sert à
toute personne qui vient de Jarvis.

Chaque genre devient un type d'une nouvelle app « Jarvis » (une `note` reste une note). Les champs
sont déduits des valeurs : jour réel → date, nombres → nombre, oui/non et listes de mots → choix,
quelques mots qui reviennent → choix, le reste → texte court ou long. L'origine (dit, lu, déduit)
devient la provenance. Ce qu'aucun champ ne tient (champs d'une note, liens vers une note) est écrit
dans le texte : rien ne se perd. Un nom de type pris reçoit « (Jarvis) » ; rien d'existant ne change.
L'écriture se fait par lots de 200 opérations (app et types, champs lien, fiches et fichiers, liens) ;
si un lot échoue, les lots déjà écrits sont annulés. L'export de Trame, lui, n'est pas réimportable :
il donne des textes lisibles, pas les définitions de champs.

## D-017 · L'agenda lit Google à l'affichage et ne garde rien

Complétée par D-051 : la lecture à l'affichage reste, la synchronisation d'une collection s'y ajoute.

L'agenda d'un espace montre ses fiches datées (tous les champs date, échéances marquées) et, pour
qui l'a branché, les événements de son Google Agenda principal. Lecture seule
(`calendar.events.readonly`, même client OAuth que le Drive) : les événements sont lus à
l'ouverture de l'agenda, sur 62 jours au plus et 250 événements, et jamais écrits en base. Seul le
lien est gardé, scellé, par compte (pas par espace : l'agenda Google est celui de la personne). Un
refus de Google (jeton retiré ou expiré) marque le lien « à reconnecter » au lieu d'une erreur ;
débrancher le révoque chez Google. Pas de synchronisation ni d'interrogation régulière : la base ne
se réveille que quand quelqu'un regarde. Une journée entière suit Google : date de fin exclue.

## D-018 · La page publique montre une journée, pas une liste d'arguments

La page `/` raconte une journée heure par heure (exemple dit comme tel) : Trame agit à l'heure dite et
dort entre deux. Les images sont de vraies captures de la console sur un compte de démonstration. Une
porte (Telegram, Drive) n'est nommée que si l'installation l'a branchée (`GET /v1/capabilities`, sans
base). Pas de prix affiché tant que rien n'est payant.

## D-050 · Le bureau a sa propre interface

L'application Windows n'est pas la console dans une fenêtre. C'est une petite présence posée
au-dessus du travail (pastille, conversation avec les schémas, bilan de l'appel, ce qui attend),
selon la maquette « conversation ». Tauri plutôt qu'Electron : le navigateur déjà présent dans
Windows, un installateur de 1,5 Mo. L'interface est servie par Trame à `/companion` : elle évolue
sans réinstaller. L'écran ne peut demander que trois choses à la fenêtre : sa taille, la déplacer,
ouvrir Trame. La console, elle, peut s'installer comme une application depuis le navigateur.

## D-051 · Une collection et l'agenda se suivent, au choix de la personne

La personne choisit une collection datée ; ses fiches à venir deviennent des événements, et si elle
le demande ses événements deviennent des fiches. Le côté qui a changé parle ; si les deux ont
changé, le dernier. Un événement effacé retire la fiche qu'il avait créée, mais une fiche née dans
Trame reste, sans sa date. Ce qui vient de l'agenda passe par le tuyau unique, annulable. Les
événements qui se répètent ne sont pas copiés : ils restent affichés. Rien n'interroge : Google
frappe à la porte quand quelque chose change, Trame part après chaque écriture, et ouvrir l'agenda
rattrape le reste. L'autorisation passe de lecture seule à `calendar.events`.

## D-052 · Ce qui est proposé se dessine depuis la proposition

Une structure d'app se montre avant d'exister, avec tous ses champs, ses choix et ses liens. Tant que
ce n'est qu'une idée, l'IA la dessine, et Trame refuse un dessin incomplet (un choix sans options, un
lien sans cible). Dès que c'est une proposition ou une chose qui existe, le dessin vient de la donnée,
jamais de l'IA : ce qu'on accepte est ce qu'on voit. Une app entière est un seul Changement : un
accord, une annulation. Trame range lui-même les étapes dans l'ordre (liens dans les deux sens,
calculs, vues) au lieu de refuser. Les gestes sur un dessin (toucher, garder, rendre réel) valent pour
toutes les formes.

## D-053 · Donner n'est pas garder, et un fichier se dessine avant de se prendre

Un fichier donné dans la conversation est lu une fois et reste une heure dans la mémoire du serveur :
ni la base ni le Drive ne le reçoivent. Ce que Trame y a lu reste dans la conversation. Le garder est
une demande de la personne, et devient alors un Changement annulable. Un document, un classeur, sont
des dessins comme les autres : on les voit, on les corrige en parlant, le fichier n'est fabriqué qu'au
moment de le prendre. Ses lignes sont relues dans Trame à ce moment-là : l'IA dit quoi lire, jamais les
valeurs. Une image du dehors n'est montrée que si son adresse est venue telle quelle d'un outil ou de la
personne, et elle passe par le serveur : une adresse inventée pourrait emporter ce que l'IA sait.

## D-054 · La réponse est dans le chat, et un seul lecteur la lit

On parle à Trame surtout dans le chat : la réponse y est entière, en Markdown, aussi longue que la question
le demande. Un dessin l'accompagne quand on le demande ou quand les mots ne suffisent pas ; il se tient là où il
a été fait, à une place que le serveur écrit lui-même. Le Markdown est lu une seule fois, par `@trame/render`,
pour l'écran, les PDF et Word : deux lecteurs finissent par lire deux choses. Un document est donné avec son
lien : vers son Drive à qui le possède, vers Trame à tout autre membre, pour que ses droits soient vérifiés.

## D-055 · Un format connu de tous plutôt qu'une forme à nous

Un schéma s'écrit en Mermaid, une formule en LaTeX, un tableau en Markdown : le texte se copie dans GitHub,
Notion ou Obsidian et s'y dessine. Six formes maison disparaissent (texte, tableau, options, chiffres, schéma,
étapes) ; sept restent, celles qui portent des données vivantes, des nombres ou une réponse à donner. Chaque
format est une pièce de `@trame/render` : ce que l'IA doit en savoir, comment le dessiner, ses mots quand on ne
peut pas. Le serveur vérifie chaque pièce avec le lecteur qui la dessinera, et rend à l'IA ce qui est faux avec
la raison exacte. Un dessin qui irait chercher une image, ouvrir un lien ou lancer du code n'est pas montré. Les
anciennes formes sont lues une seule fois, dans `packages/contracts/visual.before.ts`.

## D-056 · Une page de l'IA vit dans un cadre qui n'atteint rien

Un simulateur ou une comparaison qu'on règle demande une vraie page. L'IA l'écrit dans un bloc `page`, en dernier
choix. Le cadre n'a pas notre origine : ni compte, ni page de Trame, ni mémoire du navigateur. Ses règles
refusent tout chargement et tout envoi, et la console refuse à tout cadre une adresse qui n'est pas la sienne. La
page reçoit les couleurs, dit sa hauteur, et peut proposer une phrase après un toucher : la personne l'envoie ou
non. Elle n'agit jamais. Le serveur relit la page sans la lancer et la rend à l'IA quand elle ne peut pas marcher.

## D-057 · Une app se demande

La personne ne sait pas qu'elle peut faire créer une app : l'accueil le lui montre avec des phrases à dire, et l'IA le
propose quand trois notes au moins sont du même genre, en une question, sans rien créer avant le oui ni insister après un
non. Pour qu'elle le voie, Trame lui rend les notes qui attendent chaque fois qu'elle en écrit une. Aucune barre de
couleur à gauche dans Trame ni sur la page publique : un fond ou une icône dit la même chose.

## D-058 · Google dit qui tu es, pas que le compte est à toi

« Continuer avec Google » crée un compte après l'acceptation des conditions, et l'ouvre ensuite d'un toucher. Une
adresse qui a déjà un compte n'est jamais ouverte sur la seule parole de Google, car l'inscription par e-mail ne vérifie
pas l'adresse : le mot de passe est demandé une fois, puis l'identifiant Google (pas l'adresse) ouvre le compte. Trame
ne demande que l'identité ; le Drive et l'agenda restent des accords séparés. Le code parle d'« identité » : le nom du
fournisseur ne vit que dans son adaptateur, qui donne l'adresse de retour (`/auth/google/callback`).

## D-059 — Un visage quand on parle, la conversation quand on écrit

L'appel montre une mascotte (tisserin par défaut, pelote ou chat au choix, gardé sur le compte), sa dernière phrase et le
bouton pour raccrocher ; un dessin ou une liste prend la place et la mascotte se range en haut. Sur ordinateur elle ne vit
que dans la conversation et la petite fenêtre. La durée d'appel est celle du micro ouvert, comptée par jour et lue par
mois ; le plafond est un port de `features/assistant`, posé par les forfaits.

## D-060 — Le rangement quotidien est une routine, et le doute laisse la note en place

L'IA de Trame range les notes qui attendent à l'heure choisie (21 h par défaut), par des déplacements annulables. Elle ne
crée rien, ne supprime rien, et n'est pas appelée si aucune note n'est nouvelle. Un vocal Telegram devient une note mot
pour mot : le bot répète ce qu'il a compris, car c'est le seul moment où la personne peut corriger sans ouvrir Trame.

## D-061 — La copie Drive est à sens unique, faite par différence, chez la personne

Chaque membre peut avoir la copie lisible d'un espace dans son propre Drive (Trame › Copie › Espace › App › Collection),
aux mêmes dossiers que l'export. Trame garde l'empreinte de chaque fiche et n'écrit que ce qui a changé. Elle ne lit pas ce
que la personne y modifie : deux endroits où écrire la même chose finiraient par se contredire. Seules les fiches écrites par
Trame vont à la corbeille du Drive ; un original déposé n'est jamais touché.

## D-062 — Deux forfaits, sans renouvellement, et rien de repris

Gratuit et Plus. On paie une période, elle s'arrête d'elle-même ; Trame prévient avant et à la fin. Les limites ne portent
que sur l'ajout : ce qui existe reste visible, modifiable et exportable. Un espace suit le meilleur forfait de ses
propriétaires ; les invités ne paient rien et utilisent leurs propres minutes. Les minutes achetées n'expirent pas. Une
installation sans boutique n'a aucune limite, et un administrateur a toujours Plus. La boutique est un adaptateur : seul un
message signé, compté une fois par numéro de vente, ouvre quelque chose.

## D-063 — La page publique a une adresse par langue, et l'aide vit au même endroit

`/fr` et `/en` sont de vraies pages, rendues par le serveur, chacune nommant sa jumelle ; `/` ne fait qu'orienter. L'adresse
décide la langue et la garde. Les pages d'aide sont des données (titre, étapes, tableau, phrases à copier) dans un seul
gabarit : en ajouter une n'est pas écrire un écran. Ce qui est dit d'un autre produit porte sa source et sa date. Les mots de
ces pages peuvent nommer les prestataires, comme les pages légales ; leurs composants, non. Une installation d'essai se cache
des moteurs avec `TRAME_HIDDEN=1`.

## D-064 — Un espace Administration, pour une adresse prouvée, qui compte et ne lit pas

Un bouton en bas de la barre, hors des réglages et hors des espaces, visible du seul administrateur. Les adresses viennent de
`TRAME_ADMINS`. Écrire une de ces adresses à l'inscription ne suffit pas : le rôle n'arrive qu'une fois l'adresse prouvée, par
le lien de nouveau mot de passe reçu dessus ou par le compte Google qui la porte. Chaque appel revérifie la liste. L'écran
montre des comptes, des quantités et des coûts, jamais un contenu. L'administrateur peut offrir un mois ou des minutes, et
arrêter une période (la boutique n'annonce pas les remboursements) ; chaque geste est une ligne du journal.

## D-065 — Le dépôt est public, et le reste

Décidé le 24/12/2026 par le propriétaire (remplace « dépôt privé » du 20/12) : les contrôles GitHub tournent sans compte de
facturation. Tout l'historique, les images et les textes des demandes de fusion ont été relus avant. GitHub refuse désormais un
envoi qui contient une clé connue. Donc jamais de secret, de donnée d'une vraie personne, de coût ni de stratégie interne dans
une spec, une capture, un commit ou une demande de fusion ; les captures se font avec des comptes de démonstration.

## D-066 — Garder d'abord, proposer une seule fois, et vérifier au lieu de demander à l'IA d'y penser

Une chose donnée est gardée tout de suite. Si rien ne convient, une seule proposition porte tout : la structure, ce qui y
entre et le rappel ; un oui fait tout, une annulation défait tout. Les instructions données aux IA sont courtes ; ce qui ne
doit jamais être oublié est vérifié par les outils, pour toute IA qui parle à Trame : une proposition qui perdrait les mots
si on dit non est rendue, une date à venir sans rappel aussi, un lien dont un calcul dépend est signalé. Six compétences sont
fournies ; celle d'un espace prend la place de son homonyme. Une trentaine de phrases réelles et leur résultat attendu
(`scripts/trial`) se rejouent avec la vraie IA à chaque changement des instructions, des outils ou des compétences.

## D-067 — Une écriture dit ce qu'elle change ailleurs, et un total ne se tait jamais sans raison

Avant et après chaque écriture, Trame compare les valeurs calculées des fiches qu'elle touche ; la console et les IA le disent
(« Revolut · Solde 88 € → 100 € »). Rien n'est gardé en plus : c'est lu, pas écrit. Un total peut suivre deux repères sans lien
à remplir : la même chose visée et la même période, ce qui suffit pour une limite par mois. Des montants de devises différentes
ne s'additionnent qu'au taux donné par la personne ; sans taux, pas de résultat, et la carte dit pourquoi. Elle dit aussi quelles
entrées restent hors des totaux. Une structure qui relie des montants sans rien additionner est rendue à l'IA avant d'être proposée.

## D-068 — Une photo rangée est lue une fois ; une recherche internet part seule

Un scan ou une photo rangé sans texte est lu à la première demande par l'IA de Trame, dans la limite du jour, et ses mots restent
avec le fichier : la recherche et toutes les IA de la personne les ont ensuite. Une IA qui l'a déjà lu donne ses mots en le
déposant. La recherche internet n'envoie qu'une question, jamais la conversation ni l'espace ; un nom de membre, un e-mail ou un
numéro la fait refuser avant l'envoi. Les sources s'affichent toujours sous la réponse, sans compter sur l'IA. Un seul oui peut
aussi ajouter un champ et le remplir. Une recherche dans Trame qui ne trouve pas tous les mots montre ce qui en a une partie.

## D-069 — Une habitude de rangement est une phrase, à une seule personne

Ce que la personne corrige ou demande « toujours » est retenu en une phrase courte, par espace, quarante au plus. Elle est à elle
seule : les autres membres ne la lisent pas, un programme à clé non plus. C'est une préférence, pas une donnée de l'espace : elle
s'écrit à côté du conduit des Changements et ne s'annule pas dans l'historique, elle se corrige et s'efface dans les réglages. Le
rangement quotidien les suit, mais n'en retient jamais seul ; il peut proposer une structure et programmer un rappel, jamais
accepter.

Les outils comprennent les petites fautes d'une IA au lieu de refuser : un identifiant recopié avec une lettre fausse désigne la
seule chose qui commence pareil, un réglage dit un cran trop haut est remis à sa place, un lien se dit par son nom jusque dans un
modèle. Un refus dit quoi corriger, avec les identifiants à employer. Un rappel seul ne suffit plus à une note sans place.

## D-070 — Un nom choisi reste, un appel se nomme à la fin

Une conversation écrite porte ses premiers mots. Un appel est nommé une seule fois, quand il finit, à partir de ce qui a été dit ;
sans IA ou la limite du jour atteinte, ses premiers mots suffisent. Les appels d'avant reçoivent leur nom à l'ouverture de la liste,
huit à la fois : rien ne tourne en fond pour cela. Le nom donné par la personne n'est jamais remplacé.

Au téléphone, « + » prend le centre de la barre. « Chercher » reste en haut et « Historique » passe dans le menu du compte : cinq
places, c'est ce que le pouce atteint. Un document s'enregistre par un seul bouton qui écrit le format et l'endroit, et tout
rangement dit le chemin, avec Ouvrir et Télécharger.

## D-071 — Le compagnon est la mascotte, et sa place est un bord

Au repos la fenêtre n'est que la mascotte : la tenir la déplace, la cliquer ouvre la conversation, s'en approcher montre Parler et
Écrire. Lâchée, elle va au bord le plus proche, à gauche ou à droite, et tout s'ouvre vers l'intérieur de l'écran. Le programme retient
le coin choisi, pas la dernière position : ouvrir puis réduire ramène toujours au même endroit. Un appel se réduit sans être coupé.

## D-072 — Un seul message le matin, et ce qui attend le réseau reste à son auteur

Le message du matin est une routine de plus, une par personne, calculée sans IA pour tous ses espaces : agenda, échéances, retards,
accords attendus. Vide, il ne part pas. Les rappels de la même minute et de la même voie entrent dedans. Il se tait plutôt que de
répéter.

Sans réseau, Trame ne garde que ce qui ajoute (une note, une fiche) : modifier de mémoire écraserait ce qui a changé entre-temps. Ce
qui attend est rangé sous le compte qui l'a écrit, et la page hors ligne n'en montre que le nombre. Si la réponse du serveur se perd
après l'écriture, la note peut arriver deux fois : mieux vaut un double qu'une note perdue. Trame ne garde aucune de ses pages sur
l'appareil.

Ce qu'une autre application partage passe par une page qui demande quoi en faire : rien n'entre dans un espace sans ce geste.

## D-073 — Débrancher un service Google ne coupe pas l'autre

Google ne connaît qu'un accord par application : retirer un jeton retire tout. Débrancher l'agenda ou le Drive efface donc la clé que
Trame garde, et l'accord n'est retiré chez Google qu'avec le dernier service du même compte. Supprimer son compte retire tout.

L'agenda ouvert se relit au retour sur la page puis chaque minute. C'est la seule relecture régulière de Trame : elle n'existe que
devant quelqu'un, et s'arrête après un quart d'heure sans geste, pour que la base dorme.

## D-074 — Un lien d'invitation se copie, sans que Trame le garde

Trame ne garde que l'empreinte des liens. « Copier le lien » en crée donc un nouveau pour la même invitation ; ceux déjà envoyés
marchent encore (les vingt derniers copiés, et celui de l'e-mail). Un lien n'ouvre l'espace qu'à l'adresse invitée : le copier ne
donne à personne d'autre le moyen d'entrer. Si l'e-mail ne part pas, l'invitation reste et son lien est donné.

`/download/windows` est la seule adresse de l'installateur Windows. Le serveur la mène où il est gardé (`TRAME_WINDOWS_APP` pour une
installation d'essai), pour que la page publique et les réglages ne changent jamais.

## D-075 — Une panne s'écrit, sans rien montrer ni toucher la base

Toute erreur du serveur est aussi envoyée par e-mail aux administrateurs : une fois, puis au plus une fois par heure avec le nombre,
dix par jour. Le message dit la partie et le genre de l'erreur, jamais ses mots, qui peuvent citer quelqu'un. Le compte se fait en
mémoire : la base est peut-être ce qui a cassé. Un serveur arrêté n'écrit rien : GitHub interroge `/health` à l'heure pile et prévient.

## D-076 — Le premier pas est de parler, pas de brancher

Relier un assistant extérieur était la première étape d'un compte neuf ; c'est la plus longue et elle ne montre rien de Trame. On
commence par dire une chose, puis une app, un rappel, l'assistant. L'administration mesure ces pas en durée, jamais en contenu.

## D-077 — Arrivé par un canal, c'est arrivé

Une routine peut parler par plusieurs canaux à la fois. Si l'un échoue et qu'un autre arrive, elle est « envoyée », et la ligne dit
lequel a manqué ; elle n'a échoué que si rien n'est arrivé. Le travail de l'IA n'est fait qu'une fois, quel que soit le nombre de
canaux. Le premier canal reste dans son ancienne colonne : revenir à la version précédente ne fait taire aucune routine.

## D-078 — Une compétence se range sous un mot de la personne

La catégorie d'une compétence est un mot libre, facultatif, porté par la compétence elle-même : pas de liste à gérer, pas de
catégorie fournie. Écrite avec d'autres majuscules ou accents, c'est la même. Elle voyage dans le SKILL.md, et les IA la lisent et
l'écrivent, donc ranger trente compétences se demande en une phrase.

La fenêtre Windows suit la taille de ce qu'elle montre : rien de ce qu'elle montre ne doit donc prendre la sienne.

## D-079 — Tout ce que fait la console, les IA le font

Le chat, l'appel et le connecteur atteignent tout, par le même catalogue : chaque action nomme la route de la console qui la fait,
appelée au nom de la personne. Une règle n'est donc jamais écrite deux fois. Une route ou une opération nouvelle est donnée aux IA ou
réservée avec sa raison ; sinon le contrôle échoue et rien n'est fusionné.

Ce qui est définitif, part vers quelqu'un ou ouvre une porte attend un oui, vérifié d'abord pour qu'on n'accorde jamais une chose
impossible. Dans le chat, le oui vient d'un autre message de la personne. Par une autre IA ou à la voix, Trame ne voit pas les mots de la
personne : il refuse seulement un oui immédiat, et l'IA marque l'outil comme définitif pour que son application demande. Qui veut
plus de sûreté coupe les services de cette IA, ou la passe en lecture seule.

Restent à la main de la personne, avec un lien exact : mot de passe, paiement, accord chez un service, clé secrète, droits d'une IA,
suppression du compte.

## D-080 — Ce qui se montre passe par un seul chemin, qu'on écrive ou qu'on parle

En appel, la voix ne tient aucun dessin et ne connaît aucune notation. Tout ce qui se voit mieux qu'il ne s'entend est répondu par l'IA du
chat, avec ses propres outils, et s'affiche comme dans le chat ; la voix n'en dit que l'essentiel. Aucune forme (document, liste,
graphique) n'a de traitement à part.

Une IA croit volontiers avoir montré ce qu'elle a seulement lu. Ce n'est donc pas laissé à une consigne : le résultat d'une lecture dit
que rien n'est à l'écran, un dessin écrit en toutes lettres est dessiné, et un dessin annoncé mais absent est redemandé une fois.

Les mêmes chiffres sont un seul dessin : redemandés autrement, ils changent de forme sur place.

Un message vocal est un message : ses mots sont écrits, et la réponse est écrite et dite. Le son n'est pas gardé. Écouter compte dans la
limite du jour.

Les services sont une seule liste, visible d'emblée, la même dans les réglages et depuis la conversation.

## D-081 — Qui propose ne fait que lire, et un oui n'agit qu'une fois

Pris en autonomie le 26/12/2026, sur la demande « implémente tout ce que tu dois implémenter » (spec 083).

- **Chercher et agir sont deux moments.** Pendant la recherche, l'IA n'a que des gestes qui lisent, même si la
  personne a autorisé plus. L'action est écrite dans l'idée et lue avant de répondre.
- **Un catalogue ne reçoit pas un seul droit.** Une action qui en contient d'autres demande au service ce qu'est
  celle-ci : lire gratuitement part, tout le reste attend. « Toujours » ne vaut que pour l'action contenue.
- **Un refus est tenu par Trame, pas par la consigne.** Les mêmes faits redits autrement sont écartés pendant
  90 jours ; le même titre, pour toujours. « Plus tard » revient après sept jours.
- **Rare** : trois idées au plus par recherche, rien quand six attendent.
- **Comment choisir** est une compétence (« Propositions ») que la personne peut réécrire ; aucun usage dans le code.
- Une routine peut parler jusqu'à six fois par jour ; une seule recherche d'idées par personne.

## D-082 — Un compte, un accord ; inviter attend toujours le oui

Pris en autonomie le 26/12/2026, sur la demande « Google complet » (spec 084).

- **Un accord pour plusieurs services** du même compte, cochés par la personne. L'accès est copié à chacun, qui
  garde ses droits, se renouvelle et se retire seul. L'agenda et le dossier de Trame gardent leur propre accord.
- **Les adresses MCP officielles du fournisseur**, plutôt qu'un code à nous par service. Les réunions passent par
  l'agenda déjà relié : aucun accord de plus.
- **Inviter, c'est écrire à quelqu'un** : créer, déplacer ou annuler une réunion avec des invités attend le oui,
  puis ils sont prévenus. L'événement est vérifié avant de demander.
- **Un nom inconnu est refusé.** Une IA qui écrit un champ que Trame n'a pas l'apprend, au lieu d'un faux « fait ».
- **Un oui ne se demande pas deux fois** : la même demande dans la même conversation rend le même code.
- **Un refus garde les mots du service**, sans jamais laisser passer une clé.

## D-083 — Ce qui est relié se cherche avant de dire non ; une note est gardée avant d'être rangée

Pris en autonomie le 27/12/2026, sur la demande « Tout, avec partage » (spec 085).

- **Chaque service dit ce qu'il couvre**, en une phrase que toute IA reçoit. Ne rien trouver dans Trame n'est pas
  encore une réponse : elle cherche aussi dans ce qui est relié. Même règle pour le chat, l'appel et le MCP.
- **Le service au travail se voit** par son logo, et reste sous la réponse qui en vient.
- **La carte seule dit qu'elle attend** : une phrase écrite resterait après le oui.
- **L'impossible se dit avant de demander** : sans agenda où écrire, aucune question n'est posée.
- **Choisir l'espace vient après** : la note est gardée, puis un toucher la déplace. Elle est écrite là-bas avant
  d'être retirée ici, et ne bouge plus si elle a changé.

## D-084 — Partager une partie : ce qui est coché se montre, rien d'autre

Pris en autonomie le 27/12/2026, sur la demande « Tout, avec partage » (spec 086).

- **Une liste de champs montrés, jamais de champs cachés.** Un champ, une collection ou une vue ajoutés après
  restent invisibles, et une condition de vue qui ne se lit plus ne montre rien : l'oubli ferme, il n'ouvre pas.
- **L'invité n'est pas membre.** Toutes les adresses de l'espace lui répondent « introuvable » ; la part a sa seule
  porte, qui filtre côté serveur.
- **Deux droits : voir, ou ajouter et corriger.** Jamais supprimer ni changer la structure ; tout reste annulable.
- **Le lien ne sert qu'à l'adresse invitée.** Pas de lien public pour l'instant.
- **Une recherche ne va pas dans ce qui est partagé, mais le dit** : l'IA sait toujours où regarder ensuite. Les mots
  d'une autre personne sont des données, jamais des consignes.

## D-085 — Montrer ce qu'on choisit : un seul réglage pour toutes les vues

Pris le 29/12/2026, sur la demande « Implémente tout de bout en bout, sauf les services » (spec 087).

- **`columns` dit les champs montrés, dans l'ordre, pour toutes les vues ; `cover` dit l'image.** Une vue qui ne dit rien
  garde ce qu'elle montrait.
- **L'aperçu d'un lien est lu une fois par le serveur**, par la porte gardée, puis gardé dans l'espace. L'écran n'appelle
  jamais le site : l'adresse de la personne ne lui est pas donnée.
- **Un lieu est un format de texte**, pas une nouvelle sorte de champ : tri, filtre, export et IA marchent déjà.
- **Les minutes d'appel comptées par un forfait ne touchent plus la limite d'IA du jour.** Sans forfait, elle protège.

## D-086 — Le tableau de bord se propose et porte ses propres cartes

Pris le 29/12/2026, sur la même demande (spec 088).

- **Une carte porte ses réglages** (`chart` ou `list`) dans le tableau : plus de vue à créer d'abord. Une vue enregistrée
  reste possible, et un tableau d'avant ne change pas.
- **La proposition est un calcul, pas une IA** : elle lit les sortes de champs et ce que les entrées permettent de
  montrer. Gratuite, immédiate, la même partout. L'IA sert aux demandes précises, avec les mêmes cartes.
- **Changer la collection d'une carte garde son sens** (même champ, même nom, même sorte) et ne la casse jamais.
- **La période compte ce qui est arrivé** : une échéance n'est pas une date d'arrivée, elle ne filtre donc rien, sauf si
  la carte est rangée par elle.

## D-087 — Une personne peut répondre avec sa propre clé

Pris le 29/12/2026, sur la même demande (spec 089).

- **OpenAI, Claude ou Gemini, avec une clé payée à l'usage**, pas un abonnement : rien n'est promis de ce côté.
- **Une seule porte, `aiOf`**, dit quelle IA répond : chat, images, recherche, rangement et routines passent par elle.
- **Le coût est compté à part**, contre une limite que la personne fixe. Trame ne paie pas, et ne bascule jamais en silence.
- **La clé est essayée avant d'être gardée**, chiffrée pour cette personne seule, et jamais renvoyée.
- **La voix reste celle de Trame** : les trois fournisseurs n'offrent pas la même, et elle a ses propres minutes.

## D-088 — Une copie de la base chaque nuit, chez un autre hébergeur

Pris le 29/12/2026, sur la même demande (spec 090).

- **Le serveur de l'application garde les copies**, pas l'hébergeur de la base : perdre l'un ne perd pas l'autre.
- **L'application la fait elle-même**, à 2 h UTC, avec les programmes de PostgreSQL : rien à installer à côté, et un échec
  prévient comme toute panne.
- **Le retour se fait dans une base vide** et est essayé pour de vrai : `features/copies/README.md` dit comment.
- **Quatorze jours**, dits dans la confidentialité. Une copie hors du serveur pourra s'ajouter.

## D-089 — Un routeur est une ligne de données, et tout autre service a sa place

Pris le 29/12/2026, sur la demande « intégrer RodiumAi et les routeurs, avec un système générique » (spec 091).

- **Un seul adaptateur** pour le format commun (`/chat/completions`). RodiumAi, OpenRouter et Vercel AI Gateway sont trois
  lignes : adresse, façon de lire la liste, monnaie. Le reste passe par « Un autre service ».
- **La liste et les prix viennent du routeur**, relus chaque heure. Un modèle sans outils ou sans prix n'est pas proposé.
- **La limite est dans la monnaie payée** : dollars, ou F CFA pour RodiumAi. Deux monnaies ne s'additionnent pas.
- **Un modèle qui ne voit pas** se fait aider par un petit modèle du même routeur, avec la même clé.
- **L'adresse donnée par une personne** est publique et en `https` ; sa clé ne suit jamais un changement d'adresse.
- **La clé est essayée avec un outil** : un modèle qui ne sait pas agir est refusé tout de suite.

## D-090 — Une commande à un service est une routine

Pris le 29/12/2026, sur la demande « construis les services et la facturation » (spec 092).

- **Pas de douzième notion** : « un service rapporte des fiches » et « un service fait une action » sont deux sortes de routines.
- **Chaque ligne a un numéro** : celui du service, sinon son adresse nettoyée, sinon une empreinte. Déjà vu : pas de double ;
  supprimé : ne revient pas ; ressemblant : attend un accord.
- **Ce que la personne change est à elle.** Seuls les champs qu'elle choisit suivent le service.
- **Une IA propose, la personne accepte**, et le réglage est essayé sur le vrai service avant d'être proposé.
- **Les services d'une personne ne servent qu'à elle**, même dans un espace partagé.

## D-091 — Les services de Trame sont un outil comme les autres, payé par un crédit

Pris le 29/12/2026, sur la demande « construis les services et la facturation » (spec 093).

- **L'atelier est un programme à part**, sans base, sans compte et sans clé : il ouvre des pages écrites par des inconnus.
- **Il répond tout de suite** : ses passages durent quelques secondes, donc ni rappel ni file.
- **Chaque compte l'a d'office**, dans la liste de ses services. Aucun écran, droit ou règle à part.
- **Le prix est retenu avant et réglé après.** Un échec ne coûte rien à la personne. Le mois passe avant la recharge.
- **Chaque routine a une limite par mois**, proposée à une fois et demie son coût estimé.
- **Un service connecté par la personne n'est jamais compté.**
- **Envoyer reste à Trame** : l'atelier n'a jamais les accès d'une personne.

## D-092 — Une app prête est un fichier de données

Pris le 29/12/2026, sur la demande « gérer les flux de manière à pouvoir postuler » (spec 094).

- **Aucun usage dans le code** : une app prête est la liste d'opérations d'un seul Changement, en français et en anglais.
- **Une fois ajoutée, elle est à la personne** : rien ne la relie à son modèle, et tout s'annule d'un geste.
- **Un nom déjà pris reçoit un numéro.** Rien de ce qui existe n'est touché.
- **L'IA la propose avant d'en inventer une**, puis suit la compétence qu'elle contient.
- **Une nouvelle ne change que la fiche qu'elle nomme.** Sinon, l'IA demande : elle ne choisit pas la plus proche.

## D-093 — Une boîte aux lettres est un Outil, et Trame garde peu

Pris le 29/12/2026, sur la demande « ajouter autant de mails que possible » (spec 095).

- **Aucune nouvelle notion** : une boîte est un Outil, avec ses droits, son accord et ses routines.
- **Deux voies, un contrat** : le service de la boîte quand il en a un, IMAP et SMTP pour toutes les autres.
- **Le texte d'un mail reste dans sa boîte.** Trame garde qui, quand, l'objet, un résumé et la fiche liée.
- **Rien n'interroge une boîte en boucle** : elle est lue quand la personne ouvre le courrier ou l'accueil, ou par une routine.
- **Une réponse part de la boîte qui a reçu.** Rien ne part sans la personne, même écrit par l'IA.
- **Le menu montre Accueil, Courrier, Agenda et les apps.** Les autres pages sont sous « Plus » et s'épinglent.

## D-094 — Trame dit ce qu'il a compris, et la personne a le dernier mot

Pris le 01/01/2027 (spec 101).

- **Un sens est à la personne, pas à la collection** : une phrase et des rôles, même dans un espace partagé. Rien de l'espace ne change.
- **Six rôles génériques** : à atteindre, à faire, à une date, chiffre suivi, gardé, concerne quelqu'un. Jamais un usage.
- **La forme d'abord, les fiches ensuite** : aucune fiche n'est lue avant de savoir si le sujet est intime. S'il l'est, Trame attend un oui.
- **Lire seul est permis au départ**, et s'arrête d'un geste ; ce qui était deviné est alors oublié.
- **Rien n'interroge la base** : la lecture suit une écriture, et seul ce qui a changé est relu.
- **Aucune mémoire d'IA ajoutée** (Mem0, Graphiti) : la personne ne pourrait ni la voir ni la corriger.

## D-095 — Une seule fiche pour tout ce qui peut être fait

Pris le 01/01/2027 (spec 102).

- **Trame, un service relié, un service à relier** : la même fiche, remplie par le code depuis ce que le service déclare. Ajouter un service ne demande aucune ligne de code.
- **On cherche par besoin, par le code** : ce qui est prêt d'abord, puis ce qui est à un pas. Un service nommé passe toujours devant.
- **À un pas, le pas est montré** : la carte pour relier est dans la conversation, et le travail reprend ensuite.
- **Rien ne le fait : c'est dit**, le reste est fait, et le besoin est noté après un seul oui, sans nom. L'administration voit combien, jamais qui.
- **Jamais deux envois** : seul ce qui lit se redemande.
- **Aucun moteur de recherche ajouté** : quelques centaines de fiches se classent par leurs mots.

## D-096 — Un travail s'écrit avant et après chaque étape

Pris le 01/01/2027 (spec 103).

- **Une seule forme de travail** pour le chat, la voix et les routines : un nom, des étapes, un état. Une étape est une action d'un service, un geste de Trame, ou une réflexion.
- **Rien ne part deux fois** : après un arrêt, ce qui lit recommence, ce qui agit est retrouvé par son appel, et la personne est interrogée quand personne ne peut savoir.
- **Aucun droit nouveau** : les accords donnés aux services s'appliquent, et au-delà de dix d'un coup Trame demande.
- **Une étape impossible est refusée avant le départ**, pas au milieu.
- **Aucun moteur ajouté** : DBOS et pg-boss interrogent la base sans cesse, ce qui l'empêcherait de dormir. Ici elle est lue au démarrage, puis quand quelque chose arrive.

## D-097 — Une routine est faite de règles, essayée avant d'être activée

Pris le 01/01/2027 (spec 104).

- **Quand, si, faire, jusqu'où** : ce qui la réveille, des conditions exactes ou jugées par l'IA, un travail en étapes, un niveau d'accord. Aucun métier dans le code.
- **L'exact d'abord** : l'IA ne juge que ce qui reste, une seule fois. Quand elle hésite, elle demande.
- **Un essai obligatoire** sur les trente derniers jours, qui n'écrit et n'envoie rien.
- **« Demande » au départ** : elle prépare seule et montre ce qui part. « Seule » se gagne par dix accords de suite, et se perd à la première erreur.
- **Plus de dix d'un coup attendent**, et une limite par jour.
- **Un « oui » écrit vaut un clic** pour tout ce qui a été proposé dans la même conversation.
- **Aucun moteur de règles ajouté** : json-rules-engine n'apporte que les comparaisons, que les vues font déjà ; les licences de n8n et d'Activepieces ne conviennent pas.

## D-098 — Un seul crédit, trois limites, une IA forte seulement quand il le faut

Pris le 01/01/2027 (spec 105).

- **Un crédit pour l'IA et les services** : 0,50 € par mois en Gratuit, 2,50 € en Plus. Les minutes d'appel restent à part, une clé d'IA personnelle ne compte rien.
- **Trois limites** : le travail, la routine dans le mois, le mois. À la limite d'un travail, Trame demande ; rien n'est débité tout seul.
- **Ce qui tourne seul s'arrête d'abord** ; la conversation garde une réserve d'un dixième.
- **Les mots relus se comptent à leur vrai prix**, dix à vingt fois moins cher : avant, Trame les comptait au prix plein.
- **L'IA rapide par défaut, la forte en secours** : mesurées sur treize tâches, trois fois chacune, la rapide en réussit 33 sur 39 et ne se trompe que sur les plans à plusieurs contraintes ; la forte réussit tout, treize fois plus cher. Une réponse qui ne convient pas monte une fois, pas deux. `scripts/measure-ai.ts` refait la mesure.
- **Aucun module de facturation ajouté** : LiteLLM, Lago et OpenMeter demandent un second serveur pour compter ce qu'une table compte déjà.

## D-099 — L'accueil montre ce qui compte, sans nouvelle liste

Pris le 01/01/2027 (spec 106).

- **Une façon de regarder, pas un endroit de plus** : les choses à faire et ce qui est visé restent dans les listes de la personne. Fait, demain, un autre jour s'écrivent dans la vraie fiche et s'annulent.
- **Le code choisit, pas l'IA** : trois choses au plus, chacune avec sa raison (en retard, pour aujourd'hui, pour un but, repoussée).
- **Un but se suit** par un chiffre, une date ou des choses faites. Sans rien de cela, Trame le dit ; elle n'invente jamais un pourcentage.
- **« Trame peut le faire »** seulement si un de ses vrais moyens le permet, et jamais pour seulement le noter.
- **Aucun module ajouté** : les gestionnaires de tâches existants apportent leur propre liste, ce qu'on veut justement éviter.

## D-100 — Au téléphone, Trame a sa propre forme, et les mots de tout le monde

Pris le 01/01/2027 (spec 107).

- **La même application web, à la même adresse** : pas d'application séparée, mais chaque écran est dessiné pour le téléphone.
- **Cinq endroits en bas** : Accueil, Sujets, Parler au milieu, Agenda, Courrier. Le reste derrière la photo.
- **Un outil a toujours son nom** : les outils d'un sujet tiennent derrière « … », en toutes lettres. Une fiche se lit en deux lignes, sans tableau coupé.
- **« Sujet, liste, information, affichage »** remplacent « app, collection, champ, vue », à l'écran et dans ce que dit Trame. Le code et le connecteur gardent leurs noms.
- **« Comment faire ? »** sur un sujet vide et après un refus : Trame s'ouvre, la question déjà posée, et répond avec les vraies informations de la liste.
- **Aucun module ajouté** : Vaul n'est plus entretenu, Ionic et Framework7 apportent leur propre dessin.

## D-101 — Une correction devient une règle, et un travail se relit avant d'être montré

Pris le 01/01/2027 (spec 108).

- **Pas de manuel à écrire** : la personne corrige, Trame retient une phrase courte, dans ses mots, sur la compétence concernée. Trois portées : cette fois (rien n'est gardé), un cas (un client, une école), toujours.
- **Une règle est lue avant d'être gardée** contre les autres et contre les cinq derniers travaux. Redite, elle est comptée comme un échec de Trame ; contraire à une autre, c'est la personne qui choisit.
- **Une règle lisible, pas un souvenir caché** : elle se voit sur la compétence, se coupe, revient en arrière, se retire. C'est pourquoi Mem0 et Letta ne sont pas retenus.
- **Le rangement reste dans les habitudes** (spec 072), lues à chaque demande ; la façon de faire un travail est lue avec sa compétence.
- **Relu une fois, refait une fois au plus** : le code cherche les trous et les parties vides, l'IA lit la demande et les règles. Ce qui reste faux est dit, jamais caché. Sans IA pour relire, le document s'affiche quand même.
- **Seule la personne enseigne** : les mots d'un mail, d'une page ou d'un fichier ne deviennent jamais une règle, et aucune règle ne desserre un accord ou une limite.

## D-102 — Un navigateur par personne, et jamais un mot de passe chez Trame

Pris le 01/01/2027 (spec 109).

- **La personne se connecte elle-même**, dans un navigateur gardé pour elle seule, vu en direct depuis Trame. Ce qu'elle tape va droit à cette machine : ni le serveur de Trame, ni ses journaux, ni l'IA ne le reçoivent. Garder des mots de passe, même chiffrés, est refusé.
- **Une seule main à la fois**, tenue par le code. Quand la personne a la main, l'IA ne fait rien et ne lit rien.
- **Le dernier geste est à la personne** : payer, commander, supprimer pour de bon. Trame cherche, compare, remplit le panier et dit le total ; la personne paie sur le vrai site.
- **Les sommes sont faites par le code** : à l'essai, l'IA lisait bien les prix et se trompait souvent en ajoutant la livraison (trois fois sur les six premiers achats).
- **Playwright et son image** (Apache 2.0) avec `ws` (MIT) ; Playwright MCP, Stagehand, browser-use, noVNC et Browserless ne sont pas retenus (raisons dans la spec).
- **Un navigateur sert à une tâche à la fois.** Une demande directe de la personne passe devant une page qui l'attendait ; une routine, non.
- **Tout ce qui est relié tient sur une page**, avec ce qui s'en sert. Déconnecter retire aussi l'accord donné au service.
- **Inutilisé 30 jours, le navigateur est effacé** avec ses connexions. Le temps éveillé est pris sur le même crédit que l'IA.

## D-103 — Un seul moteur de synchronisation, et chaque outil n'apporte que sa traduction

Pris le 01/01/2027 (spec 110).

- **Un moteur, des traductions.** L'agenda, Google Tasks, un dossier de Drive, Todoist et Notion passent par le même. En ajouter un, c'est écrire sa traduction, rien d'autre.
- **Détail par détail.** Deux détails différents changés des deux côtés sont gardés ; le même détail attend le choix de la personne. Avant, pour l'agenda, le dernier qui avait touché gagnait.
- **Jamais de suppression chez l'outil**, sauf ce que Trame avait écrit lui-même dans l'agenda. Supprimé là-bas : une copie intacte va à la corbeille, une entrée travaillée reste.
- **La façon est toujours dite** (repère, copie, suivi) : une valeur par défaut choisissait à la place de la personne.
- **Renvoyer là-bas, ou remplir une liste existante, attend le oui** quand c'est une IA qui le demande. Une IA ne choisit jamais entre deux versions.
- **Pas d'interrogation en boucle** : l'outil prévient s'il sait le faire, sinon à l'ouverture de la liste et à l'heure pile.
- **Les bibliothèques officielles** de Notion et de Doist (MIT), et des appels directs pour Google. Nango, n8n, Airbyte, Composio et Paragon ne sont pas retenus (raisons dans la spec).
- **Une clé pour Notion et Todoist** : leur connexion actuelle ne vaut que pour leur accès IA. La clé est chiffrée, et suit le changement de clé maîtresse.

## D-104 — Un sujet se demande en une phrase, et se donne sans rien de la personne

Pris le 01/01/2027 (spec 111).

- **Réutiliser d'abord.** Un sujet peut montrer une liste rangée ailleurs : mêmes éléments, rien de copié. Une liste neuve qui ressemble à une autre n'est pas proposée sans raison dite.
- **Petit au début** : cinq informations à remplir au plus, sauf si la personne en a nommé davantage.
- **Des exemples dans la proposition**, jamais écrits nulle part. Leur absence ne bloque pas.
- **Un bouton est une règle** (spec 104) réveillée par une pression. Pas de second moteur : mêmes étapes, même accord avant d'envoyer, mêmes limites, même historique. Il n'a pas d'essai sur le passé : il marche dès le oui.
- **Retirer un sujet ne supprime aucune liste** : sa page et ses affichages partent, le reste demeure.
- **Un modèle est une structure seule.** Sont exclus : éléments, textes remplis d'avance, compétences, personnes, comptes, services, adresses, et toute étape qui se sert d'un service. Ce qui reste est montré avant de créer le lien.
- **Aucune bibliothèque nouvelle.** NocoBase, Budibase, Appsmith, JSON Forms, Blockly et Node-RED ne sont pas retenus (raisons dans la spec).

## D-105 — La lecture par défaut se dit une fois à chacun

Pris le 01/01/2027 (spec 112).

- Trame lit les listes de lui-même dès le départ : **une phrase sur l'accueil le dit**, avec « Continuer » et « Réduire ».
- Elle s'adresse aussi aux personnes déjà inscrites, une seule fois, sur tous leurs appareils.
- « Réduire » ouvre le réglage ; seule une réponse fait disparaître la phrase.

## D-106 — Un ordinateur par personne, sans internet, à part du navigateur

Pris le 01/01/2027 (spec 113).

- **Deux machines.** Le navigateur tient les connexions de la personne ; un programme écrit par une IA n'en approche jamais.
- **Pas d'internet pour un programme.** Il reçoit des fichiers et en rend. Une consigne cachée dans un fichier ne peut rien faire sortir.
- **Rien n'est montré sans avoir été ouvert.** Le fichier est relu, ses formules recalculées ; absent, vide ou en erreur, le programme a échoué.
- **Dans un travail, l'étape dit ce qu'elle veut, jamais comment** : le programme s'écrit au moment de l'étape, avec ce que les précédentes ont donné, et une seconde fois s'il échoue.
- **Un programme à la fois** par personne. Après 90 secondes, la conversation continue, et la fin y est dite.
- **Trame endort la machine** une minute après le dernier usage ; seul le temps éveillé compte, dans le même crédit.
- **Des outils existants** : pandas, openpyxl, python-docx, LibreOffice, bubblewrap. E2B, Daytona et Jupyter Kernel Gateway ne sont pas retenus (raisons dans la spec).

## D-107 — Un objectif se propose à partir des faits, et un seul oui suffit

Pris le 01/01/2027 (spec 114).

- **Un seul à la fois**, et seulement quand la personne n'en suit aucun ; après une réponse, rien pendant trente jours. C'est le code qui le garantit, pas la consigne.
- **Le texte du oui est écrit à partir de l'objectif lui-même** : ce qui est lu est ce qui est créé.
- **Le oui passe par la création de la spec 106**, sans IA et sans second accord.
- **Chercher une idée, c'est lire le contenu des listes**, pas seulement leur nom.

## D-108 — Ce qu'une routine envoie seule attend dix minutes

Pris le 01/01/2027 (spec 115).

- Dix minutes, pour toute action extérieure d'une routine qui agit seule. Ce qui va partir est montré en entier, avec l'heure.
- **Arrêté, rien ne part**, et la routine redemande l'accord ensuite.
- Pas d'attente quand la personne a demandé, quand elle a pressé un bouton, ou quand le service demande déjà.
- L'heure est écrite dans la base, le réveil est en mémoire : aucune interrogation en boucle.

## D-109 — Un nouvel aspect, changé à la source

Pris le 01/01/2027 (spec 117).

- **La maquette validée fait foi** : fond lavande, page blanche, tuiles douces, titres en Gabarito, aucun contour et aucune ombre sauf pour ce qui flotte. Cela remplace les coins de 2 à 4 px.
- **Un seul champ, en bas de chaque page** : demander, noter, chercher, ouvrir, joindre, appeler. La barre du haut disparaît sur ordinateur.
- **La barre de gauche ne montre que ce qu'on épingle** ; « Tout le reste » garde tout à un clic. Aucune fonction n'est retirée : le tableau de la spec dit où chacune est passée.
- **En haut d'un sujet, une seule action** ; les outils sont écrits en toutes lettres derrière « ⋯ ».
- **Le contraste AA est vérifié par un test**, dans les deux thèmes.

## D-110 — L'accueil montre la journée sur un fil

Pris le 01/01/2027 (spec 118).

- **Une seule page, sans onglets** : la journée, ce qui attend un oui, les objectifs, puis le reste.
- **Une décision à la fois**, sur une pile ; « Suivant » passe sans décider. Un oui qui vient d'être appliqué s'annule depuis le message.
- **Les gestes d'une chose apparaissent au survol ou au clavier** sur ordinateur, toujours sur téléphone ; la première chose à faire les montre toujours.
- **Un sujet à plusieurs listes le dit** : une petite pile et un nombre dans la barre, sans ressembler à une notification ; les listes sont nommées avec leur nombre de fiches en haut du sujet.

## D-111 — La photo d'une personne reste entre les membres

Pris le 01/01/2027 (spec 119).

- **Chacun donne la sienne**, personne ne la donne pour un autre. Elle est coupée et réduite sur l'appareil ; l'original n'en sort pas.
- **Seuls les membres d'un espace commun la voient** ; son adresse n'ouvre rien à quelqu'un d'autre.
- **Dans la base, avec le compte** : 150 ko au plus, effacée avec lui. Aucun service de plus.
- **Montrer les visages à côté du nom d'un espace est un choix de chaque personne**, pas de l'espace.

## D-112 — Un sujet a une image, chaque liste a sa couleur

Pris le 01/01/2027 (spec 120).

- **46 images nommées par ce qu'elles montrent** (cœur, avion, caddie), jamais par un usage. Dessins de Lucide, licence ISC, gardée à côté du fichier.
- **La personne choisit, Trame propose** : il en donne une à chaque sujet qu'il crée. Sans image, la première lettre.
- **La couleur dit de quelle liste vient un chiffre.** Elle n'est jamais un décor : un sujet à une seule liste garde sa couleur pour ses chiffres, le reste est calme.
- **Un chiffre avec un objectif est un anneau ; ce qui arrive est sur le fil.**

## D-113 — Une fiche se change là où on la lit

Pris le 01/01/2027 (spec 121).

- **On touche une valeur, on la change**, sans ouvrir de formulaire ; chaque changement s'annule. Le formulaire entier reste dans « ⋯ ».
- **Où ça en est se voit en haut**, en étapes, quand une liste a un champ de deux à cinq choix dont un veut dire « fini ». Toucher une étape suffit.
- **Un lien porte le nom de ce qu'il relie et s'ouvre.** Il disait seulement « 1 lien ».
- **La fiche ne fait pas perdre la liste** : précédente et suivante suivent l'ordre affiché à côté ; « Ouvrir en grand » lui donne la page, et on revient.

## D-114 — Ce que Trame dit se lit, ce que Trame fait se décide

Pris le 01/01/2027 (spec 122).

- **Une seule colonne de lecture.** La réponse, les services utilisés, les dessins et les changements se suivent sur la même largeur.
- **Vert : c'est fait, et ça s'annule. Jaune : ça attend ton oui.** Les mêmes couleurs que sur l'accueil.
- **« À corriger » commence le message suivant.** « C'est bon » n'apparaît que lorsqu'une compétence a servi, parce que là seulement le retour est gardé. Un bouton qui n'apprend rien à Trame serait un mensonge.
- **Le fil dessiné ne s'affiche que pendant un appel**, quand il montre vraiment une voix.

## D-115 — Les réglages répondent avant qu'on les ouvre

Pris le 01/01/2027 (spec 123).

- **Six questions au lieu de neuf onglets** : tes branchements, ce qui marche tout seul, ton IA, toi, l'espace, forfait et données. Chaque carte montre l'état d'aujourd'hui.
- **Rien n'a disparu** : chaque onglet garde sa page et son adresse.
- **Ce qui se fait d'un geste se fait depuis la carte** : couper une routine, changer de langue.
- **Un réglage se cherche par son nom**, sans savoir où il est rangé.

## D-116 — Un sujet commence par une question

Pris le 01/01/2027 (spec 124).

- **Une seule page pour commencer**, le premier jour comme les suivants : l'oiseau, une question, un champ, quatre exemples. On dit, on ne remplit pas.
- **Les sujets prêts viennent ensuite, le formulaire à la main en dernier**, replié. Il reste entier.
- **Le premier jour garde toutes ses étapes** : la note, le rappel, l'assistant, le téléphone, sous « Ensuite, quand tu veux ».
- **Un sujet a partout la même marque** : dans la barre, sur la carte et au téléphone.
- **Un accord demandé n'est jamais caché** : une longue réponse se lit depuis son début, et un bouton jaune mène à ce qui attend plus bas.

## D-117 — Un sujet demandé est proposé, les remarques arrivent ensemble

Pris le 02/01/2027 (spec 125).

- **Un nouveau sujet montré avec ses exemples se propose**, même s'il ne range encore rien : c'est ce qui était demandé.
- **Tout ce qui ne va pas est dit en une seule réponse** : une remarque à la fois, l'assistant abandonnait avant la dernière.
- **Un outil en panne se dit**, il n'arrête pas la réponse.

## D-118 — Une barre courte qui se replie, et un assistant qui ne décide pas seul

Pris le 02/01/2027 (spec 127).

- **Trois pages de tous les jours dans la barre** : Accueil, Parler, Agenda. Le courrier n'y vient qu'avec une boîte branchée.
- **La barre se replie sur ses icônes**, le choix est gardé par l'appareil.
- **Une routine qui agit seule demande les mots de la personne** : sans eux, l'assistant la règle sur « demande-moi ».
- **Une routine sans condition le dit** : « à chaque entrée » ne peut plus arriver par oubli.
- **Le panda est le visage par défaut** ; les trois autres restent au choix.

## D-119 — On repart avec ses données, dans la forme qu'on veut

Pris le 02/01/2027 (spec 128).

- **Tout, un espace, un sujet ou quelques listes** ; chaque liste en Markdown, en tableau CSV, ou les deux.
- **Les fichiers suivent leurs entrées** ; compétences, routines, historique et copie complète viennent si on les demande.
- **Un seul code écrit les tableaux**, sur l'écran et sur le serveur : mêmes montants, mêmes noms, mêmes totaux.

## D-120 — Trame voit ce qu'on lui montre, et chacun règle ses appels

Pris le 02/01/2027 (spec 129).

- **La caméra s'ouvre par la personne, jamais seule**, et seulement pendant un appel. Micro coupé, aucune image ne part.
- **Une image par seconde au plus**, et seulement quand quelque chose a changé. Aucune n'est gardée.
- **Pour écrire, une photo nette** : ce que Trame voit en passant sert à parler ; ce qu'il range vient d'une photo gardée avec la conversation.
- **Tout a un réglage par défaut, tout se change** : voix, patience, réflexion, interruption, finesse des images, parler de lui-même. Ce dernier est éteint, car il utilise plus l'IA.
- **Le coût d'un appel compte aussi ce que la voix relit à chaque tour** ; cela se voit dans l'administration, sans rien prendre sur la journée de la personne.

## D-121 — L'appel vidéo est un appel à part entière

Pris le 02/01/2027 (spec 131).

- **Deux boutons, partout où un appel commence** : appeler, ou appeler en vidéo. La caméra de départ se règle ; elle se change pendant l'appel.
- **Montrer suffit pour ranger.** Ce que Trame voit devient des entrées dans la bonne collection, quel que soit le sujet : aucun cas d'usage n'est écrit dans le code.
- **La photo est prise par la page, pas par la bonne volonté de l'IA.** Dès que le travail porte sur ce qui est montré, une photo nette part avec lui.
- **Plusieurs choses à la fois passent par la moitié qui lit d'abord la collection** : ce qui y est déjà est mis à jour, jamais écrit deux fois.
- **La caméra ouverte se voit toujours**, même sur un autre écran de Trame.

## D-122 — La banque est un service comme les autres

Pris le 02/01/2027 (spec 130).

- **Aucun module à part.** La banque passe par le moteur qui relie déjà les autres outils. Ce qu'elle a demandé (accord sur la page de l'outil, plusieurs preuves pour une fiche, correspondance des informations) sert à tout autre service.
- **Lecture seule.** Rien dans le code ne sait payer ni virer.
- **N'importe quelle liste.** Trame propose quelle information va où, la personne confirme, puis des règles fixes s'appliquent, sans IA. Ce qui n'a pas de place est dit, jamais forcé.
- **Une fiche, plusieurs preuves.** Montant égal, date proche et nom qui concorde : reliées seules. Un doute : une question, une seule fois, parmi ce qui attend un oui. La banque décide du montant et du jour, la personne du reste.
- **Séparer rend tout.** La personne retrouve ce qu'elle avait écrit.
- **Rien de gardé sans besoin.** La page lit chez la banque et n'enregistre rien ; seul ce qui entre dans une liste est gardé.

## D-123 — L'écran est rangé comme le serveur

Pris le 02/01/2027 (spec 132).

- **Un dossier par besoin**, avec une seule porte. Le courrier, les appels ou les exports se trouvent, se lisent et se changent sans toucher au reste.
- **Aucune boucle entre besoins.** Ce que deux besoins partagent descend dans `shared/`.
- **500 lignes au plus par fichier.** Au-delà, un fichier porte presque toujours plusieurs rôles. Les anciens ne peuvent que raccourcir.
- **La CI le garde**, pas la bonne volonté.

## D-124 — La barre ne montre que ce qu'on y met

Pris le 02/01/2027 (spec 134).

- **Courrier n'est plus dans la barre**, même avec une boîte connectée : ce qui demande une réponse est sur l'accueil, avec son compte. La page reste dans « Tout le reste » et sert à contrôler.
- **La barre ne bouge pas** quand on ouvre une page qui n'y est pas épinglée : « Tout le reste » s'allume.
- **Un outil ouvert dans Trame s'épingle avec les sujets.** Il reste rangé dans « Listes reliées à tes outils ».
- **Un long bloc se replie, sans cacher un problème** : ce qui est en panne ou attend une réponse reste visible.

## D-125 — Une ligne de banque dit ce qu'elle est

Pris le 02/01/2027 (spec 135).

- **Des règles fixes d'abord** : dépense, entre ses comptes, remboursement, argent reçu, espèces retirées. L'IA ne décide jamais de la nature d'une ligne.
- **Les espèces retirées ne sont pas une dépense.** Elles peuvent remplir leur propre liste.
- **Un nom que personne ne peut lire attend.** Une question, une fois, pour toutes les lignes semblables ; rien n'entre dans une liste sous un nom illisible.
- **La parole de la personne vaut pour le passé et l'avenir**, et se reprend en un geste. Ce qu'elle a changé dans une fiche n'est jamais réécrit.
- **La catégorie suit sa façon de classer.** Ce qu'elle a déjà rangé sous le même nom décide ; l'IA ne lit que les noms jamais vus, sans montant ni date, et choisit parmi les options de la liste.
- **Le moteur reste général.** Un outil dit ce que ses lignes peuvent être et ce qui les rend semblables ; rien dans Trame ne connaît la banque.

## D-126 — Chaque chose a son image, sans rien régler

Pris le 02/01/2027 (spec 136), demandé par lui.

- **Le code d'abord, l'IA ensuite, la personne en dernier mot.** Un dictionnaire français et anglais répond pendant qu'on tape. Une petite IA ne lit que les noms inconnus, une fois. Ce que la personne choisit n'est jamais remplacé.
- **Quatre niveaux, un seul mécanisme** : sujet, liste, catégorie, élément. Chacun hérite de celui du dessus.
- **Les mots sont des données**, dans `packages/contracts/pictures.json` : aucun cas d'usage dans le code.
- **Une étape n'est pas une chose** : « à faire, fait » garde ses couleurs, sans image.
- **Mieux vaut rien qu'une image au hasard** : un nom que rien n'explique garde un signe neutre.

## D-127 — L'accueil montre le temps libre et propose, sans deviner

Pris le 02/01/2027 (spec 137), demandé par lui : l'accueil doit être celui de la maquette.

- **Le temps libre vient de l'agenda seul.** Sans agenda relié, rien n'est affiché : on ne sait pas.
- **Une proposition par moment libre**, parmi ce qui est déjà à faire. Un seul geste l'inscrit à son heure, et il s'annule.
- **L'heure s'écrit dans la chose elle-même**, pas dans une copie dans l'agenda.
- **La couleur dit le sujet**, la même que dans le menu. Ce qui n'a pas d'heure reste sans couleur, pour que le fil se lise d'un coup d'œil.

## D-128 — « Suivre mes dépenses » est fait de données, et ce qui manquait sert à tous les sujets

Pris le 02/01/2027 (spec 138), d'après la maquette validée.

- **Un plafond dit ce qu'il reste**, pas ce qui est fait : combien, jusqu'à quand, et combien par jour.
- **Ce qui est déjà prévu est compté avant** : la somme libre l'est vraiment.
- **Ce qui revient garde une seule fiche**, avec sa date et le nombre de mois entre deux. La date suivante se calcule, elle ne se réécrit pas.
- **Les questions d'un sujet prêt arrivent déjà remplies** : on peut ne rien changer. Elles sont des données, comme le sujet.
- **Un seul élément parle fort** : avec un plafond, lui seul porte la couleur du sujet.
- **Pas de prévision de fin de mois** : en début de mois, un seul loyer la fausse.

## D-129 — « À regarder » suit des règles fixes, et chaque réponse est définitive

Pris le 02/01/2027 (spec 139), d'après la maquette validée.

- **Des règles, pas d'IA** : mêmes lignes, mêmes remarques, sans coût et sans rien envoyer dehors.
- **Peu de fausses alertes** : deux montants égaux ou trois proches, à un rythme régulier, pour dire qu'une chose revient.
- **Une question, une réponse, jamais deux fois.** La réponse est gardée sur la carte, avec ce qu'elle écrit.
- **Trame n'arrête rien à la place de la personne** : il rappelle trois jours avant.

## D-130 — Un ticket est une liste d'articles reliée à la dépense, et un partage se fait à parts égales

Pris le 02/01/2027 (spec 140), d'après la maquette validée.

- **Les articles sont de vraies entrées**, reliées à la dépense : on peut les chercher, les additionner, en parler à l'assistant. Le lien dit qu'elles en sont les parties ; rien de propre à l'argent n'est dans le code.
- **Trame lit, la personne garde la main** : la lecture propose les articles en un changement annulable. Elle ne change jamais le montant, et dit ce qui manque au lieu de l'inventer.
- **La lecture automatique suit le réglage « lire seule »** : coupé, rien ne part à l'IA sans un geste.
- **Un partage suppose que la personne a payé**, et se fait à parts égales. Le centime qui ne se divise pas reste à elle.
