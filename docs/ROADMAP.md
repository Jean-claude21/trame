# Feuille de route de Trame

Établie le 20 décembre 2026. Chaque spec : branche `NNN-slug` tirée de `staging`, critères écrits
avant le code, PR, CI verte, décision D-xxx, preuves. À la fin de chaque phase : bilan, leçons,
feuille de route réajustée.

Légende : ✅ livrée · 🔨 en cours · ⏳ à faire · ⏸ attend l'auteur

## P0 · Socle : on garde, en sécurité

| Spec              | Contenu                                                                                                           | État |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ---- |
| 001 repo-skeleton | structure de Pono v3, plateforme, design de la maquette, marque, CI, branches protégées, Neon                     | ✅   |
| 002 accounts      | compte par e-mail et mot de passe (deux fois, afficher/masquer), conditions datées, mot de passe oublié, sessions | ✅   |
| 003 spaces        | espaces perso et partagés, membres, rôles lire/proposer/modifier, invitations, RLS par espace                     | ✅   |
| 004 structure     | apps, types, champs et natures, garde des types (aucun doublon)                                                   | ✅   |
| 005 entries       | le seul tuyau : Changements proposés ou appliqués, provenance, annuler, notes sans type                           | ✅   |
| 006 console-shell | la fenêtre de la maquette : barre latérale, sélecteur d'espace, Accueil, À valider, fiche                         | ✅   |

## P1 · Vivre : voir, ranger, retrouver

| Spec        | Contenu                                                                | État |
| ----------- | ---------------------------------------------------------------------- | ---- |
| 007 views   | tableau, kanban, galerie, calendrier, frise ; filtres, tris, groupes   | ✅   |
| 008 files   | Fichier référencé, Drive de la personne, empreinte, texte lu, versions | ✅   |
| 009 inbox   | notes, ranger une note en entrée, « vide mon inbox »                   | ✅   |
| 010 search  | recherche par mots, palette Ctrl K                                     | ✅   |
| 011 history | historique filtrable, réglages, export Markdown, suppression du compte | ✅   |

## P2 · Brancher : l'IA, Telegram, le temps

| Spec          | Contenu                                                                      | État |
| ------------- | ---------------------------------------------------------------------------- | ---- |
| 012 connector | MCP avec OAuth : la carte et sept gestes (`schedule` ajouté par la 014)      | ✅   |
| 013 mcp-apps  | écrans dans le chat : déposer, montrer, valider ; repli texte                | ✅   |
| 014 routines  | rappels, échéances, brief ; réveil calculé à l'heure pile ; geste `schedule` | ✅   |
| 015 telegram  | texte, photo, document en note ; rappels envoyés                             | ✅   |
| 016 agents    | clés limitées, droits par app, limite par jour, pause, réveil par routine    | ✅   |
| 017 calendar  | Google Agenda dans l'agenda de Trame                                         | ✅   |

## P3 · En ligne

| Spec         | Contenu                                                           | État |
| ------------ | ----------------------------------------------------------------- | ---- |
| 018 public   | landing FR/EN, pages légales, pied de page, choix de langue       | ✅   |
| 019 deploy   | image, staging puis production, vérification de la consommation   | ⏳   |
| 020 migrate  | données de Jarvis par l'export Markdown (D9), retiré par 027      | ✅   |
| 021 socle    | tout est collection, généricité vérifiée (D-021, D-022)           | ✅   |
| 022 fields   | champs complets, provenance par valeur                            | ✅   |
| 023 views    | vues sur tout l'espace, agenda de 0 h à 24 h, épinglées           | ✅   |
| 024 skills   | Compétences (dixième notion), SKILL.md, routines et agents        | ✅   |
| 025 routine  | routines à la minute, visibles dans l'agenda                      | ✅   |
| 026 confirm  | confirmer ou corriger une valeur lue ou déduite                   | ✅   |
| 027 takeover | export sans perte ; reprise : déposer, l'IA lit tout et propose   | ✅   |
| 028 ux-audit | audit 13 écrans × 3 personnes ; 8 corrections (onglets, branché…) | ✅   |
| 029 computed | agrégats, formules, liées ici, formats d'affichage                | ✅   |

## P4 · Recentrage (D-031, 22/12/2026)

| Spec          | Contenu                                                                                     | État |
| ------------- | ------------------------------------------------------------------------------------------- | ---- |
| 030 connector | définitions complètes, `type.update` partiel, place des collections, `match`, `docs/API.md` | ✅   |
| 031 map       | carte de l'espace et ses remarques, aussi par le connecteur                                 | ✅   |
| 032 grid      | édition dans les tableaux, actions groupées, confirmation « Dans l'app »                    | ✅   |
| 033 views-b1  | filtres, tris, groupes, résumés ; la règle « totaux » retirée                               | ✅   |
| 034 views-b2  | étapes sur tout choix, filtre sur une entrée liée ; « Échéances » dans le calendrier        | ✅   |
| 035 data      | obligatoire, défaut, unique, bornes, alias dans la console ; export CSV ; aperçus           | ✅   |
| 036 markdown  | éditeur Markdown                                                                            | ✅   |
| 037 templates | modèles, champ personne, routine mensuelle, entrée depuis un modèle                         | ✅   |
| 038 reminders | rappels sur le téléphone ; canal « chat » réservé aux compétences                           | ✅   |
| 039 access    | « Accès » remplace « Agent » ; un seul circuit de contrôle ; guide des tâches planifiées    | ✅   |

## P5 · Voir et agir (D-042, 22/12/2026)

| Spec             | Contenu                                                                  | État |
| ---------------- | ------------------------------------------------------------------------ | ---- |
| 040 chat-screens | les écrans du chat montrent chaque nature de champ et chaque opération   | ✅   |
| 041 steps        | entrées liées à ajouter et cocher dans la fiche ; compter sous condition | ✅   |
| 042 charts       | six graphiques ; la vue d'ensemble devient un tableau de bord            | ✅   |
| 043 tracker      | suivi à cocher ; « À placer » dans le calendrier                         | ✅   |
| 044 reading      | fil de lecture ; frise                                                   | ✅   |
| 045 tree         | arbre                                                                    | ✅   |

## P6 · Un bureau qui se tient à jour (D-049, 23/12/2026)

| Spec                             | Contenu                                                                                                                                                                                                                                                                             | État |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 047 moments                      | plusieurs rappels pour une même chose, chacun à son moment et sur son canal ; plus tard ; c'est fait                                                                                                                                                                                | ✅   |
| 048 tools                        | outils reliés : adresse MCP, API ou catalogue ; droits par geste ; accord avant d'écrire ; historique                                                                                                                                                                               | ✅   |
| 049 assistant                    | l'IA de Trame : lit, range, appelle les outils ; routine « demander à Trame » ; limite par jour                                                                                                                                                                                     | ✅   |
| 050 calendar                     | agenda synchronisé dans les deux sens                                                                                                                                                                                                                                               | ✅   |
| 051 conversation                 | parler à Trame par écrit ou à la voix ; ce dont on parle s'affiche en même temps, schémas compris                                                                                                                                                                                   | ✅   |
| 052 desktop                      | application Windows : icône près de l'heure, raccourci, petite fenêtre toujours prête                                                                                                                                                                                               | ✅   |
| 053 trial                        | essai de bout en bout sur le staging, critère par critère                                                                                                                                                                                                                           | ✅   |
| 054 drawings                     | la structure d'une app dessinée avant d'exister, un accord pour tout ; toucher, garder, rendre réel                                                                                                                                                                                 | ✅   |
| 055 give receive                 | photos et fichiers lus dans la conversation, documents à prendre (PDF, Word, Excel), images, graphiques à plusieurs séries                                                                                                                                                          | ✅   |
| 056 render                       | réponses complètes en Markdown dans le chat, dessins dans la réponse, liens des documents, un seul lecteur (`packages/render`)                                                                                                                                                      | ✅   |
| 057 pieces                       | schémas Mermaid, formules LaTeX et code coloré dans la réponse, corrigés tout seuls ; six formes maison en moins, un seul dessin de graphique                                                                                                                                       | ✅   |
| 058 framed-page                  | petite page interactive (simulateur, comparaison à régler) dans un cadre fermé : ni compte, ni Internet, ni action                                                                                                                                                                  | ✅   |
| 059 first-app                    | « Crée ta première app » à l’accueil, phrases à dire, l’IA propose une app quand des notes se ressemblent ; plus de barres à gauche                                                                                                                                                 | ✅   |
| 060 google-sign-in               | « Continuer avec Google » à la connexion et à l’inscription, relier et délier dans les réglages                                                                                                                                                                                     | ✅   |
| 061 call-and-mascot              | écran d’appel avec mascotte au choix, carte « Appeler » au téléphone, bilan de fin d’appel, minutes du mois, rappels proposés et qui restent                                                                                                                                        | ✅   |
| 062 voice-notes-and-daily-filing | vocaux Telegram écrits mot pour mot, notes rangées chaque jour par l’IA de Trame, réglage dans Réglages › Espace                                                                                                                                                                    | ✅   |
| 063 drive-copy                   | copie lisible de chaque espace dans le Drive de la personne, chaque nuit, seules les fiches changées sont réécrites                                                                                                                                                                 | ✅   |
| 064 plans-and-payment            | Gratuit et Plus, limites sur l'ajout seulement, minutes en plus, paiement par la boutique, fin de période annoncée                                                                                                                                                                  | ✅   |
| 065 public-page                  | maquette portée, `/fr` et `/en`, plan du site, dix pages d'aide et d'explication, pages légales à jour                                                                                                                                                                              | ✅   |
| 066 administration               | espace Administration hors des espaces : personnes, coûts, ventes, connexions ; rôle donné à une adresse prouvée ; « Aide » dans la barre                                                                                                                                           | ✅   |
| 067 trial                        | essai de bout en bout de 059 à 066 sur staging, critère par critère                                                                                                                                                                                                                 | ✅   |
| 068 purchase                     | un achat refusé dit pourquoi : numéro à corriger, ou boutique injoignable                                                                                                                                                                                                           | ✅   |
| 069 filing-flow                  | garder, comprendre, proposer en une fois avec le rappel ; six compétences fournies ; phrases d'essai rejouables avec la vraie IA                                                                                                                                                    | ✅   |
| 070 impact                       | l'effet d'une écriture dit partout ; totaux par période sans lien ; taux des devises ; apps mal reliées repérées et réparées sur demande                                                                                                                                            | ✅   |
| 071 look-and-search              | photos et scans rangés lus à la demande ; recherche internet avec ses sources, question seule ; un champ ajouté et rempli d'un oui                                                                                                                                                  | ✅   |
| 072 habits                       | habitudes de rangement retenues, visibles et modifiables ; le rangement quotidien propose une place et un rappel                                                                                                                                                                    | ✅   |
| 073 phone-talks-files            | « + » au centre au téléphone, Appeler partout ; appels nommés, conversations renommées et cherchées ; un seul Enregistrer, le chemin dit                                                                                                                                            | ✅   |
| 074 small-companion              | compagnon Windows réduit à la mascotte, gestes au survol, bord et place retenus, appel réduit avec son anneau                                                                                                                                                                       | ✅   |
| 075 morning-share-offline        | message du matin unique, partager vers Trame (texte, lien, photo, fichier), notes gardées sans réseau                                                                                                                                                                               | ✅   |
| 076 calendars-of-ones-own        | calendriers Google cochés un par un, agenda qui se relit, couleurs du calendrier et de l'app, débrancher sans surprise                                                                                                                                                              | ✅   |
| 077 logos-invites-apps           | logos officiels de Google et Telegram, inviter dès la création et depuis la barre, copier le lien, « Applications »                                                                                                                                                                 | ✅   |
| 078 ready-for-people             | premiers pas en commençant par parler, limite d'IA dite avant la fin, pannes écrites à l'exploitant, restauration essayée                                                                                                                                                           | ✅   |
| 079 several-ways                 | une routine arrive par un ou plusieurs canaux à cocher ; ce qui a manqué est dit ; changer les canaux sur sa ligne                                                                                                                                                                  | ✅   |
| 080 skills-in-order              | compétences par catégorie, repliables et cherchées, liste et texte qui défilent ; la fenêtre Windows s'ouvre à la taille de son contenu                                                                                                                                             | ✅   |
| 081 everything-by-talking        | le chat, l'appel et le connecteur voient et font tout ce que fait la console ; ce qui est définitif ou part vers quelqu'un attend un oui ; un contrôle refuse toute fonction oubliée                                                                                                | ✅   |
| 082 shown-and-heard              | tous les services visibles d'emblée et depuis le chat ; en appel, tout ce qui se montre s'affiche comme dans le chat ; les mêmes chiffres, un seul graphique ; messages vocaux et réponses à écouter                                                                                | ✅   |
| 083 ideas-by-itself              | Trame lit ce qui est relié aux heures choisies et propose trois idées au plus, avec leur preuve ; oui, plus tard ou non, jusque dans la messagerie ; dans un catalogue, lire part seul et agir attend                                                                               | ✅   |
| 084 one-account-many-services    | Les services d'un même compte reliés en un accord ; réunions avec invités, lieu et lien vidéo après le oui ; un refus dit sa vraie raison                                                                                                                                           | ✅   |
| 085 knows-its-services           | Trame pense seul au bon service et montre lequel travaille ; la carte seule dit ce qui attend ; dans la messagerie, un bouton par espace sous chaque note                                                                                                                           | ✅   |
| 086 share-a-part                 | Montrer à une personne une app, une collection, une vue ou une entrée, avec les seuls champs cochés ; voir, ou ajouter et corriger ; tout ce qui est partagé se retrouve et se retire en un endroit                                                                                 | ✅   |
| 087 shown-as-chosen              | Choisir les champs et l'image montrés dans chaque vue ; images en petit, liens avec aperçu, champ Lieu ; les minutes d'appel ne sont plus coupées par la limite du jour                                                                                                             | ✅   |
| 088 dashboard-by-itself          | Un tableau de bord proposé à partir des données, sans IA ; cartes à ajouter depuis un catalogue dessiné, à glisser, régler et dupliquer ; collection changée sur la carte ; une période pour tout                                                                                   | ✅   |
| 089 my-own-ai                    | Répondre avec sa propre clé OpenAI, Claude ou Gemini : essayée, chiffrée, comptée à part dans une limite que la personne fixe ; retour à l'IA de Trame en un geste                                                                                                                  | ✅   |
| 090 a-copy-each-night            | Une copie de toute la base chaque nuit, hors de son hébergeur, gardée 14 jours, montrée dans l'administration ; retour essayé dans une base vide                                                                                                                                    | ✅   |
| 091 any-ai-one-door              | Mon IA : RodiumAi (en F CFA), OpenRouter, Vercel AI Gateway, et tout service au format commun ; listes et prix du jour, recherche parmi des centaines de modèles                                                                                                                    | ✅   |
| 092 services-that-bring          | Un service rapporte des fiches à heure fixe, sans double et sans écraser ce que la personne a changé ; un service agit une seule fois, avec ses fichiers ; réglé à l'écran ou par une IA, essayé avant                                                                              | ✅   |
| 093 own-services-and-credit      | Chaque compte a des services de Trame : surveiller une page, suivre un site ; prix écrit avant, limite par routine, crédit du mois et recharge, marge dans Administration                                                                                                           | ✅   |
| 094 ready-apps                   | Des apps prêtes en un geste, écrites en données : suivre ses candidatures, suivre un prix ; l'IA les connaît, programme un envoi avec ses fichiers et lit les réponses sans deviner                                                                                                 | ✅   |
| 095 mailboxes                    | Autant de boîtes mail qu'on veut : tri de ce qui compte, mails liés aux fiches, réponses écrites et fichiers joints par l'IA, envoi programmé ; menu allégé, pages à épingler                                                                                                       | ✅   |
| 096 mail-catch-up                | Une boîte reliée pendant une lecture est lue aussitôt ; une boîte pleine est lue jusqu'au bout des derniers jours, partie après partie                                                                                                                                              | ✅   |
| 097 public-page                  | La page publique dit la nouvelle promesse, montre un mail qui arrive avec sa réponse prête, et ce que chaque forfait contient ; le style des liens ne touche plus la page                                                                                                           | ✅   |
| 101 what-lists-mean              | Trame comprend à quoi sert chaque liste : une phrase et des rôles, confirmés ou corrigés par la personne, donnés à ses assistants ; un interrupteur, une exception par liste, et rien d'intime lu sans accord                                                                       | ✅   |
| 102 what-trame-can-do            | Un seul inventaire de ce qui peut être fait ; un service manquant se relie dans la conversation, qui reprend seule ; ce que rien ne fait est dit et noté après un oui                                                                                                               | ✅   |
| 103 work-in-steps                | Une demande longue devient un travail en étapes : il avance seul, reprend après un arrêt sans rien envoyer deux fois, se suit, s'arrête, et dit sa fin dans la conversation                                                                                                         | ✅   |
| 104 routines-of-rules            | Une routine se fait en une phrase : quand, si, faire, jusqu'où ; elle est essayée sans rien envoyer avant d'être activée, et retient ce qui est douteux ou trop nombreux                                                                                                            | ✅   |
| 105 one-credit                   | Un seul crédit pour l'IA et les services, trois limites (travail, routine, mois), l'alerte à 80 %, et une IA plus forte seulement quand la première ne suffit pas                                                                                                                   | ✅   |
| 106 goals-and-my-day             | L'accueil dit ce qui compte aujourd'hui, pourquoi et qui le fait, et où en est chaque objectif, à travers tous les espaces et sans nouvelle liste                                                                                                                                   | ✅   |
| 107 real-phone                   | La version téléphone a sa propre forme : cinq endroits en bas, Parler au milieu, des fiches à lire, les outils nommés ; les mots « sujet, liste, information, affichage » partout, et « Comment faire ? » quand on est perdu                                                        | ✅   |
| 108 learned-from-corrections     | Une correction devient une règle sur la compétence, pour un cas ou pour toujours ; chaque document est relu avant d'être montré, et chaque compétence dit combien de fois elle a été jugée bonne                                                                                    | ✅   |
| 109 hands-on-the-web             | Trame ouvre un vrai navigateur pour la personne : il cherche, compare et remplit ; elle se connecte et paie elle-même, en direct, sur ordinateur ou téléphone. Tous les comptes reliés tiennent sur une page                                                                        | ✅   |
| 110 one-sync                     | Une liste de Google Tasks, de Todoist, une base Notion ou un dossier de Drive devient une liste de Trame et reste à jour, sur le même moteur que l'agenda ; changé des deux côtés, la personne choisit                                                                              | ✅   |
| 111 make-a-topic                 | On dit ce qu'on veut suivre ; Trame regarde ce qui existe, montre le sujet avec des exemples et le crée au oui. Il a ses boutons, se change par une phrase, se retire sans rien perdre et se donne par un lien, sans aucune donnée                                                  | ✅   |
| 112 say-what-is-read             | Une phrase sur l'accueil dit que Trame lit les listes de lui-même, avec « Continuer » et « Réduire » ; aux nouveaux comme aux personnes déjà inscrites                                                                                                                              | ✅   |
| 113 a-computer-at-hand           | Trame écrit un programme et l'exécute sur un ordinateur réservé à la personne, sans internet : réunir des tableaux, transformer un document, calculer sur beaucoup de lignes. Chaque fichier fait est ouvert et relu avant d'être montré ; on suit, on arrête, on prend ou on range | ✅   |
| 114 a-goal-from-the-facts        | Quand des données montrent que la personne vise déjà quelque chose, Trame propose cet objectif avec son chiffre, sa date et un premier pas ; un oui le crée                                                                                                                         | ✅   |
| 115 time-to-stop-a-send          | Ce qu'une routine envoie seule attend dix minutes : on voit ce qui va partir, on l'arrête ou on l'envoie tout de suite                                                                                                                                                              | ✅   |
| 117 new-look                     | L'application prend l'aspect de la maquette validée : couleurs, coins, lettres, barre de gauche épurée, un seul champ en bas de chaque page, en-tête des sujets. Aucune fonction retirée                                                                                            | ✅   |
| 118 home                         | L'accueil sur un fil : rendez-vous et choses à faire dans l'ordre de l'heure, une pile de décisions, les objectifs en anneaux ; les sujets disent combien de listes ils contiennent                                                                                                 | ✅   |
| 119 faces                        | Chacun met sa photo ; celles des membres se superposent à côté du nom d'un espace partagé, ou non, au choix de chacun                                                                                                                                                               | ✅   |
| 120 topic                        | Une image et une couleur par sujet, une couleur par liste, l'anneau pour un objectif chiffré, ce qui arrive sur le fil                                                                                                                                                              | ✅   |
| 121 record                       | La fiche à côté de la liste : étapes, valeurs changées sur place, liens nommés, précédente et suivante, en grand                                                                                                                                                                    | ✅   |
| 122 talk                         | La conversation : une colonne de lecture, l'oiseau à côté des réponses, les services sur un fil, le même champ rond partout                                                                                                                                                         | ✅   |
| 123 settings                     | Les réglages : six cartes qui montrent l'état du jour, une recherche, puis une page chacune                                                                                                                                                                                         | ✅   |
| 124 pages                        | Agenda, courrier, fichiers, carte, historique au même aspect ; le premier jour et un nouveau sujet commencent par une question ; l'oiseau à l'entrée                                                                                                                                | ✅   |
| 125 topics-that-come-whole       | Un sujet demandé en une phrase est proposé du premier coup ou presque : les remarques arrivent ensemble ; un navigateur indisponible se dit, la réponse continue                                                                                                                    | ✅   |
| 126 say-the-plan                 | Une limite du forfait se dit telle quelle, avec ce que la personne peut faire ; elle n’est plus retentée                                                                                                                                                                            | ✅   |
| 127 finish-the-base              | Barre de trois pages qui se replie sur ses icônes, courrier seulement avec une boîte, réponses prêtes sur l’accueil, page sans réseau, panda et nouveau logo ; une routine écrit les valeurs comme une personne et n’agit seule qu’avec ses mots                                    | ✅   |
| 128 export-of-choice             | Exporter un sujet ou quelques listes, chacune en Markdown, en tableau CSV ou les deux, avec ses fichiers                                                                                                                                                                            | ✅   |
| 129 eyes-in-a-call               | En appel, montrer avec la caméra : Trame voit, prend la photo et range ; chacun règle sa voix et ses appels                                                                                                                                                                         | ✅   |
| 130 bank-as-a-source             | Ouvrir sa banque dans Trame, en lecture seule : comptes, derniers mouvements, et ce qui entre tout seul dans la liste de son choix, sans doublon avec ce qui est déjà noté                                                                                                          | ✅   |
| 131 video-call                   | Appeler Trame en vidéo : caméra avant et arrière, lampe, zoom ; on montre, Trame range chaque chose dans la bonne collection, sans doublon                                                                                                                                          | ✅   |
| 132 tidy-interface               | L'écran rangé par besoin, comme le serveur : mêmes pages, code plus léger à l'ouverture, règles gardées par la CI                                                                                                                                                                   | ✅   |
