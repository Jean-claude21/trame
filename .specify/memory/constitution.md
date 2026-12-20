# Trame — Constitution

> Gouverne chaque spec. Sources : `PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`,
> `docs/DECISIONS.md`, la maquette validée `docs/maquette/index.html`.

## Ligne directrice

Le modèle pense, le système se souvient. Trame garde, structure, calcule juste, se réveille au bon
moment et montre tout ce qui a été fait ; l'IA de la personne comprend.

Test de chaque ajout : est-ce l'une des neuf notions ? passe-t-il par le seul tuyau d'écriture ?
la personne voit-elle et peut-elle annuler ? Une réponse non, et on n'ajoute pas.

## Principes

### I. Neuf notions — NON NÉGOCIABLE

Espace, App, Type, Entrée, Fichier, Vue, Routine, Agent, Changement. Rien d'autre dans le code ni à
l'écran. Le lien est une valeur ; la note est une entrée sans type ; le journal et « À valider »
sont des Changements.

### II. Un seul tuyau d'écriture — NON NÉGOCIABLE

Toute écriture sur les données de la personne (écran, IA, Telegram, agent, routine) devient un
Changement, passe la garde des types, est signée (qui, d'où, pourquoi, avant, après) et s'annule.
Un acteur qui n'a que « proposer » crée un Changement proposé, jamais appliqué.

### III. La sécurité vit dans la base et dans le coffre — NON NÉGOCIABLE

Chaque table porte sa politique RLS forcée, par espace, dans la migration qui la crée. L'IA d'un
membre ne voit que ses espaces. Aucun secret en clair : ni dépôt, ni journal, ni réponse, ni chat.
Les jetons des services branchés (Drive, Agenda, Telegram) sont scellés.

### IV. La base dort quand rien ne se passe

`/health` ne touche jamais la base. Aucune interrogation répétée : webhooks d'abord, réveil
calculé à l'heure pile au plus souvent, effets déclenchés par l'écriture.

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
