# Brancher un programme sur Trame

Un assistant (ChatGPT, Claude) se branche par le connecteur, avec une connexion OAuth. Un programme
sans IA (un script, n8n, une tâche planifiée) passe par **la même porte**, avec une clé. Il n'y a
qu'une seule surface : ce qu'un assistant peut faire, un programme le peut aussi, avec les mêmes
droits, les mêmes Changements et la même annulation.

## 1. La clé

Réglages › Accès › « Donner une clé ». La clé commence par `trm_` et n'est montrée qu'une
fois. Elle porte des droits app par app (rien, lire, modifier), une limite d'appels par
jour, un réglage « à relire », et peut être mise en pause ou remplacée en un geste.

## 2. L'appel

Une seule adresse : `POST https://<votre Trame>/mcp`, en JSON-RPC 2.0, la clé en en-tête
`Authorization: Bearer trm_…`. Chaque appel est indépendant : pas de session à ouvrir.

Lire la carte (espaces, apps, collections, définition complète des champs) :

```
curl -s https://<votre Trame>/mcp \
  -H "Authorization: Bearer $TRAME_KEY" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"find","arguments":{}}}'
```

Écrire sans doublon : `match` désigne un champ texte unique ; l'entrée qui porte déjà cette valeur
est mise à jour au lieu d'être créée une seconde fois.

```
curl -s https://<votre Trame>/mcp \
  -H "Authorization: Bearer $TRAME_KEY" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"remember","arguments":{
        "ops":[{"op":"entry.create","type":"<id de la collection>","match":"lien",
                "values":{"title":"Titre lu","lien":"https://exemple.org/page"},
                "provenance":{"title":{"how":"read","from":"https://exemple.org/page"}}}]}}}'
```

La liste des gestes et de leurs paramètres : `{"method":"tools/list"}`. Les mêmes gestes servent
aux assistants ; leur description est la référence.

## 3. Les réponses

| Cas                                   | Réponse                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Réussi                                | `result.content[0].text` : ce qui a été fait, avec l'id du Changement (annulable dans l'historique)          |
| Refusé par Trame                      | `result.isError: true` et un texte qui dit pourquoi (`match_not_unique`, `value_not_unique`, droit manquant) |
| Clé en pause, limite du jour atteinte | `result.isError: true`, avec la raison                                                                       |
| Clé absente ou inconnue               | HTTP 401                                                                                                     |
| Méthode inconnue                      | `error.code: -32601`                                                                                         |

Une clé « à relire » écrit tout de suite, et chaque valeur arrive marquée « à vérifier » : une personne
la confirme depuis l'accueil ou la fiche. Une clé ne peut jamais confirmer elle-même.
