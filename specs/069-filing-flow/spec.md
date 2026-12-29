# 069 : garder, comprendre, choisir, compléter, dire

## Ce qui change

- Un seul flux de rangement, le même au texte, à la voix, au rangement quotidien et par l'assistant de la personne : rien
  n'est perdu, une seule question, et seulement si la réponse change quelque chose.
- Quand rien ne convient, Trame le dit et propose un champ, une collection ou une app. **Un seul « oui »** crée la
  structure, y range ce qui l'a demandée et programme son rappel.
- Une date qui compte (fin, expiration, échéance, rendez-vous) reçoit son rappel sans qu'on le demande.
- Six compétences de base, livrées avec Trame, lues au besoin par toutes les IA et adaptables par la personne.
- L'essentiel est aussi dans les réponses des outils : une IA qui ne lit pas les consignes le reçoit quand même.

## Critères

| N°  | Réussi si                                                                                                                                                               | Preuve                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| F1  | Une proposition de structure peut ranger des fiches et programmer un rappel ; un « oui » fait tout, un « annuler » défait tout                                          | test                         |
| F2  | Refusée, rien n'est créé et la note est toujours là                                                                                                                     | test                         |
| F3  | Après une écriture, l'IA apprend quelles dates à venir n'ont pas de rappel, et lesquelles en ont déjà un                                                                | test                         |
| F4  | Après une écriture, l'IA apprend les liens laissés vides dont un calcul dépend, avec les choix possibles                                                                | test                         |
| F5  | Un rappel sans canal dit part là où la personne le recevra : ses appareils, sinon l'e-mail                                                                              | test                         |
| F6  | Les six compétences sont listées et lues sans être créées ; celle de l'espace qui porte le même nom gagne                                                               | test                         |
| F7  | Le rangement quotidien propose une solution pour ce qui reste, une fois, et ne la répète pas                                                                            | test                         |
| F8  | « Range toutes mes notes » : toutes traitées, une seule proposition pour l'ensemble                                                                                     | essai réel                   |
| F9  | Une note seule sans collection : gardée, dite, une proposition ; un passeport fictif : fiche et rappel, même sans Drive                                                 | essai réel                   |
| F10 | Générique : aucun métier ni sujet dans le code                                                                                                                          | `check:generic`              |
| F11 | Compétences de base visibles et adaptables, clair, sombre, 390 px, FR et EN                                                                                             | captures                     |
| F12 | Des fiches neuves d'une même proposition se lient par leur titre ; une proposition qui perdrait les mots si on dit non, ou qui tait une date à venir, est rendue à l'IA | test                         |
| F13 | 32 phrases réelles, résultats écrits avant : toutes justes avec la vraie IA                                                                                             | essai réel (`scripts/trial`) |
