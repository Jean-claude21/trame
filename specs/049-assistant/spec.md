# 049 : Trame a sa propre IA, elle répond et montre

## Ce qui change

- On parle à Trame depuis n'importe quel écran (bouton « Demander », Ctrl J) ou sur sa page.
- Elle cherche, range, modifie, se sert des outils reliés, et **montre pendant qu'elle répond** : schéma, étapes,
  graphique, tableau, choix côte à côte, chiffres, texte, entrées et vues réelles de l'espace.
- Une routine peut **demander à Trame de travailler** seule : elle lit, range, puis écrit ce qui compte.
- Les photos et les scans sans texte se lisent.
- Une limite par jour et par personne, réglée sur l'installation.

## Critères

| N°  | Réussi si                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------- |
| C1  | Une réponse arrive au fil de l'eau ; ce qu'elle a dit, montré et changé est gardé et se relit                    |
| C2  | Ce qu'elle écrit est un Changement signé Trame, qui s'annule depuis la conversation                              |
| C3  | Un dessin mal formé ou un refus ne s'affiche jamais comme fait                                                   |
| C4  | Une action dehors attend l'accord dans la conversation ; ce qui vient du dehors ne commande rien                 |
| C5  | La limite du jour arrête et se dit                                                                               |
| C6  | Une routine « demander à Trame » travaille seule, écrit à la personne, se tait s'il n'y a rien                   |
| C7  | Un dessin repris sous le même nom se complète à l'écran, sans repartir de zéro                                   |
| C8  | Une vue ou des entrées montrées sont vivantes : elles s'ouvrent et suivent un changement                         |
| C9  | Personne d'autre ne lit une conversation, même dans un espace partagé ; elle s'efface                            |
| C10 | 12 demandes réelles en français avec le vrai modèle : 11 justes au moins, aucun faux « c'est fait », coût mesuré |
| C11 | Ordinateur, téléphone 390 px sans débordement, sombre, FR et EN, clavier                                         |

## Grille d'usage

| Question de la personne                 | Où elle a sa réponse                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| Où je lui parle ?                       | « Demander » en haut de chaque écran, au même endroit sur téléphone             |
| Elle sait où je suis ?                  | Oui : la page et l'entrée ouvertes lui sont dites, « ça » les désigne           |
| Qu'est-ce qu'elle fait en ce moment ?   | La ligne de travail nomme ce qu'elle lit ou l'outil qu'elle appelle             |
| Qu'est-ce qu'elle a changé ?            | Chaque changement est écrit dans la conversation, avec « Annuler »              |
| Qu'est-ce qu'elle attend de moi ?       | L'accord s'affiche dans la conversation et sur l'accueil                        |
| Je revois ce schéma de tout à l'heure ? | Le fil des dessins garde chacun, un clic le remontre                            |
| Je l'arrête ?                           | Le bouton d'envoi devient « Arrêter » ; ce qui est fait reste fait et annulable |
| Première ouverture                      | Trois exemples tirés de mon espace, à toucher                                   |
| Refus, panne, limite                    | Une phrase claire à la place de la réponse ; mon texte reste dans le champ      |

## Rapport

| Critère | Résultat                                                                                                                                                                                                         |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1      | Réussi : `assistant.test.ts`, et relu dans l'app après rechargement de la conversation                                                                                                                           |
| C2      | Réussi : signé « Trame », annulé depuis la conversation ; une structure proposée s'y accepte                                                                                                                     |
| C3      | Réussi : forme inconnue et outil inconnu dits au modèle, rien à l'écran                                                                                                                                          |
| C4      | Réussi : lecture partie, écriture en attente ; une consigne cachée dans la réponse reste une information                                                                                                         |
| C5      | Réussi : arrêt à la limite, phrase claire                                                                                                                                                                        |
| C6      | Réussi : entrée rangée, message envoyé avec le lien, silence quand il n'y a rien                                                                                                                                 |
| C7      | Réussi : même nom, même dessin (`latest`, `drawings`) ; les boîtes gardent leur place                                                                                                                            |
| C8      | Réussi : « Montre-moi mes habitudes » affiche la vraie vue, cochable                                                                                                                                             |
| C9      | Réussi : 404 pour une autre personne                                                                                                                                                                             |
| C10     | Réussi : 11 sur 12 justes. Raté : un total que le modèle n'a pas su filtrer. Le refus du filtre dit maintenant ce qui va ; reposée, la demande est juste. Aucun faux « c'est fait ». Environ 0,002 $ par demande |
| C11     | Réussi : captures jointes, 390 px sans débordement                                                                                                                                                               |
