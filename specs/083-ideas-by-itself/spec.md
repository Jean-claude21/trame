# 083 — Des propositions, d'elles-mêmes

Demandé le 26/12/2026 (correction 57) : une fois ses services reliés, Trame les lit aux heures choisies, propose, et prévient là où la
personne le veut. Rien à écrire, rien à régler de technique. Rien n'est propre à un service ni à un usage.

## Constats

- Un service qui en contient d'autres (un catalogue) n'a qu'un geste : lire et publier y ont le même droit. Une routine s'arrête donc à
  chaque lecture, et dire « toujours » permettrait aussi de publier.
- Une routine n'a qu'une heure par jour.
- Demander des propositions suppose de savoir qu'il faut une routine, et quoi y écrire. Aucune réponse n'est retenue.

## Analyse des écrans (mode « Operate », système de design inchangé)

| Question de la personne                  | Avant                          | Après                                                          |
| ---------------------------------------- | ------------------------------ | -------------------------------------------------------------- |
| J'ai relié un service, et maintenant ?   | Rien                           | Services : une ligne propose les propositions, un bouton       |
| Quand, d'après quoi, où ?                | Un formulaire de routine       | Réglages › Routines : un bloc, comme le message du matin       |
| Qu'est-ce que Trame me propose ?         | Un texte dans une conversation | Accueil : une ligne par idée, sa raison, sa preuve, son action |
| Que se passe-t-il si je dis oui ?        | Inconnu                        | L'action est écrite avant le oui                               |
| Je suis sur mon téléphone, en messagerie | Répondre créait une note       | Trois boutons sous chaque idée                                 |
| Ce qui compte pour moi ?                 | Écrire une compétence          | Une compétence déjà écrite, à adapter                          |

## Décisions

- **Lire part, agir attend**, même dans un catalogue : Trame demande au catalogue ce qu'est l'action contenue. Elle part seule si elle
  lit et ne coûte rien ; dans le doute, elle attend. « Toujours » ne vaut que pour l'action contenue acceptée.
- **Qui propose n'agit pas** : pendant ce travail, l'IA ne peut que lire, quels que soient les droits donnés.
- **Trois idées au plus**, chacune avec sa raison, sa preuve et son action. Rien d'utile : aucun message.
- **La réponse compte** : non ne revient pas, plus tard revient après sept jours, oui fait l'action écrite.
- Six idées sans réponse : Trame n'en ajoute plus.
- Les autres IA de la personne lisent, répondent et déposent des idées par le même chemin.

## Critères

| #   | Critère                                                                                                             | Preuve            |
| --- | ------------------------------------------------------------------------------------------------------------------- | ----------------- |
| E1  | Dans un catalogue, une action qui lit gratuitement part seule ; une action qui agit, coûte ou est inconnue attend   | test, vrai Treg   |
| E2  | « Toujours » sur une action contenue ne laisse passer qu'elle, et se retire                                         | test              |
| E3  | Pendant la recherche d'idées, aucun geste qui écrit ne part ni n'attend, même autorisé                              | test              |
| E4  | Une routine parle à plusieurs heures du jour ; une routine d'avant garde la sienne ; l'agenda les montre toutes     | test, capture     |
| E5  | Une seule routine de propositions par personne ; heures, services et canaux se changent sur son bloc                | test, capture     |
| E6  | Une idée a un titre, une raison, une preuve et une action ; trois au plus par passage ; rien d'utile, rien d'envoyé | test, vraie IA    |
| E7  | Une idée refusée ne revient pas, même redite autrement ; plus tard revient après sept jours                         | test, vraie IA    |
| E8  | Oui fait l'action, une seule fois ; l'action était visible avant                                                    | test, vraie IA    |
| E9  | Les idées arrivent par appareil, e-mail ou messagerie ; dans celle-ci, trois boutons répondent                      | test              |
| E10 | Le chat, l'appel et les autres IA lisent, répondent et déposent                                                     | test              |
| E11 | Un service relié sans propositions activées : l'écran Services les propose                                          | capture           |
| E12 | Français et anglais ; téléphone et ordinateur ; clavier                                                             | contrôle, capture |
| E13 | Le coût d'un passage est mesuré                                                                                     | mesure            |
