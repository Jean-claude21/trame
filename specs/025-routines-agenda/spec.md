# 025 · Routines à la minute, visibles dans l'agenda

« Les routines doivent pouvoir être programmées à l'horaire qu'on veut. » Une routine se règle à
l'heure et à la minute ; l'agenda montre ses passages à côté des dates des collections (D-026).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Une routine porte une heure et une minute (0 à 59) ; une minute hors bornes ou une heure non entière sont refusées                         |
| C2  | Le prochain réveil tombe à la minute choisie, dans le fuseau de la personne, y compris un fuseau à 45 minutes ; sans minute : l'heure pile |
| C3  | L'horloge dort jusqu'au prochain réveil (une heure au plus) et ne lit la base que lorsqu'une routine est due                               |
| C4  | La fiche « Nouvelle routine » choisit l'heure à la minute ; sa phrase et son « prochaine fois » le disent                                  |
| C5  | L'agenda montre les passages des routines : quotidiennes, hebdomadaires, et échéances aux jours qui comptent ; pas les routines en pause   |
| C6  | Source « Routines » masquable ; un passage n'affiche que son heure ; un clic ouvre Réglages › Routines                                     |
| C7  | Le connecteur lit et écrit la minute ; ses textes ne parlent plus d'heures pleines                                                         |
| C8  | Tests ; `pnpm check` vert ; FR et EN ; D-026 ; captures                                                                                    |
| G   | Généricité : le calcul des passages lit les genres de règle (jour, semaine, échéance sur un champ date), jamais un usage                   |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                              |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `routines.test.ts` (vraie base) : heure 7,5 → 400 ; minute 60 → 400                                                                                                                                 |
| C2  | réussi   | `domain.test.ts` : 07:45 à Paris le jour même puis le lendemain ; 00:05 à Katmandou (UTC+5:45) ; les tests à l'heure pile passent toujours ; serveur local : `nextRunAt` 06:45 UTC pour 07:45 Paris |
| C3  | réussi   | `startRoutineClock` : attente jusqu'au plus proche réveil, une heure au plus ; un réveil plus proche écrit ensuite replanifie l'attente (C6 C7 de `routines.test.ts`)                               |
| C4  | réussi   | À l'écran : « Chaque jour à 07:45, me rappeler « Prendre la vitamine D » », « Prochaine fois : lun. 21 déc., 07:45 »                                                                                |
| C5  | réussi   | `time.test.tsx` (`routineTimes`) : 7 passages quotidiens, le dimanche seul, échéance à J-7 et J-3 dans la semaine, rien en pause ; captures `01` et `02`                                            |
| C6  | réussi   | Puce « Routines » ; « 07:45 me rappeler… » sans heure de fin (défaut « 07:45–08:05 » vu à l'écran puis corrigé) ; clic → `/settings#routines`, section à l'écran                                    |
| C7  | réussi   | Description de `schedule` (`minute?`), consigne « an hour and a minute », lignes de routine en HH:MM                                                                                                |
| C8  | réussi   | 182 tests ; `pnpm check` vert ; clés FR et EN ; D-026                                                                                                                                               |
| G   | réussi   | « No use case in code. »                                                                                                                                                                            |

Écart avec REGLES §2 noté dans D-026 : chaque minute différente choisie par une personne est un réveil
de la base de plus. L'agenda calcule les passages sur l'horloge de l'appareil ; une routine réglée dans
un autre fuseau que celui de l'appareil y apparaît à son heure écrite, non convertie.
