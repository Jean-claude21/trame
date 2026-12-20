# 006 · Rapport

Preuve : la console jouée dans le navigateur sur la base locale, avec trois personnes : ada
(propriétaire), bob (proposer), cleo (lire). Les captures sont dans `proofs/`. Tests : 94 au vert,
dont le nouveau test du tuyau sur les renvois entre opérations (`features/entries/entries.test.ts`).

| #   | Résultat | Preuve                                                                                                                                                |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | `/` mène ada dans son espace personnel ; le logo mène à l'accueil ; un espace inconnu répond 404 « Espace introuvable »                               |
| C2  | ✅       | barre latérale, sélecteur (liste, « Nouvel espace » → Foyer), menu du compte, barre du bas sur téléphone (`c2-new-space.jpg`, `c11-phone-*`)          |
| C3  | ✅       | Accueil : note en attente, échéance « Passeport » dans 10 jours, compte des changements ; ada accepte la proposition de bob (`c3-*`)                  |
| C4  | ✅       | « Papiers » + type « Papier » (date d'échéance, montant) en un seul Changement (`c4-new-app-form.jpg`)                                                |
| C5  | ✅       | tableau par type, total des montants, « Ajouter » ouvre le panneau (`c5-c6-app-table-and-sheet.jpg`)                                                  |
| C6  | ✅       | fiche mise en forme (30/12/2026, 86,50 €), histoire, Modifier (95 €), Annuler depuis le message (120 € → 95 €)                                        |
| C7  | ✅       | note créée, fiche épurée (seulement le texte)                                                                                                         |
| C8  | ✅       | historique : qui, quoi, par où, heure, Annuler ; l'app ratée annulée, état « annulé » (`c8-history-undo.jpg`)                                         |
| C9  | ✅       | invitations de bob (proposer) et cleo (lire) par e-mail local, liste en attente, rôles modifiables (`c9-settings-invite.jpg`)                         |
| C10 | ✅       | bob : « Proposer », « Propositions en attente », pas de « Nouvelle app » ; cleo : aucun bouton d'écriture, seulement « Partir de l'espace » (`c10-*`) |
| C11 | ✅       | anglais complet ; 390 px sans débordement, cibles ≥ 44 px ; aucune erreur dans la console du navigateur après rechargement                            |

Corrigé pendant les tests :

- Le tuyau ne savait pas relier un type à une app créée dans le même Changement : le type naissait
  sans app. Ajout de `appOp` (type → app créée plus tôt dans le lot) et `typeOp` (fiche → type créé
  plus tôt), utiles aussi à l'IA.
- Côté « proposer », l'Accueil disait « attend ton accord » et « Toi propose » : il dit maintenant
  « Propositions en attente », et chaque ligne écrit « Toi · ajoute « Lave-linge » · Achat ».
- Le message « Annuler » durait 5 s : 8 s, et il reste tant que la souris ou le focus est dessus.
- Montants en saisie avec la virgule en français ; liens-boutons sans soulignement ; barre du bas
  stylée pour des liens ; script de thème émis une fois (plus d'avertissement React).
- Le test des messages accepte les pluriels (`plural`) et vérifie chaque forme.
