# 040 · Les écrans du chat suivent Trame

Demandé le 22/12/2026 : l'IA est la porte principale, ses écrans doivent être aussi justes que la console.

## Pourquoi

Les trois écrans du chat (013) n'ont pas bougé depuis leur création. Trame a gagné depuis des champs
calculés, des cases, des heures, des compétences, des copies : ces écrans les montrent mal ou pas du tout.

## Critères

- **C1** Un montant calculé (agrégat ou formule) s'affiche comme un montant ; un nombre, une date, un oui/non
  calculés aussi.
- **C2** Une case affiche « oui » ou « non » ; une date garde son heure et sa fin.
- **C3** Un lien affiche le nom des entrées liées, jamais un nom que cette porte n'a pas le droit de lire.
- **C4** Un nombre garde ses décimales, son unité et son pourcentage ; une valeur calculée le dit en mots.
- **C5** Chaque opération qui peut attendre une décision a un nom en français et en anglais. Un test le vérifie
  pour toutes, y compris celles qui viendront.
- **C6** Une vue en colonnes arrive rangée par étape, une vue calendrier par jour, avec les entrées sans date
  à la fin.
- **C7** La réponse texte reste complète, sans perte pour une IA sans écrans.
- **C8** Vérifié dans un vrai navigateur, clair et sombre, 390 px.
- **C9** Aucun usage dans le code : les écrans lisent la nature des champs.

## Rapport

| #   | Résultat | Preuve                                                                                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `connector.test.ts` « spec 040 » : agrégats montant, nombre, date et formule oui/non ; `02`                 |
| C2  | Réussi   | `01` : « 2 mars 2027 09:00 – 11:30 », « oui », « non » ; une case jamais cochée dit « non »                 |
| C3  | Réussi   | Test : le lien porte « Cuisine » ; les noms viennent des seules entrées que la porte peut lire              |
| C4  | Réussi   | `02` : « 33 % », « 12.5 m² », « computed » (avant : un nom technique)                                       |
| C5  | Réussi   | Test sur toutes les opérations du tuyau, en français et en anglais ; `03`                                   |
| C6  | Réussi   | Test et `01` : par étape, « Sans valeur » à la fin ; par jour, « Sans date » à la fin                       |
| C7  | Réussi   | Le texte des réponses n'a pas changé ; les tests d'avant passent                                            |
| C8  | Réussi   | `01` à `04`, vrai navigateur, 390 px sans débordement. L'hôte est le mien : aucun essai dans un vrai compte |
| C9  | Réussi   | `check:generic`                                                                                             |
