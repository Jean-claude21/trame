# 013 · Écrans dans le chat (MCP Apps)

Branche `013-mcp-apps`. Critères écrits avant les tests. Même façon que Pono v3 : des ressources
`ui://` en HTML, sans rien charger de l'extérieur, qui lisent le `structuredContent` de l'outil.

## Critères

| #   | Critère                                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `resources/list` et `resources/read` servent trois écrans `ui://trame/show`, `ui://trame/decide`, `ui://trame/drop` (type `text/html;profile=mcp-app`, CSP vide)        |
| C2  | Montrer : `show` (une fiche : valeurs, provenance, fichiers, lien « Ouvrir dans Trame ») et `find` avec un type (un tableau) rendent l'écran ; le texte reste identique |
| C3  | Valider : `decide` sans changement rend l'écran des changements en attente ; Accepter ou Refuser appelle `decide` ; le résultat s'affiche                               |
| C4  | Déposer : `upload` sans contenu rend l'écran de dépôt (choix de l'app) ; le fichier choisi part par `upload` et le résultat s'affiche                                   |
| C5  | Repli texte : chaque outil garde sa réponse texte complète, pour les IA sans écrans                                                                                     |
| C6  | Les écrans suivent la langue (FR/EN) et le thème (clair/sombre) de l'hôte, tiennent en 390 px, n'ont aucune ressource extérieure                                        |
