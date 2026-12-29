# 091 — Mon IA : les routeurs, et toute IA au format commun

Demandé le 29/12/2026 : intégrer RodiumAi et les routeurs, pour la diversité, avec un système générique.

## Constats

- « Mon IA » connaît trois fournisseurs, chacun avec trois modèles écrits dans le code.
- Un routeur donne, avec une seule clé, des centaines de modèles de dizaines de fournisseurs. Tous parlent le même
  format (`/chat/completions`) et publient la liste de leurs modèles avec les prix.
- RodiumAi se paie en RODI (1 RODI = 1 F CFA), par Mobile Money : une limite en dollars n'y dirait rien de juste.

## Analyse de l'écran (mode « Operate », système de design inchangé)

| Question de la personne          | Réponse à l'écran                                                              |
| -------------------------------- | ------------------------------------------------------------------------------ |
| Un fournisseur ou un routeur ?   | Deux groupes, avec une phrase : une clé pour ses modèles, ou une clé pour tous |
| Quels modèles, à quel prix ?     | La liste du jour, lue chez le routeur, par fabricant, avec une recherche       |
| Combien je dépense ?             | Dans la monnaie que je paie : dollars, ou F CFA pour RodiumAi                  |
| Et si mon service n'est pas là ? | « Un autre service » : son adresse, le nom du modèle, ses prix                 |
| Est-ce que tout marche encore ?  | Images, documents et recherche web aussi, même si le modèle ne sait pas faire  |

## Décisions

- **Une porte générique** : un adaptateur au format commun ; un routeur n'est qu'une ligne de données (adresse, liste,
  monnaie). En ajouter un ne touche ni la base, ni l'écran, ni la fonctionnalité.
- **RodiumAi, OpenRouter et Vercel AI Gateway** au départ ; le reste passe par « Un autre service ».
- **Seulement les modèles qui savent agir dans Trame** (outils), disponibles, et dont le prix est publié : sans prix, la
  limite ne vaudrait rien. Les modèles « automatiques » sans prix ne sont donc pas proposés.
- **Un modèle qui ne voit pas** passe la main à un petit modèle du même routeur, avec la même clé et le même compte ; de
  même pour chercher sur Internet.
- **L'adresse d'un autre service** est en `https`, publique : jamais une adresse de nos réseaux. Changer d'adresse
  redemande la clé, qui ne part jamais ailleurs que là où elle a été donnée.
- **Changer de monnaie** remet la dépense du jour à zéro : deux monnaies ne s'additionnent pas.

## Critères

| #   | Critère                                                                                                   | Preuve         |
| --- | --------------------------------------------------------------------------------------------------------- | -------------- |
| R1  | RodiumAi, OpenRouter, Vercel : la vraie liste du jour est lue, avec fabricants et prix                    | essai          |
| R2  | Une fausse clé est refusée par chacun des trois vrais services, et rien n'est gardé                       | essai          |
| R3  | Le format commun marche pour de vrai : réponse, geste dans l'espace, image, PDF, avec une vraie clé       | essai          |
| R4  | Réponse au fil de l'eau, gestes en morceaux, raisonnement rendu tel quel, erreur en cours de réponse dite | test           |
| R5  | Le coût : celui que dit le routeur, sinon les jetons au prix de la liste ; jamais zéro par oubli          | test           |
| R6  | RodiumAi : limite et dépense en F CFA ; changer de monnaie repart de zéro                                 | test, captures |
| R7  | Un modèle qui ne voit pas, un PDF, une recherche : le petit modèle du routeur le fait                     | test           |
| R8  | Un autre service : adresse, modèle et prix ; adresse intérieure ou sans `https` refusée                   | test, essai    |
| R9  | Changer d'adresse sans redonner la clé est refusé                                                         | test           |
| R10 | Si la liste du routeur ne répond pas, le modèle déjà choisi continue                                      | test           |
| R11 | Une clé gardée avant cette version marche encore                                                          | test           |
| R12 | Choisir parmi des centaines de modèles au clavier et au téléphone ; français et anglais ; rien ne déborde | captures       |
| R13 | La confidentialité dit qu'un routeur transmet au fabricant du modèle                                      | page           |
| R14 | Une vraie réponse de RodiumAi, avec la clé de la personne                                                 | essai          |
