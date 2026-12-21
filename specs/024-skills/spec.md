# 024 · Compétences, la dixième notion

« Lorsque je veux un bilan, c'est la compétence qui définit comment le bilan est structuré. » Une
compétence dit en Markdown comment faire une chose ; routines, agents et toute IA la suivent ; elle
entre et sort au format SKILL.md. Le « brief » écrit dans le code disparaît (D-025).

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une compétence (nom, quand s'en servir, Markdown) s'écrit par le Changement unique ; nom vide ou compétence inconnue refusés                              |
| C2  | Créer, modifier, supprimer une compétence s'annule depuis l'historique ; la modification ne touche que ce qu'elle nomme                                   |
| C3  | Toute IA la trouve et la lit par le connecteur : la carte la liste, l'outil `skill` donne son texte (par id ou par nom) ; `shape` l'écrit                 |
| C4  | Une routine peut suivre une compétence : à l'heure dite, l'IA de la personne reçoit dans son chat de quoi la lire et la suivre ; par e-mail, c'est refusé |
| C5  | Un agent réveillé par une routine reçoit la compétence avec les mots (lue au moment du réveil)                                                            |
| C6  | Page « Compétences » : liste, lecture en Markdown, écriture avec aperçu, import et export SKILL.md ; lisible avec une fiche ouverte et au téléphone       |
| C7  | Le « brief » disparaît du code, des écrans, du connecteur et de la landing ; la base n'accepte que rappeler, compétence, agent                            |
| C8  | Tests sur vraie base ; `pnpm check` vert ; FR et EN ; D-025 ; captures                                                                                    |
| G   | Généricité : la dette « brief » quitte `generic-debts.json`, qui devient vide                                                                             |

## Rapport, critère par critère

| #   | Résultat | Preuve                                                                                                                                                                                                                                   |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `skills.test.ts` (vraie base) : création lue dans la structure ; nom vide → 400, compétence inconnue → 404                                                                                                                               |
| C2  | réussi   | `skills.test.ts` : modification du seul texte puis annulation ; suppression puis remise avec le même id ; annulation de la création                                                                                                      |
| C3  | réussi   | `connector.test.ts` : `skill` vide, `shape` propose, `decide` applique, la carte la liste, lecture par nom sans casse, nom inconnu refusé                                                                                                |
| C4  | réussi   | `routines.test.ts` : par e-mail → 400 `skill_needs_assistant` ; routine proposée par Pia, acceptée, son chat reçoit « Time for the skill “Point de la semaine” (skill …) » ; capture `03`                                                |
| C5  | réussi   | Colonne `agent_wakes.skill_id` ; `readWake` rend la compétence telle qu'elle est au réveil ; le réveil d'agent existant passe (`agents.test.ts`)                                                                                         |
| C6  | réussi   | Captures `01` (écriture et aperçu), `02` (enregistrée, relue, « Annuler »), `04` (SKILL.md écrit ailleurs importé : description sur deux lignes lue) ; export vérifié : fichier `ranger-les-recus.SKILL.md` avec `name` et `description` |
| C7  | réussi   | Plus aucun « brief » hors des tests et migrations ; migration `0003_known_actions.sql` (contrainte) ; landing : la routine du matin suit une compétence                                                                                  |
| C8  | réussi   | 180 tests ; `pnpm check` vert ; clés FR et EN ; D-025                                                                                                                                                                                    |
| G   | réussi   | « No use case in code. » ; `scripts/generic-debts.json` vaut `{}`                                                                                                                                                                        |

Trouvé en route et corrigé : avec la fiche de routine ouverte, la colonne de lecture se réduisait à
quelques pixels ; la page passe maintenant sur une colonne quand la place manque. Au téléphone, la
page est atteinte depuis « Collections » (comme Vues et Fichiers). Le format SKILL.md suit l'en-tête
commun (`name`, `description`) ; les autres clés d'un fichier importé (`license`…) ne sont pas
gardées.
