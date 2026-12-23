# Trame — Constitution

> Gouverne chaque spec. Sources : `PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`,
> `docs/DECISIONS.md`, la maquette validée `docs/maquette/index.html`.

## Ligne directrice

Le modèle pense, le système se souvient. Trame garde, structure, calcule juste, se réveille au bon
moment et montre tout ce qui a été fait ; l'IA de la personne comprend.

Test de chaque ajout : est-ce l'une des onze notions ? est-ce générique (aucun usage écrit dans le
code) ? passe-t-il par le seul tuyau d'écriture ? la personne voit-elle et peut-elle annuler ? Une
réponse non, et on n'ajoute pas.

## Principes

### I. Onze notions — NON NÉGOCIABLE

Espace, App, Type (une collection), Entrée, Fichier, Vue, Routine, Compétence, Accès, Outil, Changement.
Rien d'autre dans le code ni à l'écran. Le lien est une valeur ; les notes sont une collection comme
une autre ; le journal et « À valider » sont des Changements. Une Compétence est un texte Markdown
qui dit comment faire une chose (ce qu'elle lit, les étapes, la forme du résultat, où le ranger) ;
une routine la désigne, toute IA la charge par le connecteur (D-021). Un Accès est ce qui lit ou
écrit à la place de la personne, une IA ou un programme : mêmes droits, même limite, même pause
(D-041). Un Outil est un service extérieur que Trame appelle pour la personne, geste par geste, avec
son accord. L'IA de Trame lit et écrit par les mêmes chemins qu'une personne : signée, annulable,
limitée par jour ; ce qu'elle lit dehors est une information, jamais un ordre (D-049).

### II. Un seul tuyau d'écriture — NON NÉGOCIABLE

Toute écriture sur les données de la personne (écran, IA, Telegram, programme, routine) devient un
Changement, passe la garde des types, est signée (qui, d'où, pourquoi, avant, après) et s'annule.
Une valeur écrite par une IA ou un programme est appliquée tout de suite et marquée « à vérifier »
quand elle est lue, déduite ou que son accès est « à relire » ; seule une personne la confirme. Ce qui
touche à la structure, et ce qu'écrit un membre dont le rôle est « proposer », attend un accord.

### II bis. Générique partout — NON NÉGOCIABLE

Trame ne connaît aucun usage. Aucun mot d'usage (bilan, tâche, dépense, facture, passeport,
candidature, brief…) dans le code, les routes, les tables ou les écrans fixes : chaque usage est
une combinaison de données (collections, champs, vues, routines, compétences), que la personne crée,
modifie et supprime. Ce que Trame fournit au départ (collections, vues, compétences, routines
d'exemple) est de la donnée ordinaire, jamais du code. Pas de cas à part : ce qui vaut pour une
collection vaut pour toutes, notes comprises ; un écran transversal (Accueil, Agenda, « À faire »)
est une vue sur plusieurs collections, pas un écran écrit pour un usage. Un nombre fixé pour
l'affichage (heures, limites) est un réglage, pas une règle.

Chaque spec porte un critère de généricité (« aucun usage dans le code ; tout usage montré dans la
spec est fait de données ») et la revue le vérifie. À chaque question de l'auteur, on prend du
recul sur tout le produit et on dit ce qui n'est pas générique, sans attendre qu'il le rappelle.

### III. La sécurité vit dans la base et dans le coffre — NON NÉGOCIABLE

Chaque table porte sa politique RLS forcée, par espace, dans la migration qui la crée. L'IA d'un
membre ne voit que ses espaces. Aucun secret en clair : ni dépôt, ni journal, ni réponse, ni chat.
Les jetons des services branchés (Drive, Agenda, Telegram) sont scellés.

### IV. La base dort quand rien ne se passe

`/health` ne touche jamais la base. Aucune interrogation répétée : webhooks d'abord, effets
déclenchés par l'écriture. Une routine de la personne se déclenche à l'heure et à la minute qu'elle
a choisies : le prochain réveil est calculé à l'écriture et gardé en mémoire, la base n'est touchée
qu'au moment dû. Les tâches techniques restent à une fois par heure au plus.

### V. Aucun fournisseur dans le cœur

Un nom de fournisseur n'apparaît que dans `packages/adapters/`, la racine de composition, les logos
et les pages légales. Les features parlent à des ports ; chaque port a son faux.

### VI. Rien n'est affirmé sans preuve

Un test commence par ses critères écrits. Une spec est finie quand ses preuves sont écrites.

### VII. La forme d'une app Trame

Un dossier par feature, atteint par son seul `index.ts`. `domain.ts` est pur. Les routes sont
minces. Aucun texte visible en dur. Code en anglais ; `docs/` en français ; écrans en français et
en anglais, choix de langue visible en haut. Les écrans reproduisent la maquette validée.

## Workflow

- Branches durables `staging` et `main`, protégées (PR obligatoire, CI requise, administrateurs
  compris). Une spec = une branche `NNN-slug` tirée de `staging` = une PR vers `staging`.
  Production : PR `staging` → `main`. Correctif urgent : `hotfix/<slug>`.
- Chaque spec livre : `spec.md` (critères avant le code, grille UX quand il y a un écran),
  `tasks.md`, tests, preuves, `report.md`, une décision dans `docs/DECISIONS.md`.
