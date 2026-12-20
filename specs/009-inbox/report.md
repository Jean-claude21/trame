# 009 · Rapport

Preuve : jouée dans le navigateur sur la base locale. Deux notes envoyées « par le chat » (via
`chat`, agent Claude) ; l'une rangée depuis l'écran Notes dans Projets, annulée depuis l'historique,
puis rangée depuis sa fiche dans Maison · Achat. Captures dans `proofs/`. Tests : 106 au vert, dont
« files a note as a typed entry in place, undoable, also under a new type (spec 009) »
(`features/entries/entries.test.ts`).

| #   | Résultat | Preuve                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| C1  | ✅       | même identité, deux changements dans l'historique de l'entrée (`03`) ; titre exigé : `value_required` (test)              |
| C2  | ✅       | annulé depuis l'historique, la note revient avec son texte (`04`) ; `note_already_filed` (test)                           |
| C3  | ✅ test  | bob propose « créer le type + ranger » ; la note reste une note jusqu'à l'accord, puis est rangée dans le type créé       |
| C4  | ✅       | cartes avec texte et date, « Ranger moi-même », « Jeter » (`01`) ; titre et montant repris (« 1 250 € » → 1250) (`02`)    |
| C5  | ✅       | « Ranger moi-même » dans la fiche ; après rangement la fiche s'affiche comme un Achat (`05`)                              |
| C6  | ✅       | « Toi · range la note « Peinture salon » dans Projet » (`03`)                                                             |
| C7  | ✅       | cleo : aucun bouton, anglais (`06`) ; 390 px sans débordement ; erreurs de la console seulement des rechargements à chaud |

Corrigé pendant les tests : le montant « 1 250 € » était lu 250 (les milliers groupés par espace sont
maintenant compris).

Reste ouvert : « vide mon inbox » est un geste de l'IA. Il arrive avec le connecteur (012), qui
enverra des `note.file` en un seul Changement ; l'écran ne l'annonce pas avant qu'il existe. La
lecture du montant est une simple expression : pas de test unitaire, la configuration des tests ne
couvre pas encore `apps/web`.
