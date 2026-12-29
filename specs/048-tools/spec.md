# 048 · Les outils reliés

Demandé le 23/12/2026 (D-049).

## Ce qui change

Une personne relie ses autres outils à Trame : une adresse MCP (Gmail, Notion, Todoist, le catalogue Treg ou
n'importe laquelle), ou l'API d'un service qui n'en a pas. Trame lit ce que l'outil sait faire et demande un droit par
geste : oui, me demander, non. Tout passe par une seule porte : droit, clé scellée, valeurs imposées, historique.

Un outil appartient à la personne, pas à l'espace : dans un espace partagé, personne d'autre ne le voit ni ne s'en sert.

## Critères

- **C1** Une adresse MCP s'ajoute sans compte, avec une clé, ou en se connectant chez le service ; ses gestes
  s'affichent avec leurs vrais noms.
- **C2** Un geste qui lit part tout de suite ; un geste qui écrit attend l'accord ; un geste refusé ne part jamais.
- **C3** L'accord se donne depuis l'accueil ; « Toujours » vaut pour les fois suivantes ; un refus ne fait rien.
- **C4** Une valeur imposée (prix maximum, compte) gagne toujours sur ce qui est demandé.
- **C5** Une API sans MCP se relie par son adresse ; aucun appel ne peut sortir de cette adresse.
- **C6** Une adresse interne, en clair (http) ou qui change de cible est refusée ; la clé n'est jamais renvoyée ni
  écrite dans le journal.
- **C7** Une connexion revenue sur le compte d'une autre personne est refusée ; un accès expiré se renouvelle seul,
  sinon l'outil dit « à reconnecter ».
- **C8** L'historique dit quel outil, quel geste, qui l'a demandé, quand, et comment cela s'est passé.
- **C9** Essai réel : Treg avec sa clé, et la page de connexion de Notion et de Todoist atteinte.
- **C10** Français et anglais, 390 px, cibles de 44 px, sombre ; vrais logos.

## Grille d'usage

| Question de la personne      | Ce que l'écran répond en premier           | Geste                       |
| ---------------------------- | ------------------------------------------ | --------------------------- |
| Qu'est-ce qui est relié ?    | La liste, avec l'état de chaque outil      | Lire                        |
| Que peut-il faire sans moi ? | « Lit seul » / « Demande avant » par geste | Changer un droit            |
| Que veut-il envoyer ?        | Le geste, l'outil et ce qui partira        | Accepter, toujours, refuser |
| Il ne marche plus            | La raison, et « Reconnecter »              | Un clic                     |

## Rapport

| Critère | Résultat                                                                                                                                                              |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1      | Réussi : trois façons d'entrer testées (`door.test.ts`, `tools.test.ts`)                                                                                              |
| C2      | Réussi : lecture partie, écriture en attente, refus jamais envoyé                                                                                                     |
| C3      | Réussi : un accord ne sert qu'une fois, « Toujours » change le droit, un refus n'envoie rien                                                                          |
| C4      | Réussi : `max: 900` demandé, `max: 1` imposé, `max: 1` envoyé                                                                                                         |
| C5      | Réussi : `../../admin` et une autre adresse refusés                                                                                                                   |
| C6      | Réussi : réseau interne, http et redirections refusés ; la clé absente des réponses et de la base en clair                                                            |
| C7      | Réussi : retour d'une autre personne refusé ; accès expiré renouvelé seul par le test                                                                                 |
| C8      | Réussi : quatre appels, quatre états, dans la fiche de l'outil                                                                                                        |
| C9      | Réussi : Treg relié avec sa clé, 13 gestes, solde lu ; pages de connexion de Notion et de Todoist atteintes. Leur connexion complète demande le compte de la personne |
| C10     | Réussi : contrôles automatiques, 390 px sans débordement, sombre, captures jointes                                                                                    |

Gmail attend le client OAuth Google de Trame sur l'installation : l'écran le dit.
