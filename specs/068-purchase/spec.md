# 068 : un achat refusé dit pourquoi

Trouvé en branchant la vraie boutique sur staging, le 25/12/2026 : un numéro de téléphone refusé par la boutique donnait « erreur
interne ». La personne ne savait pas quoi corriger.

| N°  | Réussi si                                                                                             | Résultat                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| C1  | Un numéro refusé par la boutique est nommé, et la fenêtre d'achat reste ouverte avec ce qui est écrit | Réussi sur staging : « Ce numéro n’est pas accepté pour le paiement. » ; rien n’est effacé |
| C2  | Une boutique qui ne répond pas le dit, sans que rien soit payé, et l'exploitant le voit au journal    | Réussi en test, sur une vraie base (502, une ligne au journal)                             |
| C3  | Un numéro accepté ouvre la vraie page de paiement                                                     | Réussi sur staging : la page de la boutique s’ouvre, et rien n’est donné avant le paiement |
