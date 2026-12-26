# 078 — Prêt pour de vraies personnes

Points 45 à 48, validés le 25/12/2026.

## Décisions

- L'accueil d'un nouveau compte commence par parler à Trame, plus par relier un assistant : c'est ce qui montre à quoi il sert. Rien
  n'est retiré ; un rappel devient une étape. Après la première app, l'accueil garde ce qui reste des trois premiers pas, jusqu'à ce
  qu'ils soient faits ou mis de côté.
- La part de l'IA écrite du jour se lit dans Forfait et se dit dans la conversation avant la fin, en pourcentage, jamais en argent.
- Une panne écrit à l'exploitant : ce qui a cassé et combien de fois, jamais ce que quelqu'un a dit ou rangé.
- Un serveur arrêté ne peut rien écrire : une vérification extérieure, à l'heure pile, interroge `/health` (jamais la base).

## Critères

| #   | Critère                                                                                                      | Preuve         |
| --- | ------------------------------------------------------------------------------------------------------------ | -------------- |
| P1  | Un compte neuf voit dans l'ordre : dire une chose, créer une app, un rappel, relier son assistant, Telegram  | capture        |
| P2  | Un exemple s'écrit dans la conversation, prêt à changer, sans partir tout seul                               | essai          |
| P3  | Après la première app, il reste « Premiers pas » avec ce qui est fait ; on peut le fermer                    | capture, essai |
| P4  | L'administration dit en combien de temps chaque personne a fait ces trois pas, sans rien montrer du contenu  | test, capture  |
| L1  | Forfait dit la part de l'IA écrite du jour, avec ou sans vente                                               | capture        |
| L2  | À partir de 80 %, la conversation le dit ; à 100 %, elle dit que cela revient demain                         | capture        |
| A1  | Une erreur écrit une fois à chaque exploitant ; répétée dans l'heure, elle n'écrit pas ; ensuite elle compte | test           |
| A2  | Au plus dix messages par jour ; un envoi qui échoue n'en provoque pas un autre                               | test           |
| A3  | Le message ne contient ni le texte de l'erreur, ni donnée d'une personne                                     | test           |
| A4  | Le serveur qui ne répond plus fait échouer une vérification horaire, dont GitHub prévient le propriétaire    | fichier, essai |
| R1  | La base se restaure à une heure passée, avec les mêmes tables et protections, et Trame démarre dessus        | essai daté     |
