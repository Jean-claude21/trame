# Aperçus des liens

Ce qu'une adresse web montre avant d'être ouverte : titre, description, site, image (spec 087).

- `domain.ts` : lire ces informations dans une page, choisir l'adresse de l'image.
- `application.ts` : garder l'aperçu d'une adresse par espace, le relire à la demande.
- `ports.ts` : ouvrir une page ou une image publique ; l'adaptateur refuse les adresses internes.
- `server.ts` : `/v1/spaces/:id/previews`.

Règles : une page est lue une fois puis gardée ; l'écran n'appelle jamais le site ; l'image n'est pas
gardée dans la base, seulement son adresse ; un site qui refuse donne un aperçu nu, jamais une erreur ;
un invité ne voit que les aperçus déjà lus des liens qu'on lui montre.
