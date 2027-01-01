# browser

Le navigateur que Trame tient pour une personne (spec 109) : une machine par personne, faite au premier besoin.

- **La main** : Trame ou la personne, jamais les deux. Pendant que la personne l'a, aucun geste ne passe et rien
  n'est lu. Payer, supprimer pour de bon, taper un mot de passe ou une carte : toujours elle, refusé par la machine.
- **Ce qu'elle tape** va directement de son écran à sa machine. Ni ce serveur, ni la base, ni l'IA ne le voient.
- **Un travail à la fois** : celui qui tient le navigateur le garde deux minutes après son dernier geste.
- **Les sites** (`browser_sites`) : l'adresse, quand elle s'y est connectée, quand il a servi. Jamais de mot de passe
  ni de cookie. Un site se met en pause, ou ne s'ouvre que si elle le demande, ou s'oublie.
- **Le coût** : le temps éveillé, compté d'avance jusqu'au moment où la machine s'endort seule. Aucune boucle.
- **Trente jours sans servir** : la machine est effacée, et les sites demandent une nouvelle connexion.

`domain.ts` : formes et port `Machines`. `application.ts` : les gestes et les règles. `server.ts` : `/v1/me/browser`.
Le programme de la machine est `apps/browser`, l'adaptateur `packages/adapters/machines`.
