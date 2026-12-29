# 050 : l'agenda dans les deux sens

## Ce qui change

- Dans Réglages › Services, sous Google Agenda : « Synchroniser une collection ». Ses fiches datées à venir deviennent des
  événements Google, et le restent : déplacées, renommées ou supprimées d'un côté, elles suivent de l'autre.
- Au choix, les événements Google de la personne entrent aussi dans la collection.
- Les retours de consentement (Drive et agenda) n'acceptent plus que la personne qui est partie.

## Critères

| N°  | Réussi si                                                                                             | Preuve                                                |
| --- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| S1  | Refusé sans agenda branché, sans autorisation d'écrire, sans date, ou sans le droit de modifier       | `sync.test.ts` S1                                     |
| S2  | Les fiches à venir partent, les événements entrent si demandé, une seule fois, même relancé           | S2                                                    |
| S3  | Déplacé d'un côté, déplacé de l'autre ; ce qui vient de Google s'annule ; rien n'est montré deux fois | S3                                                    |
| S4  | Supprimé d'un côté : la fiche née ici reste sans date, la fiche venue de Google part                  | S4                                                    |
| S5  | Google frappe à la porte : seul le bon sceau déclenche ; la synchronisation d'une personne est à elle | S5                                                    |
| S6  | Arrêter n'efface rien, ni ici ni chez Google                                                          | S6                                                    |
| S7  | Heures, journées entières, durées et fuseaux aller et retour sans bouger                              | `sync.test.ts`, adaptateur                            |
| S8  | Rien ne tient la base éveillée : aucune interrogation régulière                                       | code : porte, écriture, ouverture                     |
| S9  | Écran clair, sombre, 390 px, FR et EN                                                                 | `captures/`                                           |
| S10 | Avec un vrai compte Google                                                                            | à faire : demande l'accord de la personne chez Google |

## Grille d'usage

| Question de la personne                | Où elle a sa réponse                                            |
| -------------------------------------- | --------------------------------------------------------------- |
| Est-ce que ça touche tout mon agenda ? | Non : seulement les collections choisies, dit avant de brancher |
| C'est à jour ?                         | « À jour à 14:05 » sur chaque ligne                             |
| Pourquoi ça ne suit plus ?             | La raison est écrite sur la ligne, avec quoi faire              |
| Qui verra mes événements ?             | Dit avant de lancer, dans un espace partagé                     |
| Et si j'arrête ?                       | Rien n'est effacé, dit au moment où on arrête                   |
