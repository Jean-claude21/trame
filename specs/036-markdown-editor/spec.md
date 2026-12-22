# 036 · Écrire en voyant le résultat

> Branche `036-markdown-editor`, tirée de `staging`. Décision D-038.

## Pourquoi

Un texte long se lit mis en forme, mais s'écrit dans une zone nue, avec ses dièses et ses étoiles. Pour
cocher une étape, il faut ouvrir la fiche en modification. Une note ne peut pas désigner une autre
entrée. Et un fichier Markdown déposé se lit sans pouvoir se corriger.

## L'écran, par grille

| Question                      | Réponse                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Que vient faire la personne ? | Écrire une note ou un mode d'emploi sans penser à la syntaxe ; cocher une étape ; renvoyer vers une autre entrée |
| Où ?                          | Partout où un texte long s'écrit : fiche, ajout, déplacement, Compétences, fichier `.md` ; le même éditeur       |
| Ce qui se voit                | Titres, gras, listes et cases dans leur forme ; les signes ne reviennent que sur la ligne où l'on écrit          |
| Découverte                    | Une barre courte ; « / » ouvre la même liste ; « [[ » cherche une entrée                                         |
| Clavier                       | Tabulation sort de l'éditeur, Ctrl B, I, K, Ctrl Entrée enregistre                                               |
| Téléphone                     | La barre défile ; l'éditeur peut prendre tout l'écran                                                            |
| Risque                        | Qu'un outil réécrive le texte de l'IA : impossible, le texte gardé est celui qui est tapé, au signe près         |

## Critères (écrits avant le code)

| N°  | Critère                         | Réussi si                                                                                                                 |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | Mise en forme pendant la frappe | Titre, gras, pente, code, lien, liste, case, citation prennent leur forme ; les signes se cachent hors de la ligne active |
| C2  | Sans perte                      | Ouvrir et refermer un texte ne change pas un caractère ; seul ce qui est tapé change                                      |
| C3  | Barre et « / »                  | Les mêmes gestes des deux côtés ; un geste refait s'annule                                                                |
| C4  | Cases en lecture                | Cocher dans une fiche ou une compétence écrit un Changement annulable, sur la bonne ligne                                 |
| C5  | Liens d'entrée                  | « [[ » cherche et insère ; le lien ouvre l'entrée ; elle montre la note dans « Liées ici »                                |
| C6  | Collage                         | Un extrait de page web devient du Markdown ; rien de ce qui est collé ne s'exécute                                        |
| C7  | Un seul éditeur                 | Fiche, ajout, Compétences, fichier `.md` (une nouvelle version, l'ancienne gardée)                                        |
| C8  | Accessible                      | Étiquette lue, Tabulation sort, raccourcis ; téléphone sans débordement                                                   |
| C9  | Léger                           | L'éditeur n'est chargé que quand on écrit                                                                                 |
| C10 | L'IA le sait                    | Le connecteur dit que les textes longs sont en Markdown et comment désigner une entrée                                    |
| C11 | Rien ne régresse                | Suite et contrôles verts ; français et anglais                                                                            |

## Hors champ

Écriture à plusieurs en même temps, images collées dans le texte (un fichier se joint par son champ).

## Rapport

| N°  | Résultat | Preuve                                                                                                                       |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réussi   | `writing.test.tsx` compare ce qui se voit, ligne active ou non ; frappe réelle dans la console (`02`)                        |
| C2  | Réussi   | La valeur enregistrée relue par l'API est exactement ce qui a été tapé ; l'éditeur ne convertit jamais                       |
| C3  | Réussi   | Barre et « / » viennent d'une seule liste (`01`) ; tests : gras, titre, liste refaits s'annulent                             |
| C4  | Réussi   | Fiche et compétence : case cochée en lecture, un Changement, « Annuler » la décoche ; seule la bonne ligne change            |
| C5  | Réussi   | « [[Pièce » propose les entrées (`02`) ; le lien ouvre la fiche, qui montre la note (`03`) ; test sur base                   |
| C6  | Réussi   | Titre, gras, lien, liste imbriquée, tableau, code convertis (`04`) ; le `<script>` collé disparaît                           |
| C7  | Réussi   | Fiche, ajout, Compétences (`06`), `essai.md` (`05`) : version 2 créée, version 1 gardée                                      |
| C8  | Réussi   | Tabulation mène à « Enregistrer » ; Ctrl Entrée enregistre ; 375 px sans débordement, boutons de 38 px, texte à 16 px (`07`) |
| C9  | Réussi   | Version construite : l'éditeur est un fichier à part (183 Ko compressés), appelé seulement par le champ d'écriture           |
| C10 | Réussi   | Les instructions du connecteur disent Markdown et `[titre](trame:<id>)`                                                      |
| C11 | Réussi   | Suite complète et contrôles verts ; français et anglais                                                                      |

Défauts trouvés et corrigés en route :

1. Une note sans titre s'appelait « # Remise en route Voir \*\*avant\*\*… ». Cinq endroits nommaient les
   entrées chacun à leur façon, dont « Liées ici » qui disait « Sans titre ». Il n'y en a plus qu'un.
2. Un bloc de code collé contre un texte existant avalait la suite. Un bloc est maintenant séparé.
3. Une liste imbriquée sur trois niveaux s'affichait sur deux.

Non vérifié : la frappe et le collage sur un vrai téléphone (écran simulé seulement), et un lecteur
d'écran réel.
