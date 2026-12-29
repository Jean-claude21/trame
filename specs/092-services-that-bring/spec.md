# 092 — Un service qui rapporte, un envoi à l'heure dite

Demande de l'auteur (29/12/2026) : « Oui, tu vas construire tout ça proprement. Le service et ce qui va avec. »
Suite : 093 (les services de Trame et leur prix), 094 (des suivis prêts).

## Le besoin

Une personne a connecté des services. Trame sait les appeler quand on lui parle, mais rien n'arrive tout seul dans
une collection, et rien ne part à une heure choisie avec un fichier.

## Ce qu'on ajoute

Deux nouvelles choses qu'une **Routine** sait faire. Pas de douzième notion : l'heure, la pause, l'essai,
l'annulation et l'accès des IA existent déjà.

- **Rapporter** (`bring`) : quel service, quelle action, avec quoi ; où sont les lignes dans la réponse ; ce qui
  les rend uniques ; quel morceau va dans quel champ ; la collection.
- **Faire** (`act`) : une action d'un service, avec des valeurs et des fichiers figés, puis une fiche mise à jour.

Une valeur envoyée peut dire `{today}`, `{today-7}` ou `{last}` (le jour du dernier passage).

## Critères

|     | Critère                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Une réponse (JSON, même entourée de texte) donne ses lignes ; l'endroit est trouvé tout seul ou choisi                                                 |
| C2  | Chaque morceau est converti selon son champ ; une valeur impossible est laissée vide, une ligne sans titre n'est pas écrite                            |
| C3  | Un deuxième passage n'écrit aucun double : même numéro, puis même adresse nettoyée                                                                     |
| C4  | Une fiche supprimée ne revient pas ; ce que la personne a changé dans une fiche connue n'est jamais écrasé, sauf les champs qu'elle a choisi de suivre |
| C5  | Une ligne qui ressemble (mêmes champs choisis) attend dans « À valider », elle n'est pas écrite                                                        |
| C6  | Sans collection choisie, la ligne va dans les notes rapides                                                                                            |
| C7  | Tout passe par un Changement signé « routine », annulable en une fois                                                                                  |
| C8  | Un service refusé (« jamais »), en pause ou déconnecté : la routine dit pourquoi et n'écrit rien                                                       |
| C9  | Un envoi part à l'heure, une seule fois, avec ses fichiers ; la fiche liée change seulement s'il est parti                                             |
| C10 | Un envoi raté est dit à la personne et la fiche ne bouge pas                                                                                           |
| C11 | Seule la personne à qui est la routine peut la créer, la changer ou la lancer : ses services ne servent à personne d'autre                             |
| C12 | Demandée par une IA, une telle routine attend le oui de la personne ; changer ce qu'elle fait redemande                                                |
| C13 | À l'écran : choisir, essayer sans rien écrire, voir les vraies lignes, relier les champs, enregistrer. Bureau, téléphone, FR et EN                     |
| C14 | Le chat, l'appel et les assistants savent le faire, et une vraie IA le prouve                                                                          |
| C15 | Générique : aucun usage dans le code ; le même chemin sert à deux usages différents dans les tests                                                     |
