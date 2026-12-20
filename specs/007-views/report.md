# 007 · Rapport

Preuve : jouée dans le navigateur sur la base locale avec ada (propriétaire), bob (proposer) et
cleo (lire), sur une app « Projets » (Étape, Échéance, Budget). Captures dans `proofs/`. Tests :
95 au vert, dont « saves views and type rules through the pipe, each undoable (spec 007) »
(`features/entries/entries.test.ts`).

| #   | Résultat | Preuve                                                                                                                                   |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | vue « Étapes » créée par le panneau, renommée « Avancement », trois vues créées puis annulées depuis l'historique (`07`, `12`)           |
| C2  | ✅       | le choix de forme ne montre pas Galerie sans champ fichier ; le serveur répond `view_kind_unavailable` et n'écrit rien du lot            |
| C3  | ✅       | « Tableau » reste premier avec des vues enregistrées (`01`, `02`)                                                                        |
| C4  | ✅       | colonnes Idée, En cours, Fini ; « Ajouter » d'une colonne pré-remplit l'étape (`02`, `14`)                                               |
| C5  | ✅       | Par échéance (échéance passée et à 12 jours en couleur), Calendrier groupé par mois (`04`, `05`)                                         |
| C6  | ✅       | Vue d'ensemble : 5 entrées, 4 en cours, total 15 870,50 €, 1 échéance proche, barres, à venir (`03`)                                     |
| C7  | ✅       | « cours cuisine » ne garde que « Refaire la cuisine », le total suit ; tri par Budget montant puis descendant (`06`)                     |
| C8  | ✅       | champ « Artisan » ajouté, « Budget » renommé « Budget prévu » ; le titre ne se retire pas (`08`)                                         |
| C9  | ✅       | interrupteurs actifs seulement avec un montant ou un choix ; refus `rule_needs_field` testé                                              |
| C10 | ✅       | « Appliquer · 4 changements » avec le détail des entrées touchées, appliqué en un seul Changement (`09`, `12`)                           |
| C11 | ✅       | bob : « Suggest · 1 change » ; ada lit « change le type « Projet » : arrête « Suivre les étapes » » et refuse (`10`, `11`) ; cleo : rien |
| C12 | ✅       | anglais (`10`) ; 390 px sans débordement (`14`, `15`, `16`) ; en-tête sur deux lignes quand le panneau est ouvert (`13`)                 |

Non vu : le rendu Galerie. Il demande un champ fichier, et les fichiers arrivent avec la 008 (le
formulaire de champ ne propose pas encore la nature Fichier). Il sera joué dans la 008.

Corrigé pendant les tests :

- Un `type.update` remettait l'app et les règles à leur valeur par défaut quand on ne les envoyait
  pas (de même `app.update` pour la couleur) : le tuyau garde maintenant ce qu'on n'envoie pas, et le
  test le vérifie. Zod applique les valeurs par défaut même sous `.partial()` : les schémas de
  changement (`TypePatch`, `AppPatch`) sont écrits sans valeur par défaut.
- L'onglet « Tableau » disparaissait dès la première vue enregistrée : il reste premier.
- Trop d'onglets poussaient « Ajouter » hors de l'écran : les onglets défilent, l'actif est amené
  dans la vue, crayon et « + » restent hors de la zone qui défile ; quand le panneau est ouvert,
  l'en-tête passe sur deux lignes (requête de conteneur sur le panneau).
- Une proposition de structure disait seulement « change le type » : le résumé dit ce qui change,
  comparé au type actuel (en attente) ou à l'état gardé dans le Changement (appliqué).
- Noms de mois avec majuscule ; onglets sans soulignement.

Ajouté après coup (20/12/2026, écart trouvé en relisant la maquette) :

- **La vue « Étapes » s'ajoute seule** : activer « Suivre les étapes » sur un type qui a un champ
  choix ajoute la vue en colonnes « Étapes » dans le même Changement, si l'app n'en a pas encore
  (comme la maquette) ; annuler le Changement retire les deux (`13`).
