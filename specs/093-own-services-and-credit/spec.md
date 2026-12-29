# 093 — Les services de Trame, et leur crédit

Demande du 29/12/2026 : « construis tout ça proprement, le service et ce qui va avec », et « j'espère que la section des
paiements, des frais de service sera bien faite ». Suite de la spec 092.

## Ce que la personne obtient

Sans rien connecter, chaque compte a les **services de Trame** : ils surveillent une valeur sur une page, ou rapportent les
nouveautés d'un site. Si l'installation a une clé de catalogue, ils cherchent aussi dans ce catalogue. Ils se règlent comme les
services connectés, par l'écran, le chat, l'appel ou un assistant.

Chaque passage a un **prix écrit avant**. Un crédit est compris chaque mois ; une recharge s'achète et n'expire pas.
Les services que la personne a connectés elle-même ne sont jamais comptés.

## Comment

- **L'atelier** (`apps/workshop`) : un programme à part, une API (`GET /v1/services`, `GET /v1/services/:name`,
  `POST /v1/services/:name/runs`). Un dossier par service. Il ne connaît ni base, ni compte, ni clé, et n'est ouvert qu'à Trame.
- **Un outil comme les autres** : Trame ajoute l'atelier aux outils de chaque compte. Rien de particulier ailleurs.
- **Le crédit** : retenu avant l'appel, réglé après. Un échec rend tout.

## Écrans

| Écran              | La question de la personne            | Ce qui y répond                                          |
| ------------------ | ------------------------------------- | -------------------------------------------------------- |
| Nouvelle routine   | « Combien ça va me coûter ? »         | L'estimation par mois, et une limite par mois            |
| Réglages › Forfait | « Où est passé mon crédit ? »         | Ce qui reste, ce que chaque routine a coûté, la recharge |
| Administration     | « Est-ce que je perds de l'argent ? » | Ce qui a été payé aux services, ce qui a été compté      |

## Critères

| #   | Réussi si                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------- |
| C1  | L'atelier donne la liste de ses services, avec entrées, sorties et prix ; une demande sans le jeton est refusée         |
| C2  | Surveiller lit un prix (données de la page, balises, texte) ou la valeur près de mots donnés ; rien trouvé est dit      |
| C3  | Rapporter lit un flux RSS, Atom ou JSON, et le trouve à partir de l'adresse d'un site                                   |
| C4  | Une adresse interne est refusée, une page qui interdit la lecture aussi ; temps et taille sont limités                  |
| C5  | La même demande, envoyée deux fois avec le même numéro, ne travaille qu'une fois                                        |
| C6  | Chaque compte a les services de Trame sans rien faire ; ils ne s'enlèvent pas mais se mettent en pause                  |
| C7  | Le prix est retenu avant et réglé après ; un échec ne coûte rien ; deux appels en même temps ne dépassent pas le crédit |
| C8  | Le mois d'abord, la recharge ensuite ; la recharge n'expire pas                                                         |
| C9  | Sans crédit, ou limite de la routine atteinte : rien ne part, et la personne est prévenue une seule fois                |
| C10 | Un service connecté par la personne ne coûte rien à son crédit                                                          |
| C11 | L'estimation par mois est montrée avant d'enregistrer, avec une limite possible                                         |
| C12 | Forfait montre ce qui reste, ce que chaque routine a coûté et la recharge ; Administration montre coût et compté        |
| C13 | La recharge payée ajoute 3 € une seule fois                                                                             |
| C14 | De bout en bout à l'écran : une vraie page et un vrai flux deviennent des fiches. Bureau, téléphone, FR et EN           |
| C15 | Une vraie IA règle un service de Trame à partir d'une phrase                                                            |
| C16 | L'image de production démarre l'atelier avec le reste                                                                   |

## Prix de départ

Gratuit : 0,20 € par mois. Plus : 1 € par mois. Recharge : 3 €. Un passage de surveiller ou rapporter : 0,001 €.
Un appel du catalogue : son prix, un dollar compté un euro, jamais plus de 0,05 € par appel.

## Hors de cette spec

« Envoyer » reste fait par Trame avec les services de la personne : l'atelier n'a jamais ses clés. La banque. Une page qui ne
s'affiche qu'avec un navigateur n'est pas lue.
