# Trame : test d'usage de la maquette (20/12/2026)

Écrit avant de lancer le test. Chaque critère est jugé **réussi** ou **échoué** en utilisant la maquette
(`maquette/index.html`) dans le navigateur, en me mettant à la place de la personne.
Deux sortes d'échec sont distinguées dans le rapport : **maquette** (le bouton est là mais ne fait rien, normal
pour une maquette) et **conception** (une information, un écran ou une réflexion manque : à corriger avant le code).

## Personas
P1 l'auteur au quotidien · P2 première fois, non technique · P3 au téléphone · P4 en recherche d'emploi · P5 papiers du foyer.

## Scénarios et critères

| # | Persona | Scénario | Critères (réussi / échoué) |
|---|---|---|---|
| S1 | P2 | Je viens de créer mon compte. Que dois-je faire ? | C1 après l'inscription, un écran me dit en clair la première chose à faire · C2 je comprends comment brancher mon IA sans connaître « MCP » · C3 l'accueil vide ne me laisse pas devant une page blanche |
| S2 | P1 | Le matin, j'ouvre Trame et je traite ce qui m'attend. | C4 je vois en premier ce que je dois décider · C5 accepter la proposition de Claude fait baisser le compteur partout · C6 je peux annuler et l'état revient vraiment · C7 je sais où sont allées les 3 dépenses |
| S3 | P5 | Je cherche mon passeport et je vérifie qu'il est juste. | C8 la recherche « passeport » le trouve · C9 la fiche montre la date, le fichier, les rappels · C10 « C'est juste » enlève la vérification partout (fiche, accueil, tableau) |
| S4 | P3 | Dans le métro, je note « acheter du lait ». | C11 noter se fait en 2 gestes · C12 je vois où est allée ma note |
| S5 | P1 | Je dépose la photo d'une ordonnance. | C13 je peux choisir le fichier · C14 je vois ce qu'il devient (gardé, en attente de mon IA) |
| S6 | P4 | J'ai une relance en retard ; je la fais et j'ajoute une candidature. | C15 la relance en retard se voit sur l'accueil · C16 la cocher la fait sortir du retard, dans l'app aussi · C17 ajouter une candidature est possible |
| S7 | P5 | L'assurance arrive à échéance : que dois-je faire ? | C18 l'accueil me prévient · C19 la fiche me dit quoi faire ensuite (renouveler, nouvelle date) |
| S8 | P1 | Je crée une app « Plantes ». | C20 je sais comment faire · C21 l'app apparaît après création |
| S9 | P1 | J'ajoute un champ « Lieu de délivrance » au passeport. | C22 je trouve où changer la structure · C23 je vois l'effet avant d'appliquer |
| S10 | P1 | Une IA a fait une erreur ; je l'annule depuis l'historique. | C24 je retrouve l'erreur (qui, quoi, quand) · C25 l'annulation se voit dans la ligne |
| S11 | P1 | Je veux que mon IA vide l'inbox. | C26 l'écran me dit la phrase à dire · C27 je vois les notes en attente |
| S12 | P1 | Je mets en pause l'agent Service Atelier. | C28 la pause est en un geste · C29 je vois l'effet (plus d'offres le matin) |
| S13 | P2 | Je passe l'application en anglais. | C30 toute l'interface passe en anglais |
| S14 | P1 | Je récupère toutes mes données. | C31 je trouve l'export en 2 clics |
| S15 | P3 | Sur téléphone, je traite l'accueil d'une main. | C32 les boutons sont assez grands · C33 la fiche s'ouvre et se ferme facilement |

## Résultats (joués dans la maquette le 20/12/2026)

Légende : ✅ réussi · ❌M échec maquette (bouton inerte, attendu) · ❌C échec de conception (à corriger avant le code).

| Critère | Résultat | Ce que j'ai vu |
|---|---|---|
| C1 | ❌C | après l'inscription : Réglages, avec Claude et ChatGPT déjà « connectés » ; aucun accueil |
| C2 | ❌C | seule l'adresse MCP ; les 3 étapes de v1 ont disparu à l'élagage |
| C3 | ❌C | aucun accueil vide (premier jour) |
| C4 | ✅ | « À toi de décider » en premier |
| C5 | ✅ | 5 → 4 dans la barre, l'accueil et la phrase |
| C6 | ❌C | « Annulé : l'état d'avant est revenu » mais le compteur reste à 4 : le message ment |
| C7 | ❌C | aucun lien vers Finances ; l'historique dit encore « À décider » après acceptation |
| C8 | ✅ | « passeport » trouve la fiche et le fichier |
| C9 | ✅ | date, fichier, copie Drive, rappels |
| C10 | ❌C | compteur baisse, mais la fiche et le tableau disent toujours « à vérifier » |
| C11 | ✅ | Ctrl K, écrire, Noter |
| C12 | ❌C | la note n'apparaît nulle part (l'accueil dit toujours « 2 notes envoyées sur Telegram ») |
| C13 | ❌M | pas de choix de fichier |
| C14 | ❌C | même manque que C12 |
| C15 | ✅ | « Relancer Sorel » en rouge sur l'accueil |
| C16 | ❌C | cochée sur l'accueil, toujours « relance en retard » dans Candidatures ; la coche se perd en changeant de page |
| C17 | ❌M | « Ajouter » ne fait rien ; aucun formulaire d'entrée dessiné |
| C18 | ✅ | « échéance dans 13 jours » |
| C19 | ❌C | aucune suite proposée (renouvelé, nouvelle date) ; la fiche montre l'historique du passeport ; pas d'assureur ni de numéro de contrat |
| C20 | ✅ | phrase à dire à l'IA ou modèle |
| C21 | ❌M | choisir « Plantes » ne crée rien |
| C22 | ✅ | bouton Structure dans l'app |
| C23 | ❌M | « + Champ » ne fait rien ; l'aperçu d'effet n'est pas dessiné |
| C24 | ✅ | qui, quoi, quand, par où |
| C25 | ❌C | « Annuler » une création ne prévient pas de ce qui disparaît ; la ligne ne change pas |
| C26 | ✅ | « dis « vide mon inbox » à ton IA » |
| C27 | ✅ | les 2 notes avec leur texte |
| C28 | ✅ | un geste, « en pause » |
| C29 | ❌C | la routine « Offres du matin » reste « actif » |
| C30 | ❌C | seule la navigation passe en anglais |
| C31 | ✅ | Réglages › Compte et données › Exporter |
| C32 | ❌C | boutons 38 px et fermeture 30 px : sous les 44 px d'un pouce |
| C33 | ✅ | fiche plein écran, fermeture en haut |

Total : 15 réussis, 4 échecs maquette, 14 échecs de conception.

## Boucle de correction (20/12/2026) : seconde passe

Mêmes 15 scénarios, mêmes 33 critères, rejoués dans la maquette corrigée (bureau 1263 px et téléphone 390 px).

| Critère | Résultat | Ce qui a changé |
|---|---|---|
| C1 | ✅ | après l'inscription : « Bienvenue », trois étapes (brancher ton IA, relier Telegram, première note) |
| C2 | ✅ | « Brancher » ouvre Connexions : 3 étapes en clair, sans le mot MCP ; tout part de « non connecté » |
| C3 | ✅ | accueil du premier jour ; la note écrite y apparaît « en attente de rangement » ; aucune donnée d'exemple dans la recherche |
| C4 | ✅ | inchangé |
| C5 | ✅ | inchangé |
| C6 | ✅ | Annuler remet le compteur, retire les 3 lignes de Finances, l'historique redit « À décider » |
| C7 | ✅ | message « 3 dépenses rangées dans Finances · Voir » ; historique « accepté par toi » |
| C8 | ✅ | vraie recherche (« plombier » trouve la note, pas le passeport) ; les notes en attente sont cherchables |
| C9 | ✅ | inchangé ; provenance en une ligne (« Lu dans … : champs ») au lieu d'une étiquette par valeur |
| C10 | ✅ | « C'est juste » enlève la vérification sur l'accueil, la fiche et le tableau |
| C11 | ✅ | une phrase tapée met « Noter » en premier ; Entrée note |
| C12 | ✅ | « Note gardée · en attente de rangement · Voir » ; la ligne « N notes en attente » la montre, toutes sources confondues |
| C13 | ✅ | vrai choix de fichier |
| C14 | ✅ | le fichier rejoint les notes en attente |
| C15 | ✅ | inchangé |
| C16 | ✅ | cochée : Candidatures dit « relancée aujourd'hui », la coche reste, la phrase d'accueil ne parle plus de retard |
| C17 | ✅ | « Ajouter » ouvre un formulaire construit à partir du type ; l'entrée apparaît |
| C18 | ✅ | section « Bientôt » (14 jours) : entretien mardi, dossier Nexa, échéance assurance |
| C19 | ✅ | fiche assurance avec assureur, n° de contrat, montant, son propre historique ; « C'est renouvelé » (nouvelle date, nouveaux rappels) ou « Ne plus me prévenir » |
| C20 | ✅ | inchangé |
| C21 | ✅ | le modèle montre l'app avant création ; « Créer l'app » mène à l'app vide qui guide ; ajout possible |
| C22 | ✅ | inchangé |
| C23 | ✅ | « + Champ » ajoute une ligne ; l'encart dit « ajoute … à 1 passeport » ; Appliquer devient actif ; le champ apparaît sur la fiche |
| C24 | ✅ | inchangé |
| C25 | ✅ | annuler une création demande confirmation et dit ce qui disparaît ; la ligne passe « annulé » avec « Rétablir » |
| C26 | ✅ | inchangé |
| C27 | ✅ | « Ranger moi-même » ouvre un petit formulaire déjà rempli (app, titre, montant) ; « Jeter » |
| C28 | ✅ | inchangé |
| C29 | ✅ | la routine « Offres du matin » passe « en pause » et dit pourquoi |
| C30 | ✅ | tous les écrans, fiches, formulaires, menus et la connexion passent en anglais ; seules restent les données écrites par la personne (« tes données restent dans tes mots ») |
| C31 | ✅ | inchangé |
| C32 | ✅ | aucun élément touchable sous 44 px sur téléphone, aucun débordement horizontal |
| C33 | ✅ | fiche plein écran, fermeture 44 px |

Total : **33 réussis sur 33**.

Ajouts sans nouvelle page : accueil du premier jour, alerte Google Agenda déconnecté (accueil et agenda), sections
« Bientôt » et « Plus tard » (tâches sans date, repliées), formulaires « Ajouter » et « Ranger moi-même ».

Défauts trouvés pendant la boucle et corrigés : identifiants de notes en double, lignes de décision écrasées quand une
fiche est ouverte, onglets de vue sur deux lignes, « Brancher » ouvrant le mauvais onglet, la recherche d'un compte neuf
trouvant les données d'exemple, des textes restés en français.

## Troisième passe : toutes les fonctions du système (critères écrits avant de coder, 20/12/2026)

But : vérifier que les 8 notions (Espace, App, Type, Entrée, Vue, Routine, Agent, Changement) et les 8 gestes
(garder, déposer, chercher, compter, montrer, structurer, programmer, décider) sont tous utilisables, et qu'aucun
bouton visible ne reste inerte. Les critères C1 à C33 sont rejoués aussi.

| # | Persona | Scénario | Critères (réussi / échoué) |
|---|---|---|---|
| S16 | P1 | Je change la structure de n'importe quelle app. | C34 un bouton Structure dans chaque app · C35 chaque app montre ses propres types, champs et règles · C36 ajouter un champ à Candidature dit combien d'entrées sont touchées, puis le champ apparaît dans les fiches · C37 renommer ou retirer un champ, ou changer une règle, montre l'effet avant d'appliquer ; tout s'annule |
| S17 | P1 | Je crée un nouveau type dans une app. | C38 « + Type » crée un type utilisable tout de suite dans « Ajouter » |
| S18 | P1 | Je règle ce que chaque IA et agent peut faire. | C39 un seul endroit liste toutes les IA et tous les agents avec leurs droits · C40 limiter Service Atelier à « Candidatures, lire » s'enregistre et entre dans l'historique · C41 je vois les dernières actions d'un agent et ses routines |
| S19 | P1 | Je donne une clé à un nouvel agent. | C42 un formulaire (nom, droits par app, limite) ; la clé n'est montrée qu'une fois ; l'agent apparaît et peut être mis en pause |
| S20 | P1 | Je change de vue, je filtre, je crée une vue. | C43 chaque onglet de vue affiche son contenu (échéances, galerie, calendrier, tableau, colonnes) · C44 le filtre réduit les lignes · C45 « + Vue » crée une vue qui s'affiche |
| S21 | P1 | Je crée une routine. | C46 la routine s'écrit en phrase, avec un aperçu et sa prochaine date · C47 elle apparaît, se met en pause, se supprime avec annulation |
| S22 | P1 | Je compte. | C48 chaque tableau affiche son nombre d'entrées, et le total s'il y a un montant |
| S23 | P1 | Je modifie et je supprime une entrée. | C49 modifier une valeur depuis la fiche, l'historique garde avant → après, annulable · C50 « Corriger » le numéro du passeport le rend modifiable · C51 supprimer une entrée, avec annulation |
| S24 | P2 | Je gère mon compte. | C52 mot de passe oublié de bout en bout (lien, e-mail envoyé, nouveau mot de passe deux fois, afficher/masquer) · C53 supprimer le compte demande une confirmation écrite · C54 l'import est expliqué et se lance |
| S25 | P1 | Toute entrée a sa fiche. | C55 une candidature, une dépense, un rendez-vous, une personne s'ouvrent sur une fiche avec les champs de leur type |
| S26 | P1 | Les agents ne débordent pas de leurs droits. | C56 ce que propose Service Atelier arrive dans « À toi de décider » (il propose seulement) ; l'accepter range les offres |
| S27 | tous | Rien n'est décoratif. | C57 sur chaque écran, chaque bouton visible change quelque chose (état, écran, fiche, message) |

## Résultats de la troisième passe (20/12/2026)

Maquette refaite sur un modèle générique : Espace › App › Type › Entrée, vues, routines, agents, historique annulable par instantanés. Tests joués par script dans le navigateur, sur `maquette/index.html`.

| Critère | Résultat | Preuve |
|---|---|---|
| C1 à C33 | ✅ 33/33 | rejoués sur le nouveau modèle, aucun échec, aucune erreur console |
| C34 Structure dans chaque app | ✅ | bouton présent dans les 5 apps |
| C35 Types propres à chaque app | ✅ | Papiers 4 types, Candidatures, Finances 3, Santé, Personnes |
| C36 Champ ajouté à Candidature | ✅ | « Ajoute « Salaire proposé » à 5 candidatures », champ visible dans la fiche Halio |
| C37 Renommer, retirer, règle | ✅ | effet affiché avant d’appliquer, puis annulé : valeurs revenues |
| C38 « + Type » | ✅ | type « Garantie » créé, entrée ajoutée aussitôt |
| C39 IA et agents | ✅ | Claude, ChatGPT, Service Atelier avec leurs droits |
| C40 Droits limités | ✅ | « Candidatures · lire » enregistré et dans l’historique |
| C41 Actions et routines de l’agent | ✅ | routine 07:30 et dernière proposition visibles |
| C42 Nouvel agent | ✅ | clé montrée une fois, agent listé, mis en pause |
| C43 Toutes les vues | ✅ | tableau, échéances, galerie, calendrier, colonnes, aperçu |
| C44 Filtre | ✅ | « courses » : 2 entrées sur 12 |
| C45 « + Vue » | ✅ | vue créée et affichée |
| C46 Routine en phrase | ✅ | « Chaque lundi à 08:30 », prochaine fois « lundi 21/12 08:30 » |
| C47 Pause, suppression, annulation | ✅ | |
| C48 Totaux | ✅ | nombre d’entrées partout, « Total dépenses 1 013,40 € » |
| C49 Modifier une valeur | ✅ | « Dr Lefèvre → Dr Martin » dans la fiche et l’historique, annulable |
| C50 Corriger le numéro | ✅ | champ en focus, vérification disparue |
| C51 Supprimer une entrée | ✅ | annulable |
| C52 Mot de passe oublié | ✅ | lien, e-mail, nouveau mot de passe deux fois, afficher/masquer |
| C53 Supprimer le compte | ✅ | bouton actif seulement après « SUPPRIMER » écrit |
| C54 Import | ✅ | expliqué en 3 étapes, fichier choisi, import lancé |
| C55 Fiches de tous les types | ✅ | candidature, dépense, rendez-vous, personne |
| C56 Propositions de Service Atelier | ✅ | dans « À toi de décider », acceptées : rangées dans Candidatures |
| C57 Aucun bouton inerte | ✅ | 330 boutons cliqués sur 33 écrans ; ceux restés sans effet sont l’onglet déjà ouvert, un bouton désactivé, ou un choix déjà actif (corrigés : interrupteur désactivé marqué, agent sans nom expliqué) |

Contrôles transverses : anglais sans fuite (sauf les données écrites par l’utilisateur), téléphone 390 px sans cible sous 44 px ni débordement.

## Revue visuelle après la troisième passe (20/12/2026)

Les scripts passaient, mais je n'avais pas regardé chaque nouvel écran. Cette revue, faite en thème clair et sur téléphone, a trouvé quatre défauts.

| Défaut trouvé | Correction |
|---|---|
| Agenda Mois : seulement le poste (« ML engineer »), sans entreprise ni étape | « Kivu · envoyée », « Halio · entretien » |
| La semaine montrait un « Entretien Orbe » alors que la candidature Orbe est « Envoyée » ; le mois ne montrait pas les événements de la semaine | Mêmes événements dans la semaine et le mois, données cohérentes |
| Téléphone : « Structure » et « Ajouter » hors de l'écran dans l'en-tête des apps | Les onglets de vue passent à la ligne suivante |
| Téléphone : la colonne Montant coupée ; une colonne vide réservée à « à vérifier » | Sur téléphone, le tableau garde le titre et le montant ; l'étiquette va à côté du titre |

Mon ancien contrôle de débordement ne mesurait que la page entière ; il mesure maintenant chaque bloc. Après les corrections, j'ai rejoué tous les critères : tout passe. J'ai aussi recliqué 288 boutons sur 31 écrans : tous changent quelque chose, sauf « Ajouter » sur un formulaire vide, où le navigateur affiche lui-même « champ obligatoire ».

## Comparaison avec Jarvis 057 et la maquette d'avant l'élagage (20/12/2026)

Question : y a-t-il tout l'essentiel d'un Jarvis complet ? Sources comparées : les écrans de Jarvis 057 (`apps/web/src/routes`), la carte UX v1, l'architecture (`schemas.html`).

| Écran de Jarvis 057 ou de la v1 | Dans Trame | Statut |
|---|---|---|
| Aujourd'hui, À valider | Accueil (« À toi de décider », Aujourd'hui, Bientôt, Plus tard) | ✅ fusionné |
| Ce qui traverse la vie : agenda | Agenda : semaine et mois | ✅ |
| Ce qui traverse la vie : tâches | Ne restaient que celles du jour et « Plus tard » ; aucune liste complète | ❌ → **ajouté** : Agenda › À faire (en retard, aujourd'hui, cette semaine, sans date) |
| Ce qui traverse la vie : documents | Recherche dans les fichiers et leur texte, galerie de Papiers | ✅ |
| Ce qui traverse la vie : personnes | App Personnes | ✅ |
| Bilans (hebdo, mensuel, écrits par l'IA) | La routine « /bilan » existait, sans endroit où lire les bilans | ❌ → **ajouté** : app Bilans + routine du dimanche |
| Aperçu d'une app (chiffres, étapes, ce qui vient) | Seulement dans Finances | ❌ → **ajouté** : vue « Aperçu » pour toute app, construite d'après ses champs |
| Tableaux de bord composés à la main | Non repris | volontaire : l'Aperçu se calcule seul, rien à composer |
| Catalogue des composants | Non repris | volontaire : outil de développement |
| Atelier (agents + compétences) | IA et agents (droits, limite, clé, routines, pause) | ✅ ; compétences d'agent plus tard |
| Suivre quelque chose | Ajouter, + Type, Nouvelle app | ✅ |
| Activité | Historique (filtres, avant → après, annuler) | ✅ |
| Objectifs (dans l'Aperçu de 057) | Pas d'écran dédié | possible via un type « Objectif » dans Structure |

| Critère | Résultat |
|---|---|
| C58 Agenda › À faire liste toutes les tâches, cochables et annulables | ✅ |
| C59 Un bilan écrit par l'IA se lit dans Bilans, avec sa provenance | ✅ |
| C60 Chaque app a une vue Aperçu juste (Candidatures : étapes ; jamais « dépenses » hors Finances) | ✅ après correction : un champ montant ajouté à Candidature faisait afficher « Dépenses » |
| C1 à C57 rejoués | ✅ |

## Dernier recul avant le code (20/12/2026)

- Objectifs : pas de notion ni d'écran à part. Un objectif est une app (Nouvelle app › Vide, puis ses champs dans Structure). Décidé avec l'utilisateur.
- Trou trouvé en refaisant le parcours de P3 (au téléphone) : on ne pouvait pas ajouter une tâche directement, seulement passer par une note puis la ranger. Corrigé : bouton « + Tâche » dans l'Accueil (Aujourd'hui) et dans Agenda › À faire, avec une date et une app facultatives. Une tâche datée apparaît le jour venu dans l'Accueil, dans Bientôt et dans le mois.

| Critère | Résultat |
|---|---|
| C61 Ajouter une tâche directement : datée du jour, elle est dans l'Accueil ; dans 8 jours, elle est dans Bientôt et dans le mois ; sans date, dans À faire › Sans date ; une date invalide est refusée ; cocher puis annuler | ✅ |
| C1 à C60 rejoués | ✅ |
| Téléphone : entrées du mois à 44 px, aucun débordement | ✅ |

## Quatrième passe : les espaces, dont le partage (critères écrits avant le code, 20/12/2026)

Décision D6 prise par l'utilisateur : plusieurs espaces par personne **et** des espaces partagés, dès la première version.

Scénarios : S28 Jean-Claude passe de « Personnel » à « Foyer », l'espace qu'il partage avec Maya. S29 Il invite quelqu'un et règle les rôles. S30 La personne invitée reçoit l'invitation. S31 L'IA de Maya propose des factures. S32 Il crée un espace « Travail », puis le supprime.

| # | Critère (réussi / échoué) |
|---|---|
| C62 | On change d'espace depuis la barre latérale et depuis le menu du compte ; Accueil, apps, historique, agents et recherche ne montrent que l'espace choisi |
| C63 | La liste des espaces montre, pour chacun, ce qui attend une décision |
| C64 | « Nouvel espace » crée un espace vide, qui devient l'espace courant et dit quoi faire (créer une app, inviter) |
| C65 | Réglages › Espace montre les membres et leurs rôles (propriétaire, modifier, proposer, lire) ; l'espace personnel est dit privé, sans invitation |
| C66 | Inviter par e-mail avec un rôle : l'invitation attend, elle entre dans l'historique ; un e-mail invalide est refusé |
| C67 | Changer le rôle d'un membre et le retirer de l'espace ; les deux s'annulent |
| C68 | La personne invitée voit qui l'invite, dans quel espace et avec quel rôle, et peut rejoindre |
| C69 | L'historique d'un espace partagé dit qui a fait quoi (Maya, l'IA de Maya) |
| C70 | L'IA d'un membre avec le droit « proposer » : ses propositions arrivent dans « À toi de décider » de cet espace ; accepter les range |
| C71 | Une clé d'agent appartient à son espace, et sa fiche le dit |
| C72 | Telegram : on choisit l'espace où arrivent les messages ; une note écrite va dans l'espace courant |
| C73 | Annuler dans un espace ne touche pas l'autre |
| C74 | Supprimer un espace partagé demande une confirmation écrite ; l'espace personnel ne se supprime pas |
| C75 | C1 à C61 passent toujours ; téléphone (44 px, aucun débordement) et anglais vérifiés |

### Résultats de la quatrième passe (20/12/2026)

| Critère | Résultat | Preuve |
|---|---|---|
| C62 Changer d'espace, tout suit | ✅ | Foyer : Factures et Maison seulement ; historique de Maya ; IA de Maya ; « passeport » introuvable, « lave » trouve le lave-linge ; retour par le menu du compte |
| C63 Décisions par espace | ✅ | « Foyer 1 », « Personnel 6 » ; un point signale une décision dans un autre espace |
| C64 Nouvel espace | ✅ | « Travail » créé, courant, « Cet espace est vide » avec Créer une app et Inviter |
| C65 Membres et rôles ; personnel privé | ✅ | propriétaire, Lire / Proposer / Modifier ; Personnel sans invitation ni suppression |
| C66 Invitation | ✅ | e-mail invalide refusé ; « invitation envoyée » ; ligne d'historique |
| C67 Rôle et retrait annulables | ✅ | rôle changé puis rétabli ; Maya retirée (et son IA), puis revenue |
| C68 Vue de l'invité | ✅ | qui, quel espace, quel rôle ; on rejoint par l'inscription (mot de passe deux fois, conditions) ou la connexion |
| C69 Qui a fait quoi | ✅ | filtre « Membres » ; « ChatGPT · Maya » |
| C70 IA de Maya en « proposer » | ✅ | proposition dans « À toi de décider » du Foyer ; acceptée, rangée dans Factures |
| C71 Clé liée à l'espace | ✅ | « Cet accès ne voit que l'espace « Foyer » » |
| C72 Telegram et notes | ✅ | espace de destination choisi dans Services ; la note écrite reste dans le Foyer |
| C73 Annuler par espace | ✅ | l'annulation dans Foyer laisse intacte l'acceptation faite dans Personnel |
| C74 Suppression | ✅ | bouton actif seulement après « SUPPRIMER » ; retour à Personnel |
| C75 Rien de cassé | ✅ | C1 à C61 rejoués ; 413 boutons cliqués sur 33 écrans ; téléphone et anglais vérifiés |

Défauts trouvés en bouclant, tous corrigés :

| Défaut | Correction |
|---|---|
| « Créer mon compte et rejoindre » entrait sans formulaire : la règle d'inscription (mot de passe deux fois, conditions) était contournée | l'invitation passe par l'inscription ou la connexion habituelles, avec un bandeau « Tu rejoins l'espace … » |
| Ancien : tous les messages simples montraient à tort « Voir » et « Annuler » (le style des boutons l'emportait sur `hidden`) | `hidden` respecté partout |
| Ancien : le message se coupait sur trois lignes au téléphone | largeur selon le texte |
| Ancien : « + Tâche » affichait l'icône au-dessus du texte | lien en ligne |
| Ancien : champs de connexion et d'inscription à 40 px sur téléphone | 44 px |
| « Total dépenses » sous le tableau des Factures | « Total » hors de Finances |
| Onglet « Compte » coupé au téléphone (5 onglets) | les onglets passent à la ligne |
| Formulaire d'invitation mal aligné | grille, une colonne au téléphone |
| « branchée par elle » supposait le genre de Maya | « branchée depuis son compte » |

## Cinquième passe : le Fichier, objet à part (critères écrits avant le code, 20/12/2026)

Décision de l'utilisateur : le Fichier est un objet à part que les entrées référencent ; l'original vit dans le Drive de la personne ; empreinte contre les doublons ; les valeurs restent dans l'entrée ; Trame extrait le texte au dépôt, l'IA de la personne l'interprète.

Scénarios : S33 la carte d'identité a un recto et un verso. S34 le relevé de décembre justifie quatre dépenses. S35 Jean-Claude dépose deux fois le même PDF. S36 le passeport est renouvelé : nouvelle photo. S37 un fichier a été déplacé dans le Drive.

| # | Critère (réussi / échoué) |
|---|---|
| C76 | Une entrée référence plusieurs fichiers, chacun avec un rôle (carte d'identité : recto, verso) |
| C77 | Un même fichier est référencé par plusieurs entrées (relevé : 4 dépenses) ; sa fiche dit lesquelles |
| C78 | Page Fichiers : tous les fichiers de l'espace, filtre « non rangés », chemin dans le Drive |
| C79 | Fiche Fichier : chemin Drive, empreinte, texte lu, versions, fiches liées qu'on ouvre d'un clic |
| C80 | Déposer un fichier : rangé dans le Drive (Trame › Non rangés), note en attente ; rangé dans une app, la nouvelle entrée le référence |
| C81 | Déposer un fichier déjà présent ne crée pas de doublon ; Trame le dit et ouvre l'existant |
| C82 | Nouvelle version : l'ancienne reste dans les versions, toutes les fiches liées voient la nouvelle ; annulable |
| C83 | Lier un fichier existant à une autre fiche, retirer une référence ; annulable |
| C84 | Retirer un fichier de Trame : confirmation qui liste les fiches liées ; le fichier reste dans le Drive ; annulable |
| C85 | Structure : champ de nature « Fichier » ajouté ; il apparaît dans la fiche avec « Ajouter » |
| C86 | Sans Drive branché, déposer un fichier dit de brancher le Drive (lien direct) ; un fichier introuvable dans le Drive le dit et propose de le retrouver |
| C87 | La provenance cite le fichier (« Lu dans passeport.jpg ») ; le fichier ne porte aucune valeur métier |
| C88 | La fiche Fichier dit comment ton IA joint un fichier (MCP) ; les fichiers du Foyer ne sont pas dans Personnel |
| C89 | C1 à C75 passent toujours ; boutons, téléphone et anglais vérifiés |

### Résultats de la cinquième passe (20/12/2026)

| Critère | Résultat | Preuve |
|---|---|---|
| C76 Plusieurs fichiers, avec rôle | ✅ | carte d'identité : cni-recto.jpg · recto, cni-verso.jpg · verso |
| C77 Un fichier, plusieurs fiches | ✅ | releve-decembre.pdf : « Utilisé par 4 » (loyer, 2 courses, train) |
| C78 Page Fichiers | ✅ | 10 fichiers ; « Non rangés » : ticket-pharmacie.jpg, Trame › Non rangés |
| C79 Fiche Fichier | ✅ | Mon Drive › Trame › Papiers, empreinte, texte lu, versions ; la fiche liée s'ouvre |
| C80 Dépôt puis rangement | ✅ | ordonnance.pdf : Non rangés + note ; rangé en Dépense, la dépense le référence, il passe dans Trame › Finances |
| C81 Doublon | ✅ | même fichier redéposé : aucun nouveau fichier, « Rien n'a été dupliqué », l'existant s'ouvre |
| C82 Nouvelle version | ✅ | passeport-2031.jpg actuel, passeport.jpg dans les versions, vu depuis la fiche ; annulé |
| C83 Lier, retirer | ✅ | CV lié à Sorel (3 fiches), retiré, annulé ; ticket lié à la dépense Pharmacie |
| C84 Retirer de Trame | ✅ | confirmation qui cite « Bail · appartement » et dit que le fichier reste dans le Drive ; annulé |
| C85 Nature « Fichier » dans Structure | ✅ | champ « Photo » ajouté à Personne ; « Ajouter le fichier » dans la fiche d'Awa |
| C86 Drive absent, fichier introuvable | ✅ | « Branche ton Drive » avec lien vers Services ; carte de tiers payant introuvable puis retrouvée |
| C87 Provenance | ✅ | « Lu dans attestation-2026.pdf » ; le fichier ne porte aucun montant |
| C88 MCP et espaces | ✅ | phrase pour ton IA sur la fiche Fichier ; Foyer : seulement facture-lave-linge.pdf |
| C89 Rien de cassé | ✅ | C1 à C75 rejoués ; 179 boutons des écrans de fichiers cliqués ; téléphone et anglais |

Défauts trouvés et corrigés : « Utilisé par4 » sans espace ; filtre de la page Fichiers gardé après remise à zéro ; le mot « Drive » n'apparaissait que sous forme de logo.
