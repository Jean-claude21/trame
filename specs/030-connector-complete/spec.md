# 030 · Connecteur complet

> Branche `030-connector-complete`, tirée de `staging`. Décision D-031.

## Pourquoi

Une IA qui construit l'espace par le connecteur ne voyait des champs que la clé, le genre et le nom.
Elle ignorait les options d'un choix, la collection visée par un lien, la formule d'un champ calculé
et ses réglages d'affichage. Pour changer une collection, il fallait renvoyer la liste complète des
champs : une IA qui n'en voyait qu'une partie risquait d'effacer des réglages, ou un champ. Rien ne
disait où ranger une nouvelle collection, et un doublon refusé obligeait l'IA à chercher l'entrée,
puis à la modifier. Un programme sans IA ne savait pas comment se brancher.

## Critères (écrits avant le code)

| N°  | Critère                                               | Réussi si                                                                                                                                                                                                                                                                                        |
| --- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | La carte donne la définition complète de chaque champ | `find` montre, pour chaque champ, sa définition entière : options et couleurs d'un choix, collection visée par un lien (nom et id), formule, source et opération d'un agrégat, unique, long, heure, réglages d'affichage                                                                         |
| C2  | Changer une collection sans tout renvoyer             | `type.update` avec seulement `appId`, ou seulement `name`, garde tous les champs et réglages ; la description dit ce qu'on peut laisser de côté, et qu'une liste `fields` envoyée remplace la liste entière                                                                                      |
| C3  | La place d'une collection est dite                    | Les consignes et la description de `shape` disent : une nouvelle collection va dans l'app à laquelle elle appartient (`appId` ou `appOp`) ; seule, seulement si elle n'appartient à aucune ; `appId: null` la sort d'une app                                                                     |
| C4  | Créer ou mettre à jour sur un champ unique            | `entry.create` avec `match: <clé d'un champ texte unique>` met à jour l'entrée qui porte déjà cette valeur (sans tenir compte des majuscules ni des espaces autour), sinon la crée ; un seul Changement, annulable ; `match` sur un champ qui n'est pas unique est refusé avec une erreur claire |
| C5  | Un programme sait se brancher                         | `docs/API.md` montre comment un programme appelle Trame avec une clé, en HTTP simple (exemples `curl` de `find` et `remember`), et ce que renvoie une erreur                                                                                                                                     |
| C6  | Rien ne régresse                                      | Tous les tests passent ; `pnpm check` est vert                                                                                                                                                                                                                                                   |
| C7  | Générique                                             | Aucun usage dans le code ; les exemples de la spec et des tests sont faits de données                                                                                                                                                                                                            |

## Hors champ

Aucun écran ne change : la console envoie déjà la liste entière des champs.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                                                                                           |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `connector.test.ts` « spec 030 » : choix avec couleurs, lien avec `targetName`, unique, formule `computed`, unité et décimales, description ; `domain.test.ts` pour l'ordre fixe et les réglages par défaut omis |
| C2  | Réussi   | Même test : `type.update` avec seulement `appId`, puis seulement `name` ; formule et couleurs toujours là                                                                                                        |
| C3  | Réussi   | Test `initialize` : les consignes disent la place d'une collection et l'écriture avec `match` ; description de `shape`                                                                                           |
| C4  | Réussi   | Même test : la même empreinte écrite deux fois (majuscules et espaces différents) met à jour la première entrée, une seule entrée en tout ; `match` sur `title` refusé (`match_not_unique`)                      |
| C5  | Réussi   | `docs/API.md` : clé, adresse, `curl` de `find` et `remember` avec `match`, tableau des réponses                                                                                                                  |
| C6  | Réussi   | Suite complète et `pnpm check` (voir la PR)                                                                                                                                                                      |
| C7  | Réussi   | Aucun mot d'usage ajouté ; les tests emploient des collections inventées (Sources, Trouvailles)                                                                                                                  |
