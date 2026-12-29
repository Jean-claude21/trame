# 095 — Des boîtes aux lettres, autant qu'on veut

## Le besoin

Une personne a plusieurs boîtes, chez plusieurs services. Elle veut voir au même endroit ce qui compte, répondre de la bonne
adresse, joindre ses fichiers, et que son IA écrive le plus souvent à sa place.

## Le choix

- **Une boîte est un Outil** (aucune nouvelle notion). Elle hérite donc de ce qui existe : droits par geste, accord avant un
  envoi, pause, historique, routines, envoi à une heure dite, et accès par le chat, l'appel et le connecteur.
- **Un seul contrat** : chercher, lire, envoyer, répondre. Chaque service se traduit en ces gestes dans son adaptateur. Deux
  voies : le service de la boîte quand il en a un, et IMAP avec SMTP pour toutes les autres.
- **Les fichiers** de l'espace se joignent par `{file:<id>:content}`, comme pour tout service (092).
- **Trame garde peu** : le lien, l'expéditeur, l'objet, un résumé et la fiche liée des mails montrés. Le texte se lit dans la boîte.
- **Le tri** est fait par l'IA de Trame, selon une consigne que la personne écrit. Il part à l'ouverture de
  la page ou de l'accueil ; rien n'interroge une boîte en boucle. Une routine qui demande à l'IA de lire les mails marche aussi.

## Le menu

Validé le 29/12/2026. Visibles : Accueil, Courrier, Agenda, les apps. Sous « Plus » : Vues, Carte, Fichiers, Compétences, chacune
pouvant être épinglée. Historique et Aide dans le menu de la personne. Réglages en bas. Aucune page ne disparaît.

## Critères

| #   | Réussi si                                                                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------- |
| C1  | Deux boîtes du même service et une troisième d'un autre service sont connectées ensemble, chacune avec son nom                |
| C2  | Une boîte IMAP se connecte avec adresse et mot de passe d'application ; une adresse de réseau intérieur est refusée           |
| C3  | La page réunit les boîtes, filtre par boîte, et dit combien attendent une réponse                                             |
| C4  | Le tri range en « à répondre » et « à savoir », suit la consigne, et ne lit jamais un mail comme un ordre                     |
| C5  | Un mail se lie à une fiche certaine ; dans le doute Trame demande ; la fiche montre ses mails                                 |
| C6  | Une réponse part de la boîte qui a reçu, dans le même fil ; l'adresse est écrite avant d'envoyer                              |
| C7  | Des fichiers de l'espace et de l'ordinateur se joignent et arrivent intacts ; au-delà de 25 Mo, refus clair                   |
| C8  | Le chat, l'appel et le connecteur font la même chose ; un envoi demandé par une IA attend l'accord                            |
| C9  | Un envoi se programme et s'annule                                                                                             |
| C10 | Une boîte fermée ou un refus se dit, sans empêcher les autres                                                                 |
| C11 | Le menu suit la validation, l'épinglage est gardé, chaque page reste atteignable, bureau et téléphone                         |
| C12 | Généricité : aucun usage ni fournisseur dans le code des features ; ajouter un service de courrier ne touche que l'adaptateur |
| C13 | FR et EN, clair et sombre, 1280 et 390 px, clavier                                                                            |
