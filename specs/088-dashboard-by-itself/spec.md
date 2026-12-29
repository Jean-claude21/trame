# 088 — Un tableau de bord qui se propose et se change en deux gestes

Demandé le 29/12/2026 (correction 74) : un tableau de bord dynamique, composé à partir de ce que la personne a, où l'on
change vite de collection, et que l'assistant sait aussi composer.

## Constats

- Le tableau de bord existe (spec 042), mais une carte n'est qu'une vue déjà enregistrée : il faut d'abord créer la vue,
  puis la choisir dans une liste déroulante, sans la voir.
- Rien n'est proposé : trois blocs fixes, les mêmes pour toutes les apps.
- Changer la collection d'une carte oblige à refaire la carte.
- Aucune période commune.

## Analyse de l'écran (mode « Operate », système de design inchangé)

| Question de la personne                        | Réponse à l'écran                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------- |
| Par où commencer ?                             | « Proposer un tableau de bord » : il apparaît, rempli, avant d'être gardé |
| Et si ça ne me plaît pas ?                     | « Annuler » rend l'écran d'avant ; rien n'est gardé avant « Enregistrer » |
| Et si je veux la même carte pour autre chose ? | La collection se change sur la carte                                      |
| Que puis-je ajouter ?                          | Un catalogue : chaque carte y est dessinée avec mes données               |
| Et sur trois mois ?                            | Une période en haut, pour toutes les cartes                               |
| Et au téléphone ?                              | Une carte par ligne ; les flèches remplacent le glisser                   |

## Décisions

- **Une carte porte ses réglages** (`chart` ou `list`) ; une vue enregistrée reste possible. Rien à créer d'abord.
- **La proposition suit des règles lues dans les champs, sans IA** : gratuite, immédiate, la même pour tous. Une carte
  n'est proposée que si les données ont quelque chose à y montrer.
- **Changer de collection garde le sens** : même champ, sinon même nom, sinon même sorte ; à défaut, le bon départ.
- **La période** filtre ce qui a une date ; un objectif et une grille de jours gardent la leur, ce qui vient ne change pas.
- Les IA écrivent les mêmes cartes, avec les mêmes contrôles, et lisent les mêmes chiffres.

## Critères

| #   | Critère                                                                                                    | Preuve      |
| --- | ---------------------------------------------------------------------------------------------------------- | ----------- |
| T1  | Proposer compose des cartes à partir des champs et des données, sans IA, en moins d'une seconde            | test, écran |
| T2  | Une carte sans rien à montrer n'est pas proposée ; sans aucune donnée, les champs suffisent                | test        |
| T3  | Rien n'est gardé avant « Enregistrer » ; « Annuler » rend l'écran d'avant ; l'historique annule            | écran       |
| T4  | La collection se change sur la carte ; les champs suivent, et une carte impossible n'est jamais cassée     | test, écran |
| T5  | Le catalogue montre chaque carte avec les vraies données, se cherche, se filtre, et dit ce qui est déjà là | écran       |
| T6  | Glisser, monter, descendre, élargir, dupliquer, renommer, régler, retirer                                  | écran       |
| T7  | La période s'applique à toutes les cartes datées, avec la comparaison à la période d'avant                 | test, écran |
| T8  | Un tableau de bord d'avant reste le même                                                                   | test        |
| T9  | Un champ ou une collection supprimés ne cassent ni l'écran ni l'enregistrement                             | test        |
| T10 | Le chat, l'appel et le MCP composent, changent et lisent ces cartes ; vraie IA dans le chat                | test, essai |
| T11 | Partagé, une carte qui lit un champ caché n'apparaît pas                                                   | test        |
| T12 | Un tableau, un graphique et l'IA donnent le même chiffre                                                   | test        |
| T13 | Téléphone et ordinateur, français et anglais, clavier : rien ne déborde                                    | captures    |
| T14 | Aucun cas d'usage dans le code                                                                             | contrôle    |
