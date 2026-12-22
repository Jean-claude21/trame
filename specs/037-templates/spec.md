# 037 · Modèles, personnes et routines qui écrivent

> Branche `037-templates`, tirée de `036-markdown-editor`. Décision D-039.

## Pourquoi

Ce qui revient se ressaisit : le même loyer chaque mois, la même fiche de départ pour chaque projet. Une
routine sait rappeler, pas écrire ; elle ne sait pas non plus « chaque mois ». Et dans un espace partagé,
aucun champ ne peut dire à qui revient une entrée : on tape un prénom, qui ne se filtre pas par « moi ».

## Les notions

| Ce qu'on veut             | Où ça vit                                                     | Pourquoi pas une notion de plus                  |
| ------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Un modèle                 | Un réglage de la collection : un nom et des valeurs de départ | Il n'a de sens que pour ses champs               |
| Une entrée qui revient    | Une routine dont l'action est « créer une entrée »            | Le « quand » existe déjà, il ne se réinvente pas |
| À qui revient une entrée  | Un champ « personne » : un membre de l'espace                 | Un lien, mais vers un membre                     |
| Repartir d'une collection | « Dupliquer » : les champs et les modèles, sans les entrées   | Une copie, pas un catalogue                      |

## L'écran, par grille

| Question                      | Réponse                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Ne plus retaper ; confier une création à l'horloge ; dire et retrouver ce qui revient à chacun                        |
| Où ?                          | Fiche : « En faire un modèle ». Ajout : « Partir de ». Structure : la liste des modèles. Routine : une action de plus |
| Ce qui se voit d'abord        | À l'ajout, les modèles de la collection, s'il y en a ; rien de plus sinon                                             |
| Dates et noms qui bougent     | « le jour même », « N jours après » ; `{mois}`, `{année}`, `{date}` dans un texte, avec un aperçu                     |
| Erreur possible               | Champ retiré après coup : le modèle l'oublie. Modèle supprimé : la routine échoue en le disant                        |
| Annuler                       | L'entrée créée par une routine est un Changement comme un autre                                                       |
| Téléphone                     | Mêmes gestes, une colonne                                                                                             |

## Critères (écrits avant le code)

| N°  | Critère                     | Réussi si                                                                                                                 |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | Faire un modèle             | Depuis une fiche ou la structure ; une valeur impossible est refusée en nommant le champ ; annulable                      |
| C2  | Partir d'un modèle          | L'ajout se remplit ; une valeur donnée l'emporte sur le modèle, le modèle sur la valeur de départ du champ                |
| C3  | Ce qui bouge                | Dates relatives et mots `{mois}` calculés au jour de la personne, dans sa langue                                          |
| C4  | Le modèle suit la structure | Un champ ou une option retiré disparaît des modèles, sans bloquer la structure                                            |
| C5  | Dupliquer une collection    | Champs, modèles et liens vers elle-même copiés ; aucune entrée ; annulable                                                |
| C6  | Champ personne              | Seulement des membres ; un ou plusieurs ; « moi » et une adresse e-mail acceptés ; l'ancien membre reste lisible          |
| C7  | Retrouver par personne      | Filtrer (dont « moi », selon qui regarde), trier, grouper, exporter avec les noms                                         |
| C8  | Chaque mois                 | Jour choisi, dernier jour quand le mois est plus court ; certains mois seulement (chaque année, chaque trimestre)         |
| C9  | La routine crée             | À l'heure dite, l'entrée existe une fois, marquée « routine », annulable ; un échec se lit sur la routine et ne crée rien |
| C10 | L'IA le sait                | Le connecteur lit et écrit modèles, personnes, routines mensuelles et « créer une entrée »                                |
| C11 | Générique, sans régression  | Aucun cas d'usage dans le code ; suite et contrôles verts ; français et anglais                                           |

## Hors champ

Un catalogue de modèles à partager entre espaces : ce sont les Packs, à rediscuter. Une entrée par échéance
trouvée. Prévenir la personne désignée : les rappels au téléphone sont la spec 038.

## Rapport

| N°  | Résultat | Preuve                                                                                                                                            |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Depuis une fiche (`02`), la date devient « 13 jours après » ; « Annuler » retire le modèle ; test : valeur refusée en nommant le champ            |
| C2  | Réussi   | « Partir de » remplit l'ajout (`01`) ; test : valeur donnée, puis modèle, puis valeur de départ                                                   |
| C3  | Réussi   | « Abonnement décembre 2026 », à rendre cinq jours après ; `template.test.ts` en français et en anglais                                            |
| C4  | Réussi   | Test sur base : champ et option retirés, le modèle les oublie                                                                                     |
| C5  | Réussi   | « Frais (copie) » : 5 champs, 1 modèle, 0 entrée (`03`) ; test : lien vers elle-même, annulation                                                  |
| C6  | Réussi   | Test sur base : un ou plusieurs, « moi », e-mail, non-membre refusé, ancien membre lisible                                                        |
| C7  | Réussi   | Groupes et sommes (`04`), filtre « Moi » (`05`), export CSV avec les noms                                                                         |
| C8  | Réussi   | « Le 31 de chaque mois » : prochaine fois le 31/12 (`06`) ; mars et septembre seulement (`08`) ; test du dernier jour                             |
| C9  | Réussi   | « Essayer maintenant » crée l'entrée, l'historique dit « par une routine » avec « Annuler » (`07`) ; test : une seule fois, échec sans rien créer |
| C10 | Réussi   | `connector.test.ts` : modèle, personne par e-mail, copie, routine mensuelle, membres nommés dans la carte                                         |
| C11 | Réussi   | Suite complète et contrôles verts ; français et anglais ; 375 px sans débordement (`08`)                                                          |

Défauts trouvés et corrigés en route :

1. Modifier une entrée sans toucher à son montant était refusé : le montant partait en
   « [object Object] ». Ce défaut existait avant cette spec. Un test le garde.
2. L'historique disait le nom de la personne au lieu de « Toi » dès qu'elle avait donné un nom.
3. L'IA pouvait écrire une personne sans savoir qui est membre : la carte nomme maintenant les membres,
   seulement quand une collection a un champ personne, et sans leur e-mail.
4. « Dupliquer » était décrit à l'IA mais refusé par le connecteur : l'opération manquait à sa liste.

Non vérifié : une routine qui se déclenche à son heure réelle (« Essayer maintenant » et le test avancent
l'horloge), et un vrai téléphone (écran simulé seulement).
