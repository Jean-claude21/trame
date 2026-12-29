# Rapport — 096 Aucune boîte oubliée, aucun mail laissé de côté

29/12/2026. Essai en local avec la vraie IA et deux boîtes inventées : 61 mails dans la première, la seconde reliée pendant la lecture.

| #   | Résultat                          | Preuve                                                                                                                                           |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Réussi                            | `features/mail/mail.test.ts` ; à l'écran, le mail de la seconde boîte apparaît dans la même lecture                                              |
| C2  | Réussi                            | 70 mails en six parties, aucun deux fois (test) ; à l'écran, un mail important vieux de cinq jours derrière 60 publicités est retrouvé           |
| C3  | Réussi                            | Le premier mail important s'affiche 7 secondes après le début, la suite toutes les 2 à 4 secondes                                                |
| C4  | Réussi pour les boîtes ordinaires | `packages/adapters/mailbox/mailbox.test.ts` ; pour Gmail, la page suivante est testée avec une réponse écrite à la main, pas avec un vrai compte |
| C5  | Réussi                            | Six parties au plus par ouverture ; rien ne part sans une page ouverte ou une demande                                                            |
