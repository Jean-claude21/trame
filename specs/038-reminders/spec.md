# 038 · Rappels sur le téléphone

> Branche `038-reminders`, tirée de `037-templates`. Décision D-040.

## Pourquoi

Un rappel n'arrive que par e-mail, ou par Telegram si on l'a relié. Le troisième choix, « Dans mon chat »,
trompe : rien n'arrive. Le texte attend que la personne ouvre son IA et lui parle de Trame. Un rappel de
07:00 lu le lendemain n'est pas un rappel.

## Les notions

| Ce qu'on veut                                | Où ça vit                                                                      | Pourquoi pas une notion de plus               |
| -------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------- |
| Recevoir sur son téléphone ou son ordinateur | Un appareil de la personne, dans Réglages › Compte                             | Il appartient à la personne, pas à l'espace   |
| Dire où arrive un rappel                     | Le « Où » de la routine, qui existe déjà : e-mail, mes appareils, Telegram     | Un choix de plus dans la même liste           |
| Donner une compétence à suivre               | La routine « suivre une compétence », lue par l'IA à la prochaine conversation | Seule l'IA peut la suivre ; le libellé le dit |

## L'écran, par grille

| Question                      | Réponse                                                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Être prévenue là où elle est, à l'heure dite                                                                            |
| Où ?                          | Dans la routine, au moment où elle choisit « Où » ; la liste des appareils dans Compte                                  |
| Ce qui se voit d'abord        | Si cet appareil reçoit déjà ; sinon un seul bouton                                                                      |
| Erreur possible               | Notifications bloquées, iPhone sans l'app sur l'écran d'accueil, navigateur qui ne sait pas : chaque cas dit quoi faire |
| Vérifier                      | « Envoyer un essai »                                                                                                    |
| Annuler                       | « Ne plus recevoir ici » ; se déconnecter arrête aussi les rappels sur cet appareil                                     |
| Téléphone                     | L'écran principal de cette spec : une colonne, boutons de 44 px                                                         |

## Critères (écrits avant le code)

| N°  | Critère                              | Réussi si                                                                                                                      |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Un vrai rappel arrive                | Un vrai navigateur, par son vrai service d'envoi, affiche le texte du rappel                                                   |
| C2  | Activer                              | Un geste demande l'autorisation et enregistre l'appareil, nommé ; l'essai arrive                                               |
| C3  | Chaque empêchement se dit            | Bloqué, iPhone hors écran d'accueil, navigateur sans notifications : la marche à suivre, pas un échec muet                     |
| C4  | Toucher la notification              | Ouvre l'espace de la routine dans Trame                                                                                        |
| C5  | Un appareil qui n'existe plus        | Il est retiré tout seul ; la routine dit « aucun appareil » quand il n'en reste pas                                            |
| C6  | Arrêter                              | Retirer un appareil, ou se déconnecter, et plus rien n'y arrive                                                                |
| C7  | Privé                                | Le contenu est chiffré jusqu'à l'appareil ; un appareil n'est vu que de sa personne ; une adresse d'envoi inconnue est refusée |
| C8  | Un rappel n'attend plus dans le chat | « Dans mon chat » n'existe que pour une compétence, avec un libellé honnête ; les rappels qui y étaient partent par e-mail     |
| C9  | L'IA le sait                         | Le connecteur crée un rappel vers les appareils, et dit quand aucun n'est activé                                               |
| C10 | Installable                          | Trame s'ajoute à l'écran d'accueil avec son nom et son icône                                                                   |
| C11 | Honnête et sans régression           | Confidentialité à jour ; aucun réveil de la base en plus ; suite et contrôles verts ; français et anglais                      |

## Hors champ

Utiliser Trame sans connexion. Prévenir une personne nommée dans une entrée : aucune règle ne dit encore qui
prévenir ni quand. Agir depuis la notification (« fait », « plus tard »).

## Rapport

Essai réel : un Chrome jetable, un compte local jetable, le vrai service d'envoi de Chrome.

| N°  | Résultat | Preuve                                                                                                               |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Routine réglée à 04:57 : « Arroser les plantes » affiché à 04:57:01, envoyé par l'horloge du serveur                 |
| C2  | Réussi   | Un bouton, dans la routine (`01`) ou dans Compte (`02`) ; l'essai s'affiche en 0,3 s                                 |
| C3  | Réussi   | Bloqué (`05`), iPhone hors écran d'accueil (`04`), navigateur sans notifications : chacun sa phrase                  |
| C4  | Réussi   | Le toucher mène à l'espace de la routine (déclenché dans le service worker, avec la vraie notification)              |
| C5  | Réussi   | Vu en vrai : autorisation retirée, l'envoi suivant a retiré l'appareil ; test : « aucun appareil »                   |
| C6  | Réussi   | Déconnexion : l'abonnement du navigateur a disparu ; test : appareil retiré                                          |
| C7  | Réussi   | Chiffrement identique à l'exemple de la norme RFC 8291 ; test de cloisonnement en base ; adresses inventées refusées |
| C8  | Réussi   | « chat » refusé pour un rappel, en le disant ; migration des anciens vers l'e-mail                                   |
| C9  | Réussi   | `connector.test.ts` : rappel vers les appareils, avec l'avertissement quand aucun n'est activé                       |
| C10 | Réussi   | Chrome ne trouve aucune erreur d'installation ni de manifeste                                                        |
| C11 | Réussi   | Confidentialité complétée en français et en anglais ; aucun nouveau réveil ; suite et contrôles verts                |

Défaut trouvé et corrigé en route : une routine envoyée sur Telegram s'affichait « par e-mail » dans la liste.

Non vérifié : un vrai téléphone, en particulier un iPhone (écran et navigateur simulés seulement). À faire sur
staging, où l'adresse est en https.
