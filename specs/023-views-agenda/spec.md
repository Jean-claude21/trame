# 023 · Vues sur tout l'espace, agenda complet

Une liste « à faire », un agenda à l'heure près, l'accueil qui montre ce qu'on suit : sans écran à
part ni mot d'usage dans le code. Une vue peut couvrir tout l'espace, garder un filtre et être
épinglée ; l'agenda devient un calendrier commun de 00:00 à 24:00 (D-024).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Une vue peut porter sur tout l'espace (ni app ni collection), avec les formes que ses collections permettent ; page « Vues » dans la navigation                                |
| C2  | Agenda : modes jour, semaine, mois, liste ; grille de 00:00 à 24:00 qui s'ouvre près de l'heure utile ; ligne de l'heure courante                                              |
| C3  | Chaque champ date place ses entrées à leur heure et sur leur durée ; les dates sans heure vont en « Journée » ; les événements de Google restent lisibles et à part            |
| C4  | Filtre de vue, par genre de champ : collections gardées, cases non cochées, fenêtre de dates ; il s'applique à toutes les formes ; une modification partielle ne l'efface pas  |
| C5  | Un créneau libre ajoute une entrée pré-remplie à ce jour et cette heure (choix de la collection s'il y en a plusieurs) ; glisser une entrée change sa date en gardant sa durée |
| C6  | Une vue s'épingle à l'accueil : ses premières entrées, la plus proche d'abord ; une case non cochée se coche de là ; chaque geste est un Changement annulable                  |
| C7  | Sources de l'agenda : chaque collection datée et l'agenda Google se masquent ; le choix reste sur l'appareil                                                                   |
| C8  | Élagage : l'ancienne grille 07:00–21:00, la liste à part du téléphone et la vue calendrier par mois de l'app disparaissent au profit du calendrier commun                      |
| C9  | Tests sur vraie base ; `pnpm check` vert ; FR et EN ; D-024 ; captures                                                                                                         |
| G   | Généricité : « à faire » n'existe que comme donnée (une vue nommée par la personne) ; filtre et calendrier lisent des genres de champ, jamais un usage                         |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                         |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `views.test.ts` (vraie base) : vue d'espace créée, galerie refusée faute de fichier, app + collection refusées ; route `/s/:space/all`, lien « Vues » ; capture `05`                           |
| C2  | réussi   | Calendrier commun (`Calendar.tsx`) ; captures `01` (jour, 00:00–24:00, ligne de l'heure), `02` (mois), `07` (semaine)                                                                          |
| C3  | réussi   | Capture `01` : « Club de lecture » de 18:30 à 20:00 ; capture `07` : événements Google marqués à part                                                                                          |
| C4  | réussi   | `time.test.tsx` (`keptBy`) ; `views.test.ts` : filtre gardé, modification de l'épingle seule sans perte du filtre (défaut trouvé par ce test et corrigé : `ViewPatch` sans valeurs par défaut) |
| C5  | réussi   | `time.test.tsx` (`moveValue`, `valueAt`) ; à l'écran : créneau → choix « Lectures » → fiche pré-remplie, entrée créée avec sa séance ; glissée de 08:00 à 09:00, durée gardée (capture `03`)   |
| C6  | réussi   | Captures `04` (« À faire » épinglée) et `06` (cochée de l'accueil, « Annuler » proposé) ; `views.test.ts` : annulation rend l'épingle                                                          |
| C7  | réussi   | Pastilles de sources sur l'agenda, mémoire locale par espace (captures `01`, `07`)                                                                                                             |
| C8  | réussi   | `HOURS`, `HourRow`, `CalendarView` (par mois) et les règles CSS `.wk`, `.ev`, `.agenda-wk`, `.agenda-list` retirés                                                                             |
| C9  | réussi   | `pnpm check` vert ; 176 tests ; clés FR et EN ; D-024                                                                                                                                          |
| G   | réussi   | « No use case in code. » ; la vue « À faire » des captures est une donnée créée à l'écran                                                                                                      |

Trouvé en route et corrigé : une entrée ajoutée depuis une colonne d'étape (Kanban) perdait son
étape, car la valeur de départ passait pour une valeur déjà enregistrée ; elle part maintenant comme
valeur à écrire (`seed`). Le glisser-déposer ne marche qu'à la souris (pas au doigt) ; au téléphone, on
change la date dans la fiche. Les routines dans l'agenda : spec 025.
