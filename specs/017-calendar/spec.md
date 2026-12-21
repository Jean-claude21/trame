# 017 · L'agenda

Une page « Agenda » par espace (maquette `V.agenda`) : tout ce qui est daté dans les apps de l'espace,
et, pour qui a branché Google Agenda, ses événements Google à côté, en lecture seule. Les événements
sont lus chez Google à l'affichage et jamais copiés dans Trame.

## Critères (écrits avant de coder)

| #   | Critère                                                                                                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | « Agenda » dans la barre latérale (après Accueil) et la palette ; la page a Semaine et Mois ; au téléphone, une liste par jour                                                                                         |
| C2  | Semaine : 7 jours, aujourd'hui marqué, chaque fiche datée de l'espace à son jour (échéances marquées), un clic ouvre la fiche ; flèches semaine précédente / suivante et « Aujourd'hui »                               |
| C3  | Mois : grille du mois, les fiches datées et les événements à leur jour, mois précédent / suivant                                                                                                                       |
| C4  | Réglages › Services : une ligne Google Agenda (vrai logo, état, Brancher / Débrancher) ; le branchement passe par l'autorisation Google en lecture seule (`calendar.events.readonly`) et revient sur la page de départ |
| C5  | Branché : les événements Google de la période apparaissent avec leur heure, distincts des fiches, et un lien vers Google ; rien n'est écrit en base à part le lien scellé                                              |
| C6  | Accès expiré ou retiré chez Google : l'agenda et les réglages disent « à reconnecter » avec le bouton, sans erreur ; débrancher retire le lien et le révoque chez Google                                               |
| C7  | Sans client Google configuré : en production la ligne dit que ce n'est pas disponible ; en développement un agenda local d'exemple permet de tout essayer                                                              |
| C8  | Tests sur vraie base : statut, état scellé, lien expiré → « à reconnecter », débranchement, période refusée au-delà de 62 jours, isolation entre comptes                                                               |
| C9  | FR et EN ; pages légales à jour (Google Agenda : ce qui est lu, rien de gardé) ; `pnpm check` vert                                                                                                                     |

## Rapport

Vérifié le 2026-12-21 sur l'installation locale (agenda local d'exemple, compte de démonstration),
puis `pnpm check` et la suite complète sur vraie base (27 fichiers, 154 tests).

| #   | Résultat                                                                                                                                                                                                     | Preuve                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| C1  | ✅ « Agenda » après Accueil (barre latérale, barre du bas au téléphone, palette `go:agenda`) ; Semaine / Mois ; au téléphone, liste par jour                                                                 | `proofs/01`, `proofs/03`             |
| C2  | ✅ 7 jours, aujourd'hui marqué, heures 07–21, ligne « Journée », flèches et « Aujourd'hui » ; les fiches datées ouvrent la fiche                                                                             | `proofs/01`                          |
| C3  | ✅ grille du mois, jours hors mois atténués ; événements et échéance « Passeport » au même endroit                                                                                                           | `proofs/02`                          |
| C4  | ✅ ligne Google Agenda dans Réglages › Services ; consentement `calendar.events.readonly` ; retour sur la page de départ avec un message « branché » (ou « pas branché » en cas de refus, y compris par `/`) | `proofs/05`, test adaptateur         |
| C5  | ✅ événements à leur heure, bord bleu distinct des fiches ; seule `calendar_links` (lien scellé) est écrite                                                                                                  | `proofs/01`, `proofs/02`, tests      |
| C6  | ✅ lien cassé : alerte dans l'agenda et « à reconnecter » dans les réglages, avec Reconnecter et Débrancher ; reconnecter rétablit « branché » ; débrancher révoque                                          | `proofs/04`, `proofs/05`, tests      |
| C7  | ✅ `calendar` vaut `false` dans `/v1/capabilities` sans client en production ; agenda local en développement                                                                                                 | tests, `main.ts`                     |
| C8  | ✅ 7 tests sur vraie base (statut, scellé, expiré → à reconnecter, débranchement, 62 jours refusés, isolation RLS avec le rôle restreint) + 3 tests adaptateur                                               | `features/calendar/calendar.test.ts` |
| C9  | ✅ FR et EN (`proofs/06`) ; confidentialité : données et destinataire Google pour l'agenda, date au 2026-12-21 ; `pnpm check` vert                                                                           | `content.fr.ts`, `content.en.ts`     |

Corrigé pendant la vérification :

- un événement d'une journée (début = fin) s'affichait sur tous les jours suivants ; l'agenda local suit
  maintenant Google (date de fin exclue) et la vue ne montre ce cas que le jour même ;
- la classe `.allday` existait déjà dans le système de design (une grille) et poussait la semaine hors
  cadre : renommée `agenda-allday` ;
- un lien cassé n'offrait que « Reconnecter » : « Débrancher » est proposé aussi ;
- le retour de Google n'était pas dit et `/` perdait `?calendar=` / `?drive=` en redirigeant : la
  redirection garde la requête et la console dit le résultat une fois, pour le Drive comme pour l'agenda.

Reste à la charge du propriétaire : créer le client OAuth Google de Trame avec les autorisations Drive
et Agenda, puis poser `TRAME_DRIVE_CLIENT_ID` / `TRAME_DRIVE_CLIENT_SECRET` dans Coolify (staging et
production). Sans ce client, la ligne dit que l'agenda n'est pas encore disponible.
