# 039 · Accès : un seul nom, un seul circuit de relecture

Plan validé le 22/12/2026 (D-031) : R1, R6, une vue lisible par l'IA, les guides de routine.

## Pourquoi

Une IA branchée et un programme avec une clé font la même chose : lire et écrire à la place de la personne.
Trame les séparait en « IA » et « agents », avec des réglages différents. Le réveil d'agent supposait un
programme hébergé quelque part : les assistants ont leurs propres tâches planifiées, il ne sert plus.

Deux contrôles répondaient aussi à la même question (« ai-je validé ce que la machine a fait ? ») : le droit
« proposer » et la marque « à vérifier ». Un seul reste : l'accès écrit, la valeur est à vérifier, tout s'annule.

## Ce qui change

1. **Accès** remplace « IA et agents » : une liste, une fiche. Droits app par app (rien, lire, modifier), limite
   par jour, pause, derniers changements, pour une IA comme pour une clé.
2. **« À relire »** remplace « proposer » pour les valeurs : ce que l'accès écrit arrive « à vérifier ». Allumé
   d'office pour une nouvelle clé. L'accueil montre ce qui est à vérifier.
3. **Retirés** : réveil d'agent, adresse de réveil, action de routine « demander à un agent ».
4. **Guide** : créer la tâche planifiée dans ChatGPT ou Claude, avec le texte prêt à copier (une compétence, une
   vue à traiter).

Restent en attente d'un accord : les changements de structure d'une IA, et ce que propose un membre invité avec
le rôle « proposer ». C'est une question de rôle entre personnes, pas de relecture d'une machine.

## Critères

- **C1** Réglages › Accès montre dans une même liste les IA et les clés, avec la même fiche.
- **C2** La limite par jour refuse l'appel de trop, pour une IA comme pour une clé, en le disant.
- **C3** La pause arrête une IA comme une clé.
- **C4** Un accès « à relire » écrit tout de suite ; chaque valeur est « à vérifier », même s'il prétend qu'elle
  a été dite ; il ne peut pas la confirmer lui-même.
- **C5** « Proposer » n'existe plus dans les droits d'un accès ; une IA qui change la structure attend toujours.
- **C6** L'accueil montre les entrées à vérifier ; ouvrir, confirmer, elles en sortent.
- **C7** Le réveil a disparu du code, des tables, des écrans et du connecteur ; une routine qui s'en servait est
  gardée, en pause, avec ses mots.
- **C8** Les données existantes suivent : clés, droits, historique ; une ancienne clé marche encore ; un ancien
  réglage de clé s'annule encore.
- **C9** Une vue enregistrée se lit par une IA et par une clé, dans la limite de leurs droits.
- **C10** Le guide donne un texte exact à copier et les étapes réelles de ChatGPT et de Claude, sans promettre ce
  que leur aide ne dit pas.
- **C11** Constitution, documentation, landing, pages légales à jour ; français et anglais ; bureau et téléphone ;
  tout est vert.

## Grille d'usage

| Écran                    | Question de la personne                        | Ce que l'écran répond en premier                                    | Geste                                              |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------- |
| Réglages › Accès         | Qui peut lire ou écrire chez moi ?             | Une liste : logo, nom, état, ce qu'il peut faire, son usage du jour | Pause sur la ligne, « Régler »                     |
| Fiche d'un accès         | Jusqu'où ? Qu'a-t-il fait ?                    | Ses droits, puis relecture, limite, derniers changements            | Enregistrer ; déconnecter ou retirer la clé        |
| Accueil                  | Qu'est-ce qui m'attend ?                       | Les décisions, puis les entrées à vérifier avec les champs en cause | « Vérifier » ouvre la fiche sans quitter l'accueil |
| Guide de tâche planifiée | Comment faire travailler mon IA à heure fixe ? | Le texte prêt à copier, puis les étapes de l'assistant choisi       | Copier, ouvrir l'assistant                         |

Même grammaire qu'aujourd'hui (lignes, fiche latérale, segments) : aucun composant nouveau hors du guide.

## Rapport

Essai réel en local : une clé créée depuis l'écran a appelé le connecteur ; un second compte aux données inventées a
servi aux captures (ordinateur et téléphone, français et anglais, clair et sombre). La ligne « Claude » de ces
captures est une autorisation inscrite en base, pas une vraie connexion.

| N°  | Résultat         | Preuve                                                                                                                                   |
| --- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi           | `01-liste.jpg`, `02-fiche-ia.jpg`, `06-phone-sheet-en.jpg` : une liste, la même fiche                                                    |
| C2  | Réussi           | Limite réglée à 4, le cinquième appel refusé en vrai avec sa raison ; tests pour l'IA et la clé                                          |
| C3  | Réussi           | Pause depuis la liste, avec « Annuler » ; tests pour l'IA et la clé                                                                      |
| C4  | Réussi           | « Assurance auto » écrite par la clé : gardée tout de suite, chaque valeur « à vérifier » ; se confirmer soi-même est refusé (test)      |
| C5  | Réussi           | Droits : rien, lire, modifier ; une structure demandée par une IA attend toujours (test)                                                 |
| C6  | Réussi           | `04-phone-home-en.jpg` ; « Vérifier » ouvre la fiche sans quitter l'accueil, « Tout est juste » la retire de la liste (vu en vrai)       |
| C7  | Réussi           | Action, adresse, table et écrans supprimés ; ancienne routine gardée en pause avec ses mots (test sur l'ancien schéma)                   |
| C8  | Réussi           | `access.test.ts` : une base d'avant la 039 est remplie, migrée puis relue                                                                |
| C9  | Réussi           | Test : une vue enregistrée lue par une IA et par une clé, dans leurs droits                                                              |
| C10 | Réussi en partie | `03-guide.jpg` : texte et étapes selon l'aide officielle ; aucune tâche planifiée n'a été lancée depuis un vrai compte ChatGPT ou Claude |
| C11 | Réussi           | Constitution, documents, page publique (textes et captures refaits), confidentialité ; 287 tests et les six contrôles verts              |

Défauts trouvés à l'essai et corrigés : deux clés d'un espace pouvaient porter le même nom ; l'accueil disait « rien
n'attend » avec une entrée à vérifier ; une clé dont l'app avait été supprimée ne pouvait plus être mise en pause ni retirée.
