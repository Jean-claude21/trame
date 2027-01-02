# Architecture de Trame

Validée par l'auteur le 20 décembre 2026 (schémas : `docs/schemas.html`, maquette :
`docs/maquette/index.html`). Structure du code reprise de Pono v3 (D-001). Historique :
`docs/DECISIONS.md`.

## 1. Trois étages

| Étage    | Rôle                                 | Contenu                                                                                          |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Portes   | là où la personne parle et regarde   | son IA (connecteur MCP + écrans MCP Apps), la console web et téléphone, Telegram, les programmes |
| Noyau    | garder, structurer, calculer, tracer | `apps/server` : les features, le seul tuyau d'écriture, les réveils                              |
| Stockage | ce qui appartient à la personne      | Postgres (Neon) par espace sous RLS ; les originaux des fichiers dans son Google Drive           |

Les portes sont minces : elles appellent les mêmes fonctions du noyau. Ce qu'on fait par le chat se
fait aussi à l'écran, et inversement.

## 2. Le modèle : dix notions

| Notion     | Ce que c'est                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Espace     | perso ou partagé ; membres avec un rôle (lire, proposer, modifier) ; invitations                                                  |
| App        | un domaine de vie : un paquet de collections, de vues et de routines (facultatif : une collection peut rester seule)              |
| Collection | (le type, dans le code) la forme d'une entrée : ses champs, chacun d'une nature, obligatoire ou non ; seule ou dans une app       |
| Entrée     | une chose gardée, toujours dans une collection ; elle peut changer de collection ; chaque valeur a sa provenance                  |
| Fichier    | un objet à part, référencé par les entrées (avec un rôle) ; original dans le Drive de la personne ; empreinte, texte lu, versions |
| Vue        | une manière de montrer une app ou une collection seule : tableau, kanban, galerie, calendrier, frise                              |
| Routine    | la seule chose qui déclenche, à l'heure choisie ; réveil calculé                                                                  |
| Compétence | un texte Markdown qui dit comment faire une chose ; une routine la nomme, toute IA la lit (D-021, spec 024)                       |
| Accès      | ce qui lit ou écrit à la place de la personne, IA ou programme : droits, limite, à relire, pause (D-041)                          |
| Changement | toute écriture : proposée ou appliquée, signée, annulable ; c'est le journal et « À valider »                                     |

D1 (a) : une seule table d'entrées, valeurs en JSON validées par le type. Changer la structure ne
demande aucune migration.

## 3. Le seul tuyau d'écriture

```
porte (écran, IA, Telegram, programme, routine)
  ↓ intention (créer, modifier, ranger, façonner, attacher…)
garde des types (champ connu, nature respectée, aucun type en double)
  ↓
droits de l'acteur dans l'espace : modifier → appliqué ; proposer → proposé (À valider)
d'une IA ou d'un programme : valeurs « à vérifier » ; structure → toujours proposée
  ↓
Changement écrit avec avant / après, dans la même transaction que l'effet
  ↓
effets déclenchés par l'écriture (prochain réveil d'une routine, index de recherche)
```

Annuler un Changement écrit un Changement inverse. Rien ne s'efface sans trace.

## 4. Le code

```
apps/
  server/                Hono : API de la console, MCP, webhooks, réveils
    src/main.ts          racine de composition : avec setup/, seul endroit où les adaptateurs sont branchés
    src/setup/           ce que main.ts prépare, un fichier par rôle (dehors, IA, machines, vente, routes)
  web/                   TanStack Start : la console
    src/routes/          une page par adresse, mince
    src/features/<besoin> un dossier par besoin, une seule porte : index.ts
    src/shared/          ce qui sert à plusieurs besoins : data/, words/, ui/
features/                un dossier par besoin (paquet @trame/<nom>)
  accounts/  spaces/  structure/  entries/  files/  routines/  access/
  connector/  messenger/  calendar/  data/  import/
packages/
  platform/              config, erreurs, événements, journal technique, base (pg, RLS), coffre
  contracts/             schémas zod : API, outils MCP, événements
  render/                Markdown lu une fois, pour l’écran, les PDF et Word
  adapters/<fournisseur> un paquet par fournisseur, qui implémente un port
  design/                la feuille de style de la maquette, ses icônes, la marque
  i18n/                  messages fr et en (paraglide)
  testing/               faux de chaque port, base de test
```

L'intérieur d'une feature, les règles vérifiées par `pnpm check:architecture` et le sens des
dépendances sont ceux de Pono v3 : `README.md`, `index.ts`, `domain.ts` pur toujours là ;
`application.ts`, `ports.ts`, `server.ts`, `events.ts`, `migrations/` quand il le faut.

### L'écran

Chaque écran vit dans `apps/web/src/features/<besoin>`. On y entre par `index.ts`, jamais par un autre
fichier. Deux besoins ne s'utilisent jamais en boucle et `shared/` n'en utilise aucun : ce que deux
besoins partagent descend dans `shared/`. La liste des besoins est dans `apps/web/README.md`.

### La taille et le chargement

Deux fichiers ne s'importent jamais en rond (les types ne comptent pas) : selon celui qui s'ouvre en
premier, l'autre serait encore vide. `pnpm check:tidy` le refuse.

Un fichier a un rôle, et 500 lignes au plus. `pnpm check:tidy` refuse le reste. Seuls des
tests restent plus longs, parce que leurs cas se suivent ; `scripts/long-files.json` les nomme, et ils ne
peuvent que raccourcir. Les styles sont des fichiers par sujet, importés dans l'ordre par `trame.css` et
`landing.css`.

### Données et portée

Toute lecture ou écriture passe par `withAccount(db, compte, …)` ou `withSystem(db, …)` : une
transaction qui fixe `trame.account_id` et `trame.scope`. Les politiques RLS des tables d'un espace
vérifient l'appartenance du compte à l'espace et son rôle. La RLS est forcée ; le rôle du serveur
ne la contourne pas (la production refuse de démarrer sinon). Migrations numérotées, jamais
modifiées après coup.

### Tests

| Couche           | Test                                                  |
| ---------------- | ----------------------------------------------------- |
| `domain.ts`      | unitaires purs                                        |
| `application.ts` | avec les faux de `packages/testing` et une vraie base |
| adaptateurs      | contrat du port, contre le faux et le vrai service    |
| bout en bout     | preuves avec critères enregistrés                     |

La CI joue les tests sur une vraie base Postgres.

## 5. Le connecteur MCP

Une carte (ce que la personne a, comment elle range, ce qui attend) et huit gestes (D3) :
`remember`, `upload`, `find`, `count`, `show`, `shape`, `schedule`, `decide`. Authentification
OAuth (D-012) ; l'IA d'un membre ne voit que ses espaces, avec le droit qu'il lui donne (Modifier,
Proposer, Lire), jamais au-delà de son rôle. Écrans MCP Apps avec repli texte : déposer un
fichier, montrer une vue ou une fiche, valider.

## 6. Fichiers

Port `FileStore` : déposer, lire, retrouver un original dans le Drive de la personne (Mon Drive ›
Trame › <App>). Trame garde la référence, l'empreinte (aucun doublon), le texte lu et les versions ;
les valeurs métier restent dans l'entrée avec la provenance « lu dans tel fichier ». Sans Drive
branché, le dépôt est refusé avec le lien pour le brancher.

## 7. Sécurité

Mots de passe en scrypt, sessions par cookie httpOnly (seule l'empreinte SHA-256 est gardée).
Jetons des services scellés par le coffre. Contenu extérieur (fichier, message, page) = donnée,
jamais instruction. Certains gestes ne sont jamais faits par un accès (supprimer un espace, changer
les membres).

## 8. Déploiement

Une image : la console sur le port 3000 et le serveur à côté. Deux projets Neon (`trame`,
`trame-staging`), 0,25 CU, base qui dort.
