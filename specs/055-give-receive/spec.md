# 055 : donner et recevoir

## Ce qui change

- **Donner** : coller, déposer ou choisir une photo ou un fichier dans la conversation (console, application Windows,
  pendant un appel aussi). Trame lit l'image, le PDF, le document Word, le classeur Excel ou le texte, et répond dessus.
- Un fichier donné est **lu, pas rangé**. « Range-le » le met dans le Drive et le relie à la bonne fiche, annulable.
  Sans Drive relié, il est lu quand même et Trame dit qu'il n'est pas gardé.
- **Recevoir un fichier** : Trame écrit un document (texte, tableaux, feuilles de calcul), on le voit, on le corrige en
  parlant, puis on le prend en PDF, Word, Excel, CSV ou Markdown, ou on le range dans Fichiers. Une feuille peut lire une
  collection : ses lignes viennent de Trame, jamais de l'IA.
- Un texte ou un tableau dessiné se prend aussi en fichier : le geste vaut pour toutes les formes.
- **Images** : une ou plusieurs, chacune avec sa source. Seulement des fichiers de l'espace, ou des adresses vues dans la
  réponse d'un outil ou données par la personne.
- **Graphiques** : plusieurs séries, parts d'un tout, comparaison de deux périodes.

Aucune forme ne connaît un sujet.

## Critères

| N°  | Réussi si                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------ |
| C1  | Une photo collée ou déposée est lue, et la réponse porte sur ce qu'elle montre                               |
| C2  | PDF, Word, Excel et texte sont lus ; un fichier illisible est dit illisible                                  |
| C3  | « Range-le » crée le fichier dans l'espace et le relie, en changements annulables ; sans Drive, c'est dit    |
| C4  | Un fichier donné n'est ni dans la base ni dans le Drive tant qu'on ne l'a pas demandé                        |
| C5  | « Fais-moi un document… » le montre ; PDF et Word s'ouvrent et contiennent titres, listes, tableaux, accents |
| C6  | Un classeur lit une collection : toutes ses lignes, vrais nombres et vraies dates, dans Excel                |
| C7  | Le document se corrige en parlant ; il se range dans Fichiers                                                |
| C8  | Une image montre sa source ; une adresse inventée par l'IA, interne ou qui n'est pas une image est refusée   |
| C9  | Graphique à plusieurs séries, en parts et comparé : légende, valeurs lisibles, jamais la couleur seule       |
| C10 | À la voix : donner un fichier, voir un graphique et un document                                              |
| C11 | Application de bureau, téléphone 390 px, sombre, clavier, FR et EN, aucune erreur dans la console            |

## Grille d'usage

| Question de la personne            | Où elle a sa réponse                                                       |
| ---------------------------------- | -------------------------------------------------------------------------- |
| Comment donner une photo ?         | Le trombone à côté du champ ; coller et déposer marchent aussi             |
| Trame l'a-t-elle bien reçue ?      | La pièce au-dessus du champ : elle se lit, puis elle est prête, ou refusée |
| Est-ce gardé quelque part ?        | Non, sauf si je le demande ; Trame le dit                                  |
| À quoi ressemblera mon document ?  | Il est là, en entier, avant de le prendre                                  |
| Quel format prendre ?              | Seulement ceux qui ont un sens pour ce contenu                             |
| Ces lignes sont-elles les vraies ? | « lu dans Trame », avec leur nombre                                        |
| D'où vient cette image ?           | Son nom de source, sous elle, qui ouvre la page                            |

## Choix

- Un fichier donné reste une heure dans la mémoire du serveur, pas plus. Ce que Trame y a lu reste dans la conversation.
- Une image venue d'ailleurs passe par le serveur de Trame : l'adresse est scellée quand elle est dessinée. Un texte
  piégé ne peut donc pas faire charger une adresse qui emporterait des données.
