# Rapport 058

Essais en local avec la vraie IA, et avec une page hostile écrite directement dans la base, donc sans le contrôle
du serveur.

| N°  | Verdict | Preuve                                                                                       |
| --- | ------- | -------------------------------------------------------------------------------------------- |
| C1  | Réussi  | `simulateur.png` : simulateur de prêt écrit par l'IA                                         |
| C2  | Réussi  | `page.png`, `sombre.png` : le montant réglé reste après le changement de couleurs            |
| C3  | Réussi  | `telephone.png`, aucun débordement                                                           |
| C4  | Réussi  | `page-hostile.png` : page de Trame, cookies et mémoire refusés                               |
| C5  | Réussi  | neuf tentatives vers un serveur témoin, aucune reçue (Chrome)                                |
| C6  | Réussi  | sans toucher : rien ; après un toucher : la phrase est dans le champ, pas envoyée            |
| C7  | Réussi  | tests de `packages/render` et test « 058 » de l'assistant                                    |
| C8  | Réussi  | téléchargement et « Voir en grand » ; les mots de la page testés, le fichier PDF non regardé |
| C9  | Réussi  | une comparaison simple donne un tableau, « le code HTML d'un bouton » donne du code          |
| C10 | Réussi  | `pnpm check:generic`, `pnpm check:shapes`                                                    |

Limite connue : l'appel direct entre navigateurs (WebRTC) est retiré par le code du cadre, faute de règle suivie par
tous les navigateurs. Firefox et Safari n'ont pas été essayés.

Sur staging, avec la vraie IA : `staging.png`, le simulateur à 1280 et 390 px ; deux schémas demandés par écrit
dans la bonne forme ; un PDF et un Word fabriqués. Défaut vu là et corrigé ensuite : des guillemets restaient
autour des noms dans un schéma d'échanges (test ajouté pour cinq sortes de schémas).
