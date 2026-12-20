# 005 · Rapport

Preuve : `features/entries/domain.test.ts` (5 tests) et `features/entries/entries.test.ts` (10 tests
sur vraie base Postgres, quatre personnes aux rôles propriétaire, proposer, lire, non-membre). Pas
d'écran ici : « À valider », l'historique et les fiches s'affichent avec la console (006 et suivantes).

| #   | Résultat | Preuve                                                                                                                                                                                                                                         |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | fiche typée et note (« Appeler le plombier ») ; une note sans texte est refusée                                                                                                                                                                |
| C2  | ✅       | « 23,40 » gardé « 23.40 » EUR, « 1.999 » refusé ; date du 30 février refusée ; option inconnue, clé inconnue refusées ; lien vers une fiche d'un autre type refusé, vers « Sofia » accepté ; « sofia » en double refusé (texte unique)         |
| C3  | ✅       | provenance par valeur : titre « dit », montant « lu » dans le relevé avec la citation, date « déduite »                                                                                                                                        |
| C4  | ✅       | une app et deux types en un seul Changement ; un lot dont la 2ᵉ opération échoue n'écrit rien, l'erreur nomme l'opération (`op: 1`)                                                                                                            |
| C5  | ✅       | propriétaire : appliqué ; proposer : proposé, et refusé dès la proposition s'il est faux ; lecture : `forbidden` ; non-membre : 404 ; « proposer quand même » possible pour qui peut modifier                                                  |
| C6  | ✅       | la personne qui propose ne peut pas accepter ; acceptation par la propriétaire, puis refus d'un autre ; une proposition qui ne colle plus (fiche supprimée entre-temps) est refusée à l'acceptation, rien n'est appliqué, elle reste à refuser |
| C7  | ✅       | annulation en ordre inverse ; refusée avec ce qui a changé (`changed_since`, la fiche ou le type) ; annuler d'abord le Changement récent permet d'annuler l'ancien ; suppression et renommage de type annulés                                  |
| C8  | ✅       | qui (`actor`), pour qui agit l'IA (`agent`), par où (`via`), les mots (`said`), quand, avant et après (`effects`), état                                                                                                                        |
| C9  | ✅       | fiches d'un type, notes, une fiche avec ses deux Changements (créée puis modifiée)                                                                                                                                                             |
| C10 | ✅       | non-membre : 404 ; sous le rôle restreint, rien de visible ; insertion directe refusée par la RLS                                                                                                                                              |
| C11 | ✅       | journal : proposé, appliqué, accepté, refusé, annulé                                                                                                                                                                                           |

Corrigé pendant les tests : l'annulation comparait un numéro de version ; annuler un Changement plus
récent faisait refuser l'annulation d'un plus ancien. Elle compare maintenant le contenu de la fiche
avec l'état que le Changement a laissé.
