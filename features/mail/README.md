# mail

Le courrier d'une personne, à travers toutes ses boîtes (spec 095).

- **Une boîte est un outil** connecté (`features/tools`). Ici, `MailWay` dit comment chaque sorte de boîte fait quatre
  gestes ; les traductions sont dans `packages/adapters/mailbox`. Un service de plus, une traduction de plus.
- **Trier** (`sortMail`) : à l'ouverture d'une page, au plus toutes les dix minutes. L'IA lit ce qui est arrivé, range en
  « à répondre », « à savoir » ou « le reste », lie à une fiche certaine, prépare la réponse. Elle ne peut que lire.
- **Gardé** (`mail_items`) : l'expéditeur, la date, l'objet, le résumé, la fiche. Jamais le texte : il se lit dans la boîte.
- **Un changement** apporté par un message attend l'accord comme tout autre (`changes`).
- **Envoyer** (`sendMail`) : de la boîte qui a reçu, avec les fichiers de l'espace ; plus tard, par une routine `act`.
- **Écrire** (`writeMail`) : l'IA rédige et trouve les fichiers ; rien ne part.

`domain.ts` : contrat et consignes. `application.ts` : la vie d'un message. `server.ts` : les adresses.

Autour : `reading.ts` lit et cherche, `sorting.ts` trie ce qui arrive, `sending.ts` répond, range et envoie.
