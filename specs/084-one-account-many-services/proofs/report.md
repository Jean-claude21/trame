# 084 — Preuves (26/12/2026)

| #   | Résultat                           | Preuve                                                                                  |
| --- | ---------------------------------- | --------------------------------------------------------------------------------------- |
| G1  | réussi                             | `door.test.ts` (raison, mots, jamais une clé), `tools.test.ts`, `refused-fr-1280.png`   |
| G2  | réussi, contre un faux fournisseur | `door.test.ts`, `tools.test.ts` : un accord, deux services, chacun se renouvelle        |
| G3  | réussi, contre un faux fournisseur | `door.test.ts` : le service décoché dit `not_allowed`, l'autre marche                   |
| G4  | réussi                             | `google-calendar.test.ts`, `everything.test.ts`                                         |
| G5  | réussi                             | `everything.test.ts` ; vraie IA : créer, décaler, inviter une personne de plus, annuler |
| G6  | réussi                             | `google-calendar.test.ts`                                                               |
| G7  | réussi                             | `everything.test.ts`, `event-*.png`                                                     |
| G8  | réussi                             | vraie IA, contacts d'essai                                                              |
| G9  | réussi                             | vraie IA : « Paul Martin et Paul Petit. Lequel ? »                                      |
| G10 | réussi                             | mêmes gestes partagés, `doors.test.ts` ; l'appel n'a pas été essayé à la voix           |
| G11 | réussi                             | captures                                                                                |

## Ce que les essais avec la vraie IA ont révélé

1. Elle a écrit `attendees` et `video` : ces champs étaient ignorés et l'événement créé sans invité. Un nom inconnu
   est maintenant refusé, pour toutes les actions.
2. Un report confirmé visait un événement introuvable. L'événement est vérifié avant de demander.
3. Après un « oui », elle a redemandé la même chose. La demande déjà posée est rendue avec son code.

Après correction, les huit conversations rejouées sont allées au bout, sauf une qui a révélé le point 3 ; rejouée
ensuite, elle passe.

## Ce qui n'est pas essayé

Un vrai compte du fournisseur : la personne doit activer les services, puis se connecter elle-même. Dans les captures,
le bloc du compte et le refus sont simulés dans la page.
