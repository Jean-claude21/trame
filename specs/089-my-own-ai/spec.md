# 089 — Mon IA : répondre avec ma propre clé

Demandé le 28/12/2026 (correction 68) : laisser chaque personne utiliser sa propre IA dans Trame.

## Constats

- Le chat, le rangement, les routines et la lecture des images passent tous par l'IA de Trame, dans une limite par jour.
- Une personne peut brancher son assistant par MCP, mais pas choisir qui répond dans Trame.
- Un abonnement (ChatGPT, Claude, Gemini) ne donne pas de clé : seule une clé, payée à l'usage, marche ici.

## Analyse de l'écran (mode « Operate », système de design inchangé)

| Question de la personne       | Réponse à l'écran                                                            |
| ----------------------------- | ---------------------------------------------------------------------------- |
| Qui me répond aujourd'hui ?   | « Utilisée », sur une seule ligne de la liste                                |
| Que me faut-il ?              | Une clé, avec le lien direct pour l'obtenir ; pas un abonnement              |
| Combien cela me coûte ?       | Le prix du modèle, la dépense du jour, et une limite que je fixe             |
| Et si ma clé est mauvaise ?   | Elle est essayée avant d'être gardée ; la raison du refus est dite           |
| Et si elle s'arrête un jour ? | Trame s'arrête et le dit ; il ne passe jamais à une autre IA sans moi        |
| Comment revenir ?             | « Revenir à cette IA » : la clé est effacée                                  |
| Où part ce que l'IA lit ?     | Chez le fournisseur choisi, dit en bas de la page et dans la confidentialité |

## Décisions

- **Une clé, pas un abonnement** : OpenAI, Claude et Gemini. Aucune promesse sur la connexion à un abonnement.
- **La clé est chiffrée et ne ressort jamais** : seuls ses quatre derniers caractères se lisent.
- **Deux comptes séparés** : ce que coûte ma clé ne touche pas la limite de Trame, et l'inverse.
- **Jamais de bascule muette** vers l'IA de Trame.
- **Les appels et la voix** restent sur l'IA vocale de Trame ; ce qu'un appel demande par écrit passe par la mienne.
- **Une clé est un secret** : ni le chat ni un assistant branché ne peut la poser ; ils disent où aller.

## Critères

| #   | Critère                                                                                                | Preuve      |
| --- | ------------------------------------------------------------------------------------------------------ | ----------- |
| O1  | Sans clé, rien ne change : l'IA de Trame répond dans sa limite                                         | test        |
| O2  | Une clé est essayée pour de vrai avant d'être gardée ; refusée, rien n'est gardé et la raison est dite | test, essai |
| O3  | La clé est chiffrée, jamais renvoyée, ni écrite dans un journal ; la base ne contient pas son texte    | test        |
| O4  | Chat, images, recherche, rangement, routines et noms de conversation passent par l'IA choisie          | test        |
| O5  | Le coût va au compte de la personne, pas à celui de Trame ; sa limite arrête et le dit                 | test        |
| O6  | Clé refusée, crédit vide, modèle fermé : dit clairement, montré dans « Mon IA », sans bascule          | test        |
| O7  | Une personne ne lit ni n'utilise jamais la clé d'une autre                                             | test        |
| O8  | Revenir à l'IA de Trame efface la clé ; supprimer le compte aussi                                      | test        |
| O9  | OpenAI, avec une vraie clé : réponse, geste dans l'espace, image, recherche                            | essai       |
| O10 | Gemini, avec une vraie clé : réponse, geste dans l'espace, image, PDF, recherche                       | essai       |
| O11 | Claude : mêmes échanges, avec des réponses imitées, et une vraie clé refusée                           | test, essai |
| O12 | Une conversation commencée avec une IA continue avec une autre                                         | essai       |
| O13 | Téléphone et ordinateur, français et anglais, clavier : rien ne déborde                                | captures    |
| O14 | La confidentialité dit où partent les données avec une clé personnelle                                 | page        |
