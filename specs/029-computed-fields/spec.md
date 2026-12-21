# 029 · Calculer et afficher : liens inverses, agrégats, formules, formats

Validé par l'auteur le 21/12/2026 (« Oui… Les formats d'affichage m'intéressent également pour la
flexibilité de manipulation et clarté à la vue »). Lot A de la proposition, plus les formats
d'affichage. Générique : rien ne connaît un domaine.

## Ce qui change

1. **Liens inverses.** La fiche d'une entrée montre les entrées qui pointent vers elle, groupées par
   collection et par champ lien. L'IA les reçoit aussi dans `show`.
2. **Agrégat** (nouvelle nature de champ). Il calcule sur des entrées liées : celles vers qui un lien
   de l'entrée pointe, ou celles qui pointent vers elle par un lien. Opérations : nombre, somme,
   moyenne, minimum, maximum. Sur un nombre, un montant ou une date (minimum et maximum seulement).
3. **Formule** (nouvelle nature de champ). Une valeur calculée à partir des champs de l'entrée, des
   agrégats compris. Opérations `+ - * /`, comparaisons, `et`/`ou`/`non` (`and`/`or`/`not`),
   fonctions `today()`, `days(a, b)`, `round(x, n)`, `min`, `max`, `abs`, `if(c, a, b)`,
   `empty(x)`. Le type du résultat se déduit : montant, nombre, date, oui/non, texte.
4. **Formats d'affichage** (n'altèrent jamais la valeur gardée) :
   - texte court : simple, e-mail, téléphone, adresse web (cliquables) ;
   - nombre : décimales, pourcentage, barre jusqu'à un maximum ;
   - montant : décimales, signe coloré (négatif, positif) ;
   - date : courte, longue, relative (« dans 3 jours ») ;
   - choix : une couleur par option ;
   - agrégat et formule : le format de la nature de leur résultat.

## Règles

- Une valeur calculée n'est **jamais gardée** : Trame la calcule à chaque lecture, au même endroit
  pour la console, l'IA et les agents. Elle est exacte (montants au centime, sans arrondi flottant).
- Écrire dans un champ calculé est refusé (`value_computed`), pour une personne comme pour une IA.
- Une formule fausse, un champ inconnu, une boucle entre formules, un agrégat sur un lien qui
  n'existe pas : refusés à l'enregistrement de la structure, avec le champ en cause.
- Un calcul impossible pour une entrée (champ vide, division par zéro, devises différentes) donne
  une valeur vide, jamais une erreur de page.
- L'export garde la définition des champs calculés ; les valeurs se recalculent.
- La provenance d'une valeur calculée est « calculé ».

## Analyse d'usage par écran (avant le code)

| Écran                       | Qui                    | Besoin                             | Réponse                                                                                                                                                   |
| --------------------------- | ---------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure, ajouter un champ | Karim (15 collections) | créer un total sans écrire de code | Agrégat : trois listes (quelles entrées, quelle opération, quel champ), la phrase lue en clair (« Somme de Montant des Mouvement liés par Compte »)       |
| Structure, formule          | Karim, Awa             | écrire sans connaître les clés     | un champ texte, et les champs de la collection en boutons qui s'insèrent ; l'erreur dite sous le champ, avant d'enregistrer (même analyse que le serveur) |
| Structure, format           | tous                   | régler l'affichage sans menu caché | les réglages de format sous la nature, comme les réglages actuels (cases, listes courtes)                                                                 |
| Tableau                     | Camille (téléphone)    | lire vite                          | valeurs calculées en chiffres tabulaires, barre et couleurs discrètes, rien qui élargit la colonne                                                        |
| Fiche                       | tous                   | savoir d'où vient un chiffre       | « calculé » sous la valeur, comme « déduit » ou « vérifié » ; « Liées ici » en bas, chaque entrée cliquable                                               |
| IA (MCP)                    | l'IA                   | ne pas recalculer à la main        | les valeurs calculées dans `find`, `show` et `count`, et `shape` qui sait créer ces champs                                                                |

## Critères (réussi / échoué)

| #   | Critère                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Une entrée qui reçoit des liens montre « Liées ici » avec ces entrées ; l'IA les voit dans `show`                                                                                                                    |
| C2  | Un agrégat « somme » sur des liens inverses donne la somme exacte au centime, et suit un ajout, une suppression, une annulation                                                                                      |
| C3  | Un agrégat sur un lien de l'entrée (sens direct) : nombre, moyenne, minimum, maximum justes, y compris sur des dates                                                                                                 |
| C4  | Une formule montant × nombre, une écart de dates avec `days`, un `if` : résultats justes ; un champ vide donne une valeur vide                                                                                       |
| C5  | Formule fausse, champ inconnu, boucle, agrégat sans lien : refusés à l'enregistrement, avec le champ                                                                                                                 |
| C6  | Écrire dans un champ calculé est refusé (console, IA, agent)                                                                                                                                                         |
| C7  | Les formats s'affichent dans le tableau et la fiche (e-mail, téléphone, web cliquables ; pourcentage, barre, décimales ; signe coloré ; date longue et relative ; couleurs des choix), sans changer la valeur gardée |
| C8  | L'IA crée un agrégat, une formule et un format avec `shape`, et lit les valeurs calculées dans `find`, `show`, `count`                                                                                               |
| C9  | Rien d'un domaine dans le code (`check-generic`), FR et EN pour chaque texte                                                                                                                                         |
| G   | `pnpm check` vert ; tests sur une vraie base ; captures ordinateur et téléphone                                                                                                                                      |

## Rapport (21/12/2026)

| #   | Résultat | Preuve                                                                                                                                            |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | réussi   | `features/entries/computed.test.ts` (linkedHere) ; `connector.test.ts` « spec 029 » (« Pointing here from ») ; capture 04                         |
| C2  | réussi   | `computed.test.ts` : 30,33 € puis 10,13 € après suppression, 30,33 € après annulation ; dans le navigateur 85 + 480 = 565,00 € (capture 03)       |
| C3  | réussi   | `computed.test.ts` : agrégat direct `max` du plafond du groupe, `max` de date relatif                                                             |
| C4  | réussi   | `packages/contracts/formula.test.ts` (montants × nombres, days, if, vide) ; « Reste » = 2 500 − 565 = +1 935,00 € (capture 04)                    |
| C5  | réussi   | `computed.test.ts` refus avec la clé `bad` ; `features/structure/rollup.test.ts` ; erreur en direct dans l'éditeur (capture 02)                   |
| C6  | réussi   | `computed.test.ts` (`value_computed`) ; connecteur : `remember` refusé ; la console ne propose plus ces champs dans le formulaire                 |
| C7  | réussi   | captures 03 à 07 : e-mail cliquable, couleurs d'état, budget sans centimes, date longue, montant signé vert                                       |
| C8  | réussi   | `connector.test.ts` « spec 029 » : `shape` crée agrégat et formule signée, `find` dit « computed: never write it », `show` et `count` (10,30 €)   |
| C9  | réussi   | `pnpm check` : « No use case in code. », « No hard-coded visible text. » ; capture 07 en anglais                                                  |
| G   | réussi   | `pnpm check` vert ; 39 fichiers, 197 tests sur PostgreSQL 17 ; captures ordinateur (01 à 04, 07) et téléphone (05, 06), sans débordement à 375 px |

Écarts assumés : le tableau garde sa règle des cinq colonnes saisies et ajoute au plus trois champs
calculés ; le choix des colonnes viendra avec le lot B. La « Nouvelle app » ne propose pas encore les
natures calculées, qui demandent des champs déjà enregistrés : on les ajoute dans la structure.
