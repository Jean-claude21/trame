# devices

Les appareils d'une personne (spec 038, D-040) : les téléphones et ordinateurs où arrivent ses
rappels, par les notifications du navigateur.

- **Activer** : la console demande l'autorisation, puis enregistre l'adresse que le navigateur donne.
  La même adresse passe à la dernière personne qui l'active : un navigateur ne sert qu'un compte.
- **Envoyer** : `notify` envoie à tous les appareils d'une personne. Le contenu est chiffré pour chaque
  appareil. Un appareil qui n'existe plus est retiré à ce moment, sans tâche de fond.
- **Arrêter** : retirer l'appareil ; se déconnecter coupe aussi le navigateur.

`domain.ts` : ce qu'on accepte, et le port `Push` (son adaptateur est `@trame/adapter-web-push`).
`application.ts` : liste, ajout, retrait, envoi. `server.ts` : `/v1/devices`.
Un appareil est à la personne, jamais à l'espace : la base ne le montre qu'à elle.
