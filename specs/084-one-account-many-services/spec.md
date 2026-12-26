# 084 — Un compte, plusieurs services

Demandé le 26/12/2026 (corrections 58 et 59) : tout ce qu'une personne utilise chaque jour chez le même fournisseur, relié en une fois ;
une réunion préparée en une phrase, avec ses invités et son lien vidéo ; un refus qui dit sa vraie raison.

## Constats

- Un refus parle d'une clé même quand il n'y en a pas, et les mots du service sont perdus.
- Relier cinq services du même compte demanderait cinq accords.
- Un événement écrit par Trame n'a ni invité, ni lien vidéo, ni lieu ; ceux qu'il lit non plus.
- Un document ne s'ouvre que par son identifiant : il faut aussi pouvoir le chercher par son nom.

## Analyse des écrans (mode « Operate », système de design inchangé)

| Question de la personne          | Avant                              | Après                                                          |
| -------------------------------- | ---------------------------------- | -------------------------------------------------------------- |
| Comment relier tout mon compte ? | Une ligne et un accord par service | Un bloc « Google », les services cochés, un seul « Connecter » |
| Pourquoi ça ne marche pas ?      | « vérifie la clé »                 | La raison, ce qu'il faut faire, et les mots du service         |
| Où est le lien de ma réunion ?   | Ouvrir l'agenda d'origine          | « Rejoindre » dans la fiche de l'événement                     |
| Qui vient ?                      | Invisible                          | Les invités et leur réponse                                    |

## Décisions

- **Un seul accord** pour les services cochés ; chacun garde ses droits, se règle et se retire à part.
- Un service dont l'accord a été décoché chez le fournisseur le dit, sans gêner les autres.
- **Inviter, c'est écrire à quelqu'un** : cela attend toujours le oui, comme déplacer ou annuler une réunion qui a des invités.
- Une adresse d'invité n'est jamais devinée : elle vient de la personne, de ses contacts ou de ses fiches.
- Les services passent par les adresses MCP officielles du fournisseur. Les réunions passent par l'agenda déjà relié.

## Critères

| #   | Critère                                                                                                                    | Preuve         |
| --- | -------------------------------------------------------------------------------------------------------------------------- | -------------- |
| G1  | Un service non activé chez le fournisseur est dit comme tel, avec ses mots ; une clé n'est citée que s'il y en a une       | test, écran    |
| G2  | Plusieurs services du même compte se relient en un accord ; chacun marche et se renouvelle seul                            | test           |
| G3  | Un accord décoché ne touche que le service concerné, qui dit quoi faire                                                    | test           |
| G4  | Un événement se crée avec invités, lieu, note et lien vidéo ; le lien revient dans la réponse                              | test           |
| G5  | Avec des invités, créer, déplacer ou supprimer attend le oui, puis les invités sont prévenus ; sans invité, rien ne change | test, vraie IA |
| G6  | Changer les invités garde la réponse de ceux qui restent                                                                   | test           |
| G7  | L'agenda lu par l'IA et à l'écran montre invités, lieu et lien                                                             | test, écran    |
| G8  | « Prévois une réunion avec Paul demain à 15 h, avec un lien vidéo » trouve l'adresse dans les contacts, puis demande       | vraie IA       |
| G9  | Deux personnes du même nom : l'IA demande laquelle                                                                         | vraie IA       |
| G10 | Le chat, l'appel et le MCP font tout cela                                                                                  | test, contrôle |
| G11 | Le bloc et la fiche tiennent au téléphone, en français et en anglais                                                       | captures       |
