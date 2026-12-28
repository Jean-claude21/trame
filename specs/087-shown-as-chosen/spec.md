# 087 — Montrer ce qu'on choisit, comme il faut

Demandé le 28/12/2026, lancé le 29/12/2026 (corrections 70 à 73) : choisir les champs affichés dans toutes les vues,
voir les images dans un tableau, rendre chaque champ proprement, ouvrir un lien avec son aperçu, situer un lieu.

## Constats

- Choisir ce qu'on montre n'existe que dans le tableau. Ailleurs, la carte décide seule.
- Une image y est écrite « 2 fichiers » ; une adresse web s'étale en entier ; un texte long montre ses signes ; une case
  cochée est un mot ; un choix sans couleur est un texte nu.
- Un lien n'a pas d'image : une collection de liens est illisible en galerie.
- Aucun champ ne dit un lieu.
- Des minutes d'appel achetées peuvent être coupées par la limite d'IA du jour.

## Analyse des écrans (mode « Operate », système de design inchangé)

| Question de la personne            | Réponse à l'écran                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| Où choisir ce que je vois ?        | Le même bouton « Champs », à la même place, dans chaque vue qui montre des entrées |
| Puis-je essayer sans rien casser ? | Oui : l'effet est immédiat, rien n'est gardé avant « Enregistrer dans la vue »     |
| Quelle image sert de couverture ?  | Dans le même panneau : un champ image, un lien, ou aucune                          |
| Qu'y a-t-il derrière ce lien ?     | Son image, son titre et son site ; en tableau, seulement son site                  |
| Et si la page ne donne rien ?      | Le nom du site, sans image cassée                                                  |
| Où est ce lieu ?                   | Son adresse, qui s'ouvre dans une carte                                            |

## Décisions

- **Un seul réglage** : `columns` dit ce qui se montre, dans l'ordre, pour toutes les vues ; `cover` dit l'image. Une vue
  existante, qui ne dit rien, garde ce qu'elle montrait.
- **L'aperçu est lu une fois par le serveur**, par la porte gardée (https public seulement), puis gardé : titre, site,
  adresse de l'image. L'image passe par Trame et reste dans le navigateur. L'écran n'appelle jamais le site. Seule une page publique se lit.
- **Un lieu est un format de texte** (`place`), proposé comme un champ à part : filtre, tri, export et écriture par les
  IA marchent déjà. Rien n'est envoyé à un service de cartes tant que la personne ne l'ouvre pas.
- **Les minutes d'appel ont leur propre compte** quand le forfait les compte : la limite d'IA du jour n'y touche plus.
- Générique : aucun cas d'usage. Un favori, une recette, un produit sont la même chose.

## Critères

| #   | Critère                                                                                                            | Preuve      |
| --- | ------------------------------------------------------------------------------------------------------------------ | ----------- |
| A1  | Tableau, colonnes, galerie, fil, chronologie et arbre : on montre, cache et ordonne les champs ; gardé dans la vue | test, écran |
| A2  | Une vue d'avant, sans réglage, montre ce qu'elle montrait                                                          | test        |
| A3  | Un champ retiré ou renommé depuis ne casse aucune vue                                                              | test        |
| A4  | L'image de couverture se choisit, ou aucune ; une image déposée passe avant celle d'un lien                        | test, écran |
| A5  | Tableau : une image se voit en petit et s'agrandit d'un clic ; un autre fichier montre son icône et son nom        | écran       |
| A6  | Case, choix sans couleur, texte long, lien : lisibles sans signe ni adresse à rallonge ; la valeur ne change pas   | test, écran |
| A7  | Un lien donne image, titre et site, lus une seule fois ; « Actualiser » relit                                      | test        |
| A8  | Une adresse interne, une page trop lourde, un site qui refuse : jamais d'erreur, jamais d'image cassée             | test        |
| A9  | L'aperçu ne sort pas de l'espace de la personne ; dans une part, seulement si le champ est montré                  | test        |
| A10 | Le champ Lieu se crée, s'écrit, se filtre, se trie, s'exporte, s'ouvre dans une carte ; les IA l'écrivent aussi    | test        |
| A11 | Les minutes comprises ou achetées ne sont plus coupées par la limite du jour ; sans forfait, la limite protège     | test        |
| A12 | Le chat, l'appel et le MCP règlent les mêmes choses et montrent les mêmes champs                                   | test        |
| A13 | Valeurs très longues, entrée presque vide, téléphone, français et anglais : rien ne déborde ni ne casse            | captures    |
| A14 | Aucun cas d'usage dans le code                                                                                     | contrôle    |
