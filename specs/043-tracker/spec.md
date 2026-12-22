# 043 · Suivi à cocher et « À placer »

Plan validé le 22/12/2026 (D-042).

## Ce qui change

1. **La vue « Suivi à cocher »** : une ligne par chose suivie, une colonne par jour, un clic pour dire
   « c'est fait ». Chaque case cochée est une vraie entrée d'un journal : les graphiques la comptent.
2. **« À placer »**, à côté du calendrier : ce qui reste à faire et n'a pas de jour, ou dont le jour est passé.
   On le glisse sur un jour ; au téléphone, on touche la chose puis le jour.

## Critères

- **C1** On crée un suivi avec un nom et la collection à suivre ; Trame crée le journal si aucun n'existe.
- **C2** Un clic coche, un second décoche ; la case change tout de suite ; chaque geste s'annule.
- **C3** Décocher ne détruit jamais ce qui a été écrit : une entrée qui en dit plus s'ouvre au lieu de s'effacer.
- **C4** Une case peut porter un nombre (« 20 minutes ») ; plusieurs passages le même jour s'additionnent.
- **C5** « 2 sur 3 » par semaine, lu dans un champ de la chose suivie ; semaine et mois ; un jour à venir ne se
  coche pas ; un passage prévu se voit sans compter.
- **C6** « À placer » liste ce qui n'est pas fait et n'a pas de jour, ou dont le jour est passé, marqué « en
  retard » ; ce qui ne peut pas être « fait » n'y entre pas.
- **C7** Glisser sur un jour (ou une heure) place ; glisser du calendrier vers la liste retire le jour ; au
  téléphone et au clavier, choisir puis toucher le jour.
- **C8** L'IA crée un suivi et le lit ; l'écran du chat coche.
- **C9** Un réglage impossible est refusé en nommant le champ ; un champ retiré depuis est dit à l'écran.
- **C10** 390 px sans débordement, cibles d'au moins 44 px, sombre, français et anglais, aucun usage dans le code.

## Grille d'usage

| Question de la personne         | Ce que l'écran répond en premier      | Geste                    |
| ------------------------------- | ------------------------------------- | ------------------------ |
| L'ai-je fait aujourd'hui ?      | La colonne du jour, marquée           | Un clic                  |
| Est-ce que je tiens le rythme ? | « 2 sur 3 » au bout de la ligne       | Lire                     |
| Combien, ce jour-là ?           | Le nombre dans la case                | Écrire le nombre, Entrée |
| Qu'est-ce qui traîne ?          | « À placer · 5 », les retards d'abord | Glisser sur un jour      |

## Rapport

| #   | Résultat | Preuve                                                                                          |
| --- | -------- | ----------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `01` : un nom, la collection ; Trame a créé « Suivi : Habitudes » et le champ du rythme         |
| C2  | Réussi   | `03` : la case change avant la réponse ; décochée au second clic ; « Annuler » à chaque geste   |
| C3  | Réussi   | `track.test.ts` : seule une entrée qui ne dit rien d'autre s'efface d'un clic                   |
| C4  | Réussi   | `02`, `03` ; test : deux passages du même jour s'additionnent                                   |
| C5  | Réussi   | `03`, `04` : « 2 sur 5 », semaine et mois, jours à venir éteints ; test pour le prévu           |
| C6  | Réussi   | `05` : retards d'abord, puis sans jour ; les dépenses n'y sont plus (voir plus bas)             |
| C7  | Réussi   | `06`, `07`, `09` : choisir puis toucher ; glisser vers la liste retire le jour                  |
| C8  | Réussi   | `connector.test.ts` « spec 043 » : créé, lu, coché, relu ; `10`, `11`                           |
| C9  | Réussi   | Même test : un nombre lu dans une date est refusé ; l'écran dit qu'un champ n'existe plus       |
| C10 | Réussi   | `08`, `09`, `11` : 390 px sans débordement, cases de 53 × 46, sombre, anglais ; `check:generic` |

Limites : l'hôte du chat est le mien, pas un vrai compte. Dans le chat, on coche ; pour décocher, on le dit à
l'assistant ou on ouvre Trame.

Trouvé en regardant : « À placer » disait 80 dépenses « en retard ». Trame prenait la dernière option de tout
choix pour « terminé », même « Santé » dans une liste de rayons. Un choix dit maintenant quelle option veut dire
terminé ; sans réponse, Trame ne le devine que si la dernière option se lit ainsi (« Fait », « Done »).
