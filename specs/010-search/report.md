# 010 · Rapport

Preuve : jouée dans le navigateur sur la base locale (captures dans `proofs/`). Tests : le test
« searches by words across entries, notes and files, accents ignored (spec 010) »
(`features/entries/files.test.ts`) et « search words (spec 010) » (`features/entries/domain.test.ts`).

| #   | Résultat | Preuve                                                                                                                                                                           |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | « legumes oeuvre » trouve « Acheter des LÉGUMES pour Œuvre » ; « atelier zebre » ne trouve rien (test) ; « PEINTRE Salon » (navigateur)                                          |
| C2  | ✅       | « cuisine » trouve deux fichiers par leur nom, `notes-chantier.txt` par son texte lu avec l'extrait, et l'entrée « Refaire la cuisine » (`01`)                                   |
| C3  | ✅ test  | une personne hors de l'espace reçoit 404 ; l'entrée supprimée disparaît ; « Bail de l'atelier » (titre) avant « Cave » (notes)                                                   |
| C4  | ✅       | Ctrl K, flèches puis Entrée ouvrent la fiche du fichier ; Échap ferme la palette sans fermer la fiche ; onglet Search (`04`)                                                     |
| C5  | ✅       | « rappeler le peintre mardi » gardé en note, toast « Noté. · Annuler » (`02`) ; une phrase qui trouve met « Noter » en premier (`03`) ; cleo (lecture) : pas de « Noter » (`04`) |
| C6  | ✅       | Accueil, Notes, Fichiers, Historique, Maison, Projets, Réglages ; pied « dans « Foyer » » (`01`)                                                                                 |
| C7  | ✅       | anglais et 390 px sans débordement (`04`) ; aucune erreur au chargement (les erreurs lues viennent des rechargements à chaud)                                                    |

Corrigé pendant les tests : la requête des fichiers ne typait pas la liste des mots (erreur SQL) ;
le champ de la palette gardait l'anneau de focus ; les extraits longs débordaient, et « note en
attente » était coupé sur téléphone.

Choix assumés, dits franchement :

- La maquette montrait une ligne « proche par le sens » (recherche sémantique). Elle n'est pas
  construite : ce serait promettre ce que le code ne fait pas. La recherche est par mots.
- Pas d'index : la recherche lit les lignes de l'espace à chaque fois. C'est suffisant pour un
  espace personnel (milliers d'entrées) ; un index trigramme viendra si la mesure le demande.
- Les agents de la maquette ne sont pas cherchés : ils arrivent avec la 016.
