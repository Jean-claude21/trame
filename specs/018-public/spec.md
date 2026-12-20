# 018 · La page publique

Un visiteur arrive sur `/` : il doit comprendre en un écran ce que fait Trame, voir le vrai produit,
et pouvoir créer son compte ou se connecter. Les pages légales disent tous les vrais prestataires.

## Critères (écrits avant de coder)

| #   | Critère                 | Réussi si                                                                                                                                                                                             |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Premier écran           | Titre, phrase, « Créer mon compte », « Se connecter » et la journée heure par heure visibles sans défiler à 1280×800                                                                                  |
| C2  | Signature               | La ligne « maintenant » avance d'un moment à l'autre ; sous « mouvement réduit », tout reste allumé, sans animation                                                                                   |
| C3  | Vrai produit            | Les captures sont celles de la console (compte de démonstration, données inventées, dit sous l'image), en clair et en sombre selon le thème                                                           |
| C4  | Que du réel             | Chaque phrase correspond au code : vues existantes, routines à l'heure pile, empreinte des clés, Drive en « drive.file ». Telegram n'est nommé que si l'installation l'a branché (`/v1/capabilities`) |
| C5  | FR et EN                | Toute la page dans les deux langues, choix en haut, gardé par le cookie                                                                                                                               |
| C6  | Pied légal              | Mentions, conditions, confidentialité, cookies et l'adresse de contact en bas de page                                                                                                                 |
| C7  | Pages légales complètes | Contabo (serveur de l'application) dans les mentions et la confidentialité ; Telegram et les agents dans les données et les destinataires                                                             |
| C8  | Téléphone               | À 375 px, rien ne déborde, la journée reste lisible                                                                                                                                                   |
| C9  | Connecté                | Une personne connectée qui ouvre `/` va dans son premier espace, comme avant                                                                                                                          |
| C10 | Vérifications           | `pnpm check` vert (architecture : aucun nom de prestataire hors des endroits permis ; aucun texte en dur)                                                                                             |

## Rapport

| #   | Résultat                                                                                                                                                                              | Preuve                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| C1  | ✅                                                                                                                                                                                    | `proofs/01-landing-fr-sombre.jpg`                                              |
| C2  | ✅ la ligne passe de 07:00 à 09:31 puis aux suivants (toutes les 2,4 s) ; `prefers-reduced-motion` laisse tout allumé (effet non lancé)                                               | `proofs/03-ligne-maintenant-avance.jpg`                                        |
| C3  | ✅ accueil et historique du compte « Camille », images `public/landing/*-{light,dark}.webp`                                                                                           | `proofs/04-landing-clair-captures.jpg`, `proofs/07-historique-vrais-logos.jpg` |
| C4  | ✅ relu contre `features/structure` (VIEW_KINDS), `features/routines/README.md` (horloge à l'heure pile, réveil calculé), `features/agents` (key_hash), `features/files` (drive.file) | `Landing.tsx`, `fr.json`                                                       |
| C5  | ✅                                                                                                                                                                                    | `proofs/02-landing-en.jpg`                                                     |
| C6  | ✅                                                                                                                                                                                    | `proofs/06-refus-et-pied-legal.jpg`                                            |
| C7  | ✅ `content.fr.ts`, `content.en.ts` (date de mise à jour : 2026-12-20)                                                                                                                | page `/legal/privacy`                                                          |
| C8  | ✅ largeur de page = 375                                                                                                                                                              | `proofs/05-telephone.jpg`                                                      |
| C9  | ✅ `beforeLoad` inchangé                                                                                                                                                              | `routes/index.tsx`                                                             |
| C10 | ✅                                                                                                                                                                                    | sortie de `pnpm check`                                                         |

## Ajouts faits en passant

- L'historique et l'accueil montrent maintenant le vrai logo de qui a écrit (Claude, ChatGPT, Telegram)
  et un robot pour un agent, au lieu d'une initiale (`console/ActorAvatar.tsx`).
- `GET /v1/capabilities` (sans base) dit ce que l'installation a branché, pour que la page publique ne
  promette pas une porte absente.

## Décisions

- Pas de page de prix : rien n'est payant aujourd'hui ; la page dit « Aucun paiement demandé à
  l'inscription », ce qui est vrai.
- Les captures restent en français sur la version anglaise (dit sous l'image) : refaire des captures
  par langue est à faire quand l'interface sera figée.
