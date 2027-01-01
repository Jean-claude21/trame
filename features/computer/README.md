# computer

L'ordinateur qu'une personne a chez Trame, pour ce qui demande un programme (spec 113).

- **Un ordinateur par personne**, fait au premier besoin, à part de son navigateur : il n'a aucune de ses connexions.
- **Un travail** (`computer_runs`) : ce qu'il fait en mots, le programme, son état, les fichiers obtenus. Les fichiers
  restent sur l'ordinateur trente jours ; rangés, ils vont dans le Drive de la personne.
- **Un seul à la fois** par personne ; le suivant attend son tour, en mémoire.
- **La fin** : l'ordinateur appelle une adresse à usage unique. L'appel ne dit rien, il réveille Trame, qui va lire.
  Perdu, Trame regarde d'elle-même l'ordinateur toutes les 45 secondes, jamais la base.
- **Le sommeil** : Trame l'endort une minute après le dernier usage. Le temps éveillé est compté dans le crédit.
- **Le contrôle** est fait sur l'ordinateur (`apps/computer`) ; ici, son résultat est donné à l'IA.

`domain.ts` : formes et mots donnés à l'IA. `application.ts` : la vie d'un travail. `box.ts` : la machine, son sommeil,
son coût. `server.ts` : `/v1/me/computer`, `/v1/computer/told`.
