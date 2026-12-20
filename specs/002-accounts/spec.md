# 002 · Comptes

Branche `002-accounts`. Critères écrits avant le code, chacun réussi ou échoué. Écrans : ceux de la
maquette (`#auth` : `auth-top`, `auth-card`, `field`, `inp`, `iconbtn`, `check`, `cbx`, `legal`).

## But

Une personne crée son compte par e-mail et mot de passe, se connecte, se déconnecte, retrouve
l'accès si elle a oublié son mot de passe, et a accepté des conditions réelles, datées.

## Critères

| #   | Critère                                                                                                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Créer un compte : e-mail, mot de passe saisi deux fois, case des conditions avec liens vers les vraies pages ; compte créé, acceptation datée et versionnée, session ouverte (cookie httpOnly)        |
| C2  | Refus clairs, traduits : mots de passe différents, mot de passe de moins de 10 caractères, conditions non cochées, e-mail invalide, e-mail déjà pris                                                  |
| C3  | Se connecter avec le bon mot de passe ; un mauvais mot de passe et un e-mail inconnu donnent la même réponse (`invalid_credentials`)                                                                  |
| C4  | Mot de passe oublié : la demande répond toujours pareil (aucune fuite d'existence) ; un vrai e-mail part (Resend) avec un lien d'une heure, à usage unique ; reçu et lu de bout en bout (testmail)    |
| C5  | Nouveau mot de passe : saisi deux fois ; enregistré ; toutes les anciennes sessions fermées ; le lien ne resert pas                                                                                   |
| C6  | Se déconnecter ferme la session                                                                                                                                                                       |
| C7  | Sécurité : mot de passe en scrypt, seule l'empreinte du jeton de session et de réinitialisation est gardée ; RLS forcée : une personne ne lit que son compte ; aucune réponse ne contient d'empreinte |
| C8  | Chaque champ mot de passe a son bouton afficher / masquer                                                                                                                                             |
| C9  | Pages légales réelles et datées (mentions, conditions, confidentialité, cookies), liens en pied de chaque écran d'entrée, contact@kete.digital ; que des faits vérifiés                               |
| C10 | Tout en français et en anglais, choix de langue en haut des écrans d'entrée ; l'e-mail part dans la langue choisie                                                                                    |
| C11 | Nouvelle version des conditions : la personne connectée les accepte à nouveau avant d'entrer                                                                                                          |
| C12 | Le logo mène à l'accueil : la page d'entrée pour un visiteur, l'application pour une personne connectée                                                                                               |
