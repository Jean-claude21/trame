# 081 — Tout Trame en parlant

Demandé le 26/12/2026 : « à partir de ces outils-là, on doit pouvoir tout faire ». Une personne doit pouvoir vivre dans Trame sans
presque jamais ouvrir la console : par le chat, par l'appel, ou par son IA à elle (le connecteur).

## Constats

- Aucune des trois portes ne voit l'agenda extérieur, l'historique d'un espace, les fiches supprimées ni les anciennes conversations.
- Aucune ne sait annuler, créer un espace, inviter, lancer une routine, remplacer un fichier, changer un réglage.
- Le connecteur n'atteint pas les outils reliés.
- Rien n'empêche qu'une prochaine fonction soit oubliée de la même façon.

## Décisions

- **Un seul mécanisme** : un catalogue nomme chaque action et la route de la console qui la fait. L'IA passe par cette route, au nom de
  la personne : mêmes contrôles, mêmes rôles, aucune règle écrite deux fois.
- Deux outils nouveaux, les mêmes pour les trois portes : `manage` (voir et faire) et `confirm` (le oui de la personne).
- **Ce qui est définitif, ce qui part vers quelqu'un et ce qui ouvre une porte attend un oui.** Trame dit ce qui va se passer et rend
  un code ; `confirm` ne l'accepte qu'après, jamais dans le même élan. Dans le chat de Trame, il faut un nouveau message de la personne.
- **Ce qui demande la main de la personne reçoit son lien exact** : mot de passe, paiement, accord chez un service, clé secrète, droits
  d'une IA, suppression du compte.
- Une IA limitée (lecture seule, ou certaines apps) le reste. Une clé de programme n'a ni `manage` ni `confirm`.
- Les outils reliés s'ouvrent au connecteur, avec une case par IA pour les couper.
- **Un contrôle refuse toute route et toute opération qui n'est ni donnée aux IA, ni réservée avec sa raison.**

## Critères

| #   | Critère                                                                                                                      | Preuve            |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| E1  | « Qu'est-ce que j'ai demain ? » donne aussi les événements de l'agenda relié, répétés compris, par les trois portes          | test, vraie IA    |
| E2  | Une période libre (du … au …) se lit, agenda compris, même longue                                                            | test              |
| E3  | L'historique d'un espace se lit et une modification s'annule                                                                 | test, vraie IA    |
| E4  | Les fiches supprimées se listent et reviennent                                                                               | test              |
| E5  | Les anciennes conversations se cherchent, se relisent, se renomment, s'effacent après un oui                                 | test              |
| E6  | Une recherche couvre tous les espaces ; au-delà de la première page, la suite se lit ; un long fichier se lit jusqu'au bout  | test              |
| E7  | L'état des branchements, du forfait, des membres et des invitations se lit                                                   | test              |
| E8  | Un événement d'agenda se crée, se change, et s'efface après un oui                                                           | test              |
| E9  | Un espace se crée, se renomme ; inviter, retirer quelqu'un ou supprimer un espace attend un oui                              | test, vraie IA    |
| E10 | Un fichier se remplace et se retire ; une routine se lance ; un réglage courant se change                                    | test              |
| E11 | Le connecteur liste et appelle les outils reliés ; ce qui écrit attend le oui ; la case par IA le coupe                      | test              |
| E12 | Aucun oui n'est accepté dans le même élan, ni d'une autre personne, ni deux fois, ni passé dix minutes                       | test              |
| E13 | Lecture seule : rien ne s'écrit. IA limitée à des apps, clé de programme : `manage` se refuse. Routine seule : lecture seule | test              |
| E14 | Ce qui demande la main de la personne rend une adresse exacte ; aucun secret ne sort                                         | test              |
| E15 | Le contrôle échoue si une route ou une opération nouvelle n'est ni donnée, ni réservée                                       | test              |
| E16 | Générique : aucun cas d'usage dans le code                                                                                   | contrôle existant |
