# 011 · Rapport

Preuve : tests sur une vraie base (`features/data/data.test.ts`, 3 tests ; `packages/platform`),
essai dans le navigateur sur la base locale, captures dans `proofs/`.

| #   | Résultat | Preuve                                                                                                                                                                                               |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | test : Toi, IA et agents, Membres, Routines vide, par app ; navigateur : « IA et agents » ne garde que Claude ; Projets (`01`, `02`)                                                                 |
| C2  | ✅ test  | `before` renvoie exactement la suite ; « Rien pour ce filtre. » quand le filtre est vide ; le bouton « Voir plus » paraît après 50 lignes                                                            |
| C3  | ✅       | nom modifié (« Ada Lovelace »), e-mail et « conditions acceptées le 20/12/2026 », langue, thème, exporter, se déconnecter, supprimer (`03`, `08`)                                                    |
| C4  | ✅       | test : fiche `Moi/Logement/Bail/Bail atelier.md` avec repères, « Loyer : 850.00 EUR », lien vers `../../Fichiers/bail.txt` ; notes ; historique ; espaces partagés lus. Navigateur : `.zip` de 38 Ko |
| C5  | ✅       | « supprimer » en minuscules laisse le bouton éteint ; compte de test supprimé : session fermée, connexion refusée, note sur la connexion (`05`, `06`)                                                |
| C6  | ✅       | Ada, dernière propriétaire de Foyer : refus qui nomme Foyer, rien n'est défait (`04`) ; test : l'espace partagé reste, son créateur devient inconnu                                                  |
| C7  | ✅ test  | les changements de la personne gardent leur contenu, sans nom (« Compte supprimé ») ; son journal est effacé ; une ligne `account.deleted` sans nom                                                  |
| C8  | ✅       | anglais et 390 px sans débordement (`07`, `08`) ; « Tes droits » et « Your rights » décrivent l'export et la suppression                                                                             |

Trouvé et corrigé pendant le travail :

- **Un compte supprimé aurait effacé les espaces partagés qu'il avait créés** (clé `created_by` en
  cascade). Corrigé par la migration `spaces/0002` : le créateur devient inconnu, l'espace reste.
- **La page de confidentialité promettait le journal « tant que ton compte existe »**, mais le
  journal refuse tout effacement. La migration `platform/0002` permet d'effacer, dans la seule
  transaction de suppression, les lignes du compte supprimé ; tout autre effacement reste refusé
  (testé).
- Date des conditions en jour relatif, flèche trompeuse sur « Exporter », erreur grise dans la
  fenêtre : corrigés.

Choix assumés, dits franchement :

- L'import d'un dossier Markdown, présent dans la maquette, n'est pas dans cette spec : la feuille
  de route le met avec la migration (020). L'export écrit déjà les repères (`trame_id`) qui
  permettront de ne rien ajouter deux fois.
- Les originaux sont copiés dans l'export jusqu'à 250 Mo ; au-delà, ils sont listés dans
  `Fichiers/_Original introuvable ou trop lourd pour l'export.md`.
- Pas de mot de passe demandé pour supprimer : la maquette demande le mot écrit, et la session est
  déjà protégée (même origine, cookie `HttpOnly`).
