# 041 · Découper et compter : les entrées liées dans la fiche

Plan validé le 22/12/2026 (D-042). Une fiche montre ce qui pointe vers elle, mais il fallait aller ailleurs
pour ajouter ou cocher, et Trame comptait toutes les entrées liées, faites ou non.

## Ce qui change

1. **Dans la fiche** : chaque collection qui pointe ici se lit, s'ajoute et se coche sans quitter la fiche.
2. **Fait** : une case, sinon la dernière étape d'un choix simple. Rien d'autre à régler.
3. **Compter sous condition** : un agrégat prend des conditions (les mêmes que les filtres), et une opération
   « Part » donne le pourcentage des entrées liées qui les remplissent.
4. **Dans le chat** : l'écran d'une fiche montre ces entrées, à cocher et à ajouter.

## Critères

- **C1** Ajouter une entrée liée depuis la fiche : un nom, Entrée ; elle porte le lien ; annulable.
- **C2** Si la collection demande d'autres champs, le formulaire s'ouvre avec le lien déjà rempli.
- **C3** Cocher ou décocher depuis la fiche ; avec des étapes, choisir l'étape ; le compte « 2 sur 5 » suit.
- **C4** Une collection liée mais vide se propose sans encombrer ; une collection sans notion de « fait » montre
  un simple compte.
- **C5** Un agrégat compte, additionne ou donne la part des seules entrées qui remplissent ses conditions, au
  centime, et suit un ajout, une coche, une annulation.
- **C6** Une condition impossible est refusée en nommant le champ ; un champ lu puis retiré laisse la valeur
  vide, jamais un compte faux.
- **C7** L'IA crée un tel agrégat ; elle lit si une entrée liée est faite.
- **C8** L'écran du chat coche et ajoute, selon les droits de la porte et le rôle de la personne.
- **C9** Un membre qui lit ne peut rien toucher ; un membre qui propose propose.
- **C10** Aucun usage dans le code ; français et anglais ; 390 px sans débordement ; clavier.

## Grille d'usage

| Question de la personne   | Ce que la fiche répond en premier      | Geste                         |
| ------------------------- | -------------------------------------- | ----------------------------- |
| Où j'en suis ?            | « 2 sur 5 » et sa barre                | Cocher sur place              |
| Que reste-t-il ?          | Les lignes non cochées, par date       | Ouvrir une ligne              |
| J'ai oublié une étape     | Un champ au bas de la liste            | Écrire, Entrée, écrire encore |
| Rien n'est encore découpé | Un bouton par collection qui peut lier | Un clic ouvre le champ        |

## Rapport

| #   | Résultat | Preuve                                                                                              |
| --- | -------- | --------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | Deux étapes écrites à la suite au clavier, le curseur reste dans le champ ; un Changement par ajout |
| C2  | Réussi   | `02` : « Achats » demande un montant, le formulaire s'ouvre avec le projet déjà rempli              |
| C3  | Réussi   | `01` : case pour les étapes, liste d'états pour les séances ; le compte et la barre suivent         |
| C4  | Réussi   | `01` : « Achats » et « Idées », vides, sont deux boutons                                            |
| C5  | Réussi   | `computed.test.ts` « spec 041 » : 2 sur 4, 10,13 €, 50 %, puis 75 % et retour après annulation      |
| C6  | Réussi   | Même test : trois conditions refusées (`rollup_where`) ; champ retiré, valeur vide                  |
| C7  | Réussi   | `connector.test.ts` : « (done) » dans la réponse ; la forme de l'agrégat est décrite à l'IA         |
| C8  | Réussi   | `05`, `06` : coche et ajout envoyés par l'écran. L'hôte est le mien, pas un vrai compte             |
| C9  | Réussi   | Le droit d'écrire est lu du rôle ; la proposition passe par le tuyau commun (tests existants)       |
| C10 | Réussi   | `check:generic` ; `04` : 390 px, sombre, anglais, sans débordement, cibles d'au moins 44 px         |

Trouvé en regardant : les étapes sans date passaient devant, la barre était écrasée dans la fiche, l'unité d'un
agrégat ne se gardait pas, les cases restaient blanches en thème sombre. Les quatre sont corrigés.
