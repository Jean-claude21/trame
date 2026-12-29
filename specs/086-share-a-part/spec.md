# 086 — Partager une partie d'un espace

Demandé le 27/12/2026 (correction 67) : montrer certaines choses à quelqu'un sans lui ouvrir l'espace entier.

## Constats

- Aujourd'hui, un rôle vaut pour tout l'espace : pour montrer une seule chose, il faut un espace à part et y recopier.
- L'espace personnel, là où presque tout se trouve, ne se partage pas du tout.
- Ailleurs, on partage une page, une base ou une vue, à lire ou à modifier, avec une personne, et on le retire quand on veut.

## Analyse des écrans (mode « Operate », système de design inchangé)

| Question de la personne               | Réponse à l'écran                                                                             |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| Comment montrer ceci à quelqu'un ?    | « Partager » là où elle se trouve : l'app, la vue, l'entrée                                   |
| Que verra-t-il exactement ?           | Dans la fenêtre : le nombre d'entrées, et chaque champ à cocher                               |
| Qui voit quoi en ce moment ?          | Dans la même fenêtre pour cette part ; dans Réglages › Espace pour toutes                     |
| Comment arrêter ?                     | « Retirer », tout de suite                                                                    |
| (Invité) Où est ce qu'on m'a montré ? | Dans la barre, « Partagé avec toi » ; la même vue que chez l'autre, avec son nom et son droit |
| (Invité) Que puis-je faire ici ?      | Lire ; ou ajouter et corriger. Ce qui n'est pas permis n'a pas de bouton                      |

## Décisions

- **L'invité ne devient pas membre.** Il passe par une porte à part (`/v1/shared`) qui ne rend que la part. Toutes les
  autres adresses lui répondent comme si l'espace n'existait pas : un oubli ailleurs ne peut rien montrer.
- **Une liste de champs montrés, jamais une liste de champs cachés** : un champ ou une collection ajoutés plus tard ne se
  montrent qu'une fois cochés. Une vue de tableau commence par ses colonnes.
- **Le filtre d'une vue s'applique sur le serveur**, avec les yeux et la date de celui qui partage.
- **Deux droits** : lire ; ajouter et corriger. L'invité ne supprime rien, n'ajoute pas de fichier et ne change ni lien,
  ni personne. Chaque écriture passe par le même tuyau, avec son nom, et s'annule.
- **Un lien vers une autre entrée montre son nom, rien de plus.** D'où vient une valeur (source, citation) ne sort pas.
- Seul le propriétaire de l'espace partage. L'espace personnel se partage ainsi, par morceaux.
- Le lien reçu marche sept jours pour l'adresse invitée ; une fois ouvert, l'accès dure jusqu'à ce qu'on le retire.
- Pas de lien public dans cette spec.

## Critères

| #   | Critère                                                                                                                | Preuve         |
| --- | ---------------------------------------------------------------------------------------------------------------------- | -------------- |
| P1  | On partage une app, une collection seule, une vue ou une entrée, y compris depuis l'espace personnel                   | test           |
| P2  | L'invité ne reçoit que les entrées de la part et les champs cochés ; ni source, ni formule, ni nom d'un champ caché    | test           |
| P3  | Une vue filtrée ne laisse sortir que ce qu'elle garde ; une entrée qui n'y est plus disparaît de chez l'invité         | test           |
| P4  | Un champ, une collection ou une vue ajoutés après ne se montrent pas tout seuls                                        | test           |
| P5  | Toutes les adresses de l'espace répondent « introuvable » à l'invité ; la part d'un autre aussi                        | test           |
| P6  | Lire n'écrit rien. Ajouter et corriger marche, sous son nom, annulable par le propriétaire ; hors de la part, refusé   | test           |
| P7  | Le lien ne s'ouvre que pour l'adresse invitée ; retiré, l'accès s'arrête tout de suite ; perdu, celui de l'autre aussi | test           |
| P8  | Un fichier d'un champ montré s'ouvre ; un autre fichier de l'espace, non                                               | test           |
| P9  | Avant d'envoyer, la personne voit ce qui sera montré ; tout ce qui est partagé se retrouve et se retire en un endroit  | écran          |
| P10 | L'invité retrouve la part dans sa barre, la même vue, sans aucun bouton inutile                                        | écran          |
| P11 | Le chat, l'appel et le MCP partagent (après le oui), listent, retirent, et lisent ce qu'on a partagé avec la personne  | test, vraie IA |
| P12 | Deux vrais comptes, de bout en bout : partager, recevoir l'e-mail, ouvrir, corriger, annuler, retirer                  | navigateur     |
| P13 | Français et anglais, ordinateur et téléphone                                                                           | captures       |
