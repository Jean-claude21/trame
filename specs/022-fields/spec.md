# 022 · Champs : heure et fin, oui ou non, Markdown

Une collection doit pouvoir tenir un rendez-vous (une heure, une fin), une case à cocher et un texte
mis en forme, sans nouveau cas à part. Cette spec ajoute deux réglages au champ date, un genre
« case à cocher » et la lecture en Markdown des textes longs et des fichiers `.md` (D-023).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Un champ date peut être « avec l'heure » et « avec une fin ». Sa valeur se garde en texte ISO (`AAAA-MM-JJ`, `AAAA-MM-JJTHH:MM`, `début/fin`) ; la fiche la saisit et l'affiche (`18:30–20:00`) |
| C2  | Un genre « case à cocher » : saisi par une case, affiché oui ou non, gardé en booléen                                                                                                           |
| C3  | Refus clairs : une fin avant le début, une heure dans un champ sans heure, un texte dans une case à cocher                                                                                      |
| C4  | Les textes longs et les fichiers `.md` se lisent en Markdown (titres, listes, cases, tableaux, citations, code, liens) ; aucun HTML du texte n'est exécuté, aucun lien `javascript:`            |
| C5  | Les mêmes genres et réglages se proposent dans « Nouvelle app ou collection » et dans l'éditeur de structure                                                                                    |
| C6  | Les réglages d'un champ existant (heure, fin, échéance, texte long, choix) se changent depuis ses options, dans un Changement annulable, sans perdre les valeurs                                |
| C7  | L'assistant lit une case en oui ou non, et la carte lui dit la forme attendue de chaque date                                                                                                    |
| C8  | Routines, échéances et agenda continuent de comparer des jours quelle que soit la forme                                                                                                         |
| C9  | Tests sur vraie base ; `pnpm check` vert ; FR et EN ; décision D-023 ; captures                                                                                                                 |
| G   | Généricité : aucun usage nommé ; des réglages de champ, un genre, un rendu communs à toutes les collections                                                                                     |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                                                                  |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `fields.test.ts` (vraie base) : `2026-12-23T18:30/2026-12-23T20:00` gardé tel quel, un jour seul accepté ; `domain.test.ts` ; capture `02` : « 23/12/2026 18:30–20:00 » sur la fiche et dans le tableau                                 |
| C2  | réussi   | `fields.test.ts` : `done: true` gardé ; capture `02` : « Lu · oui »                                                                                                                                                                     |
| C3  | réussi   | `fields.test.ts` : les trois cas répondent 400 `value_bad_value`                                                                                                                                                                        |
| C4  | réussi   | `Markdown.test.tsx` : chaque bloc rendu, `<img onerror>` reste du texte, lien `javascript:` non suivi, fichier `.md` reconnu par nom ou type ; capture `02`. Fichier `.md` vu par test seulement, pas à l'écran                         |
| C5  | réussi   | `fieldDraft.tsx` partagé par les deux écrans ; capture `01`                                                                                                                                                                             |
| C6  | réussi   | Constat en cours de test : un champ créé ne pouvait plus changer de réglage. Ajouté : options du champ = nom + réglages (op `edit`). `fields.test.ts` C6 ; à l'écran, « avec une fin » ajouté à « Séance » puis appliqué (capture `01`) |
| C7  | réussi   | `features/connector/domain.test.ts`                                                                                                                                                                                                     |
| C8  | réussi   | Routines : `left(valeur, 10)` en SQL ; console : `dayOf`, `formatDate` et `daysUntil` coupent à 10 caractères ; suite complète verte                                                                                                    |
| C9  | réussi   | `pnpm check` vert ; 169 tests ; clés FR et EN ; D-023                                                                                                                                                                                   |
| G   | réussi   | « No use case in code. » (le mot « task » de la syntaxe Markdown a été renommé `tick`)                                                                                                                                                  |

L'agenda heure par heure (placer une séance de 18:30 à 20:00) est la spec 023.
