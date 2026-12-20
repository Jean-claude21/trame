# 015 · Telegram

Branche `015-telegram`. Critères écrits avant les tests. Ce que montrent la maquette (Réglages ›
Services : Telegram, code à envoyer au bot, espace d'arrivée ; accueil « Relier Telegram ») et les
décisions : ce qui arrive sans IA attend comme une note ; l'IA de la personne range ensuite
(« vide mon inbox »). Le canal s'appelle `messenger` dans le code ; Telegram est son adaptateur.

Décisions de la spec (D-015) : Telegram parle à Trame par **webhook** (jamais d'interrogation, la base
dort), vérifié par un secret d'en-tête ; relier se fait par un code à usage unique de dix minutes ;
une personne relie un seul compte Telegram et choisit l'espace d'arrivée.

## Critères

| #   | Critère                                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Réglages › Services : « Relier Telegram » donne un lien vers le bot et un code (dix minutes, une fois) ; envoyer le code relie le compte ; l'état « relié » s'affiche |
| C2  | Un texte envoyé devient une note de l'espace choisi, signée « Telegram », visible dans Notes et l'historique ; le bot répond « Gardé »                                |
| C3  | Une photo ou un document est déposé comme fichier (Drive ou dossier local) avec sa légende en note ; sans stockage de fichiers, le bot le dit franchement             |
| C4  | Un message d'un compte Telegram non relié ne crée rien ; le bot explique comment relier                                                                               |
| C5  | Le webhook refuse une requête sans le bon secret (401) ; un même message reçu deux fois ne crée qu'une note                                                           |
| C6  | Une routine peut envoyer sur Telegram ; sans Telegram relié, elle échoue en disant pourquoi                                                                           |
| C7  | Changer l'espace d'arrivée, délier : en un geste ; un message après déliaison ne crée rien                                                                            |
| C8  | Sans clé de bot, rien ne casse : la section dit que Telegram n'est pas encore branché sur cette installation                                                          |
| C9  | Console FR/EN, bureau et 390 px ; accueil : l'étape « Relier Telegram » est cochée une fois relié                                                                     |
