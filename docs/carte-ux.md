# Trame : carte UX (avant la maquette)

Écrite le 20/12/2026, avant tout code de maquette. Base : `schemas.html` (architecture validée de mon côté à 100 %),
monde visuel Nettio (`nettio/maquette/index.html`).

## 1. Les personas

| # | Persona | Situation | Ce qu'elle attend de Trame |
|---|---|---|---|
| P1 | L'auteur, au quotidien | Claude et ChatGPT toute la journée, Telegram sur le téléphone, l'ordinateur le soir | Tout retrouver, rien oublier, voir ce que l'IA a fait et le corriger vite |
| P2 | Première fois, non technique | Vient d'ouvrir un compte, n'a jamais entendu « MCP » | Comprendre en 1 minute à quoi ça sert et brancher son IA sans aide |
| P3 | Au téléphone, entre deux choses | Dans le métro, une main | Noter vite, voir ce qui est dû aujourd'hui, valider d'un pouce |
| P4 | En recherche d'emploi | Suit 30 candidatures, relances, entretiens | Une app claire : où en est chaque candidature, quoi relancer |
| P5 | Gère les papiers du foyer | Passeports, assurances, contrats, échéances | Ne jamais rater une échéance, retrouver un document en 5 secondes |

## 2. Les critères (pour chaque écran)

1. Où suis-je ? 2. Que puis-je faire ici ? 3. Quel est mon état (à jour, en attente, erreur) ?
4. Une chose, un seul endroit. 5. L'important d'abord. 6. Ses mots à elle, jamais ceux de la construction
dans le monde « vivre ». 7. Tout en 2 clics. 8. Longueur raisonnable, rien ne déborde.

## 3. Grille par écran

| Écran | Qui arrive | Ses 3 questions | Ce que l'écran répond | États (vide · chargement · erreur · hors ligne) |
|---|---|---|---|---|
| Connexion / inscription | P2 | C'est quoi ? Comment j'entre ? Mes données ? | Promesse en une phrase, e-mail + mot de passe (2 fois à l'inscription, afficher/masquer), oublié, Google, conditions cochées avec liens, FR/EN en haut | erreur de mot de passe dite en clair ; hors ligne : message |
| Aujourd'hui | P1, P3, P5 | Qu'est-ce qui m'attend ? Qu'est-ce qui dérape ? Qu'est-ce que Trame a fait ? | Ma journée (agenda + tâches), Ce qui dérape (échéances, retards), À valider (aperçu), Le reçu du jour | vide : « rien aujourd'hui » + noter ; premier jour : branche ton IA (3 étapes) |
| À valider | P1, P3 | Qu'est-ce qui attend mon oui ? Pourquoi ? Que faire ? | Liste par nature (notes qui attendent ton IA, propositions, valeurs lues, doublons de types), gestes Accepter/Modifier/Refuser, phrase « vide mon inbox » | vide : « tout est rangé » ; erreur : proposition refusée par la garde, raison |
| Chercher (Ctrl K) | tous | Où est… ? Je note vite. J'y vais. | Résultats par mots et par sens avec la source, « Noter » en une touche, aller à un écran | aucun résultat : proposer de noter ; sens indisponible : « par mots seulement » |
| Ma vie › Agenda | P1, P5 | Ma semaine ? Ce qui tombe quand ? | Semaine, tout ce qui est daté à travers les apps, échéances marquées | vide : « rien cette semaine » |
| Ma vie › Tâches | P1, P3 | Quoi faire ? Quoi en retard ? | En retard, aujourd'hui, cette semaine ; case à cocher = un changement annulable | vide ; erreur |
| Ma vie › Documents | P5 | Où est mon passeport ? Copie sur Drive ? | Grille ou liste, genre, app liée, état Drive, recherche | vide : déposer ; Drive déconnecté : une ligne vers Connexions |
| Ma vie › Argent | P1 | Combien ce mois ? Où ça part ? | Chiffres du mois, par catégorie, dernières lignes ; chiffres calculés, jamais estimés | vide : « aucun montant » |
| Ma vie › Personnes | P1 | Qui ? Dernier contact ? Promesses ? | Liste + fiche | vide |
| Une app (Papiers, Candidatures…) | P4, P5 | Où en suis-je ? Quoi ensuite ? Où est X ? | Menu de l'app (Aperçu, types, Activité, À valider), vues en onglets, fiche latérale | app vide : exemple + « ajoute une entrée » |
| Fiche (latérale) | tous | C'est juste ? D'où ça vient ? Qu'est-ce qui suit ? | Valeurs + provenance (dit / lu à vérifier), fichier + Drive, rappels, liens, historique + Annuler | valeur lue non vérifiée : bouton « C'est juste » |
| Construire › Types | P1 (avancé) | Quelle forme ? Quels champs ? Ça casse quoi ? | Éditeur à la Teable : champs, facettes, liens ; changement proposé avec le nombre d'entrées touchées | erreur : doublon de type détecté |
| Construire › Routines | P1 | Qu'est-ce qui tourne ? Quand ? Je mets en pause ? | Liste quand → si → quoi → où, prochaine exécution, Pause | une routine en échec : raison + Réessayer |
| Réglages › Accès | P1 | Qui lit ou écrit à ma place ? Avec quels droits ? Combien ? | Une liste (IA et programmes) : droits, à relire, limite par jour, Pause | accès en pause, limite atteinte |
| Construire › Connexions | P2, P1 | Comment je branche mon IA ? Telegram ? Drive ? | Claude, ChatGPT (adresse MCP à copier, 3 étapes), Telegram (code), Drive, Agenda ; vrais logos ; état | connexion cassée : « À régler » |
| Journal | P1 | Qui a fait quoi ? Je peux annuler ? | Chaque changement : auteur, porte, pourquoi, avant → après, Annuler ; filtres | vide |
| Réglages | P1, P2 | Compte, langue, mes données | Compte, espaces, langue, thème, export Markdown, supprimer le compte | — |
| Dans ton chat (MCP Apps) | P1 | Je vois ce que l'IA a rangé ? Je valide sans quitter ? | Fiche du passeport en MCP App ; lot « vide l'inbox » à cocher | assistant sans MCP Apps : repli texte |
| Téléphone | P3 | Les mêmes réponses à une main | Barre du bas : Aujourd'hui, À valider, Chercher, Ma vie, Apps ; fiche en plein écran ; cibles de 44 px | — |

## 4. Ce que la maquette ne montre pas (dit franchement)

- Les états de chargement et hors ligne sont décrits ici, pas dessinés écran par écran.
- Les données sont fictives (synthétiques), étiquetées comme telles dans la maquette.
- Le contenu des entrées reste dans les mots de la personne : la bascule FR/EN traduit l'interface, pas ses données.

## 5. Élagage (v2, 20/12/2026) : garder l'utile, toutes les fonctions

Question posée à chaque élément : quand la personne arrive, l'aide-t-il à voir ce qu'elle doit faire et ce qui compte ? Sinon, il part ou il fusionne. Aucune fonction n'est perdue : la colonne de droite dit où elle va.

| Avant (v1) | Après (v2) | La fonction va où |
|---|---|---|
| 20 entrées dans la barre latérale | 8 : Accueil, Agenda, les apps, Historique, Réglages | ci-dessous |
| Aujourd'hui + À valider (deux pages) | **Accueil** : « À toi de décider » puis « Aujourd'hui » | une seule page dit quoi faire |
| « Ce qui dérape » (bloc à part) | lignes en tête de « Aujourd'hui » (retard, bientôt) | Accueil |
| Reçu du jour sur l'accueil | une ligne « 7 changements, tous annulables · Historique » | Historique |
| Ma vie › Tâches | les tâches du jour dans Accueil, les datées dans Agenda, chacune dans son app | Accueil, Agenda, apps |
| Ma vie › Documents | la recherche (fichiers et leur texte) + chaque app | Ctrl K, apps |
| Ma vie › Argent | l'app Finances | Finances |
| Ma vie › Personnes | une app Personnes | Personnes |
| Sélecteur d'espace | retiré de l'écran : espaces partagés = plus tard (D6) | — |
| Construire › Types | bouton « Structure » dans chaque app | app |
| Construire › Agents + Connexions | Réglages › Accès (chaque IA et programme avec ses droits, sa limite, sa pause) | Réglages |
| Construire › Routines | Réglages › Routines, écrites en phrases | Réglages |
| Page « Dans ton chat » | aperçu repliable sous Claude dans Connexions | Réglages |
| Bouton Noter + champ Chercher | un seul champ « Noter ou chercher » + bouton Déposer | barre du haut |
| FR/EN, thème, connexion dans la barre du haut | menu du compte (FR/EN reste en haut de la connexion, page d'entrée) | menu du compte |
| Menu interne des apps + Filtrer/Trier/Grouper | onglets de vues + un bouton Filtrer ; tableau groupé par type | app |
| Étiquette « dit » sur chaque valeur | étiquette seulement quand ce n'est pas toi (lu, déduit, à vérifier) | partout |
| Historique complet dans la fiche | replié : « 3 changements » | fiche |
| 8 facettes en cartes | « Ce que Trame fait avec ce type » : interrupteurs en phrases | Structure |

Téléphone : 4 onglets (Accueil, Agenda, Apps, Chercher) ; Historique et Réglages dans le menu du compte.
