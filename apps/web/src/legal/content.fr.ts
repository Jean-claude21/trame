import type { LegalPages } from './content.ts';

// The legal pages in French. Same pages and sections as content.en.ts.
export const legalFr: LegalPages = {
  notice: {
    title: 'Mentions légales',
    lead: 'Qui édite Trame, où sont gardées tes données, et comment nous joindre.',
    sections: [
      {
        id: 'editeur',
        title: 'Éditeur',
        html: `<p>Trame est un service en ligne pour ranger et retrouver ce qui compte dans ta vie. Il est édité par <strong>Kete</strong> (<a href="https://kete.digital">kete.digital</a>), activité exercée en indépendant.</p>
<ul><li><strong>Contact :</strong> <a href="mailto:contact@kete.digital">contact@kete.digital</a></li></ul>`,
      },
      {
        id: 'hebergement',
        title: 'Hébergement',
        html: `<ul><li><strong>Base de données :</strong> Neon, Inc. Les données sont stockées dans un centre de données situé à Francfort, en Allemagne (Union européenne).</li>
<li><strong>Serveur de l’application :</strong> Contabo GmbH, Aschauer Straße 32a, 81549 Munich, Allemagne.</li>
<li><strong>Envoi des e-mails :</strong> Resend, Inc.</li>
<li><strong>Paiement :</strong> Chariow, qui encaisse les achats pour Trame.</li></ul>`,
      },
      {
        id: 'propriete',
        title: 'Propriété intellectuelle',
        html: '<p>Le nom Trame, les textes, l’interface et le code de Trame appartiennent à Kete. Ce que tu ranges dans Trame t’appartient. Voir les <a href="/legal/terms">conditions d’utilisation</a>.</p>',
      },
      {
        id: 'signaler',
        title: 'Signaler un contenu ou une faille',
        html: '<p>Pour signaler un contenu illicite ou une faille de sécurité, écris à <a href="mailto:contact@kete.digital">contact@kete.digital</a> en décrivant le problème.</p>',
      },
    ],
  },
  terms: {
    title: 'Conditions d’utilisation',
    lead: 'Les règles entre Kete, qui édite Trame, et toi qui l’utilises. Elles s’appliquent dès la création de ton compte.',
    sections: [
      {
        id: 'acces',
        title: 'Accès au service',
        html: '<p>On entre dans Trame avec une adresse e-mail et un mot de passe, ou avec son compte Google. Tu dois avoir l’âge requis par la loi de ton pays pour accepter ces conditions.</p>',
      },
      {
        id: 'forfaits',
        title: 'Forfaits et paiement',
        html: `<p>Trame a un forfait gratuit, sans limite de durée, et un forfait payant, Plus, quand il est proposé dans Réglages › Forfait. Le contenu et le prix de chacun y sont affichés avant l’achat.</p>
<ul>
<li><strong>Une période, sans renouvellement :</strong> tu paies une période à l’avance. Rien n’est débité ensuite sans un nouvel achat de ta part. Trame te prévient par e-mail sept jours avant la fin.</li>
<li><strong>Payer plus tôt :</strong> la nouvelle période commence quand l’actuelle finit.</li>
<li><strong>À la fin :</strong> tu reviens au forfait gratuit. Rien n’est effacé ; tu ne peux plus ajouter au-delà de ses limites.</li>
<li><strong>Minutes d’appel :</strong> celles de ton forfait valent pour le mois ; celles que tu achètes en plus n’expirent pas.</li>
<li><strong>Le paiement</strong> se fait sur la page de Chariow, qui encaisse pour Trame. Trame ne reçoit jamais tes coordonnées bancaires.</li>
<li><strong>Un achat par erreur, une rétractation ou un remboursement :</strong> écris à <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Les droits que la loi de ton pays te donne s’appliquent toujours.</li>
</ul>`,
      },
      {
        id: 'compte',
        title: 'Ton compte',
        html: '<p>Ton compte est personnel. Garde ton mot de passe pour toi ; si tu penses que quelqu’un d’autre le connaît, change-le avec « Mot de passe oublié » et écris-nous. Tu t’engages à ne pas utiliser Trame pour un usage illégal, pour nuire à d’autres personnes ou pour attaquer le service.</p>',
      },
      {
        id: 'donnees',
        title: 'Tes données',
        html: '<p>Ce que tu ranges dans Trame t’appartient. Kete ne s’en sert que pour faire marcher Trame pour toi. La <a href="/legal/privacy">politique de confidentialité</a> dit ce que Trame garde et pourquoi.</p>',
      },
      {
        id: 'disponibilite',
        title: 'Disponibilité et responsabilité',
        html: '<p>Kete fait de son mieux pour que Trame fonctionne sans interruption, sans pouvoir le garantir. Kete répond des dommages directs causés par un manquement prouvé à ses obligations, et ne répond pas des dommages indirects.</p>',
      },
      {
        id: 'fin',
        title: 'Fin du compte',
        html: '<p>Tu peux supprimer ton compte à tout moment dans Réglages › Compte, ou le demander à <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Une période payée en cours s’arrête alors avec lui. Kete peut fermer un compte utilisé contre ces conditions, après t’avoir prévenu quand c’est possible.</p>',
      },
      {
        id: 'modification',
        title: 'Modification des conditions',
        html: '<p>Kete peut faire évoluer ces conditions. La nouvelle version est datée et te sera présentée à ta prochaine visite : tu l’acceptes pour continuer, ou tu demandes la suppression de ton compte.</p>',
      },
      {
        id: 'droit',
        title: 'Droit applicable et litiges',
        html: '<p>Ces conditions sont régies par le droit du pays où Kete exerce son activité, sous réserve des règles impératives de ton pays. En cas de désaccord, nous cherchons d’abord une solution amiable pendant 30 jours.</p>',
      },
    ],
  },
  privacy: {
    title: 'Politique de confidentialité',
    lead: 'Ce que Trame garde sur toi, pourquoi, et à qui il le confie. Cette page décrit ce que Trame fait vraiment aujourd’hui.',
    sections: [
      {
        id: 'responsable',
        title: 'Qui est responsable de tes données',
        html: '<p>Kete, qui édite Trame. Pour toute question sur tes données : <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'donnees',
        title: 'Les données que Trame garde',
        html: `<ul>
<li><strong>Ton adresse e-mail</strong>, pour te connecter et t’envoyer le lien de nouveau mot de passe quand tu le demandes.</li>
<li><strong>Ton mot de passe</strong>, jamais en clair : seulement son empreinte (scrypt).</li>
<li><strong>Ton compte Google</strong>, si tu choisis « Continuer avec Google » : son adresse, ton nom et l’identifiant que Google lui donne, pour t’ouvrir ton compte Trame. Trame ne reçoit ni ton mot de passe Google ni l’accès à tes données.</li>
<li><strong>Ta langue</strong>, ta mascotte et ton rôle (membre ou administrateur).</li>
<li><strong>Ta photo</strong>, si tu en donnes une : réduite sur ton appareil avant d’être envoyée, vue par les seuls membres de tes espaces partagés, effacée quand tu la retires ou que tu supprimes ton compte.</li>
<li><strong>Tes achats :</strong> l’offre, le montant, la date et le numéro de la vente chez Chariow, la fin de ta période et tes minutes d’appel. Le nom, le téléphone et le pays demandés pour payer sont transmis à Chariow et ne sont pas gardés par Trame.</li>
<li><strong>Ton acceptation des conditions :</strong> la version acceptée et sa date.</li>
<li><strong>Tes sessions :</strong> une empreinte de chaque session ouverte et sa date de fin, jamais la session elle-même.</li>
<li><strong>Les liens de nouveau mot de passe :</strong> une empreinte de chaque lien, valable une heure et une seule fois.</li>
<li><strong>Le journal :</strong> la création du compte, les connexions, les demandes de nouveau mot de passe et l’acceptation des conditions, datées.</li>
<li><strong>Ce que tu ranges dans tes espaces :</strong> apps, types, entrées, vues et l’historique de chaque changement (qui, quand, par quel moyen), visibles des membres de l’espace selon leur rôle. Quand aucun mot connu ne dit quelle image donner à un sujet, une liste ou une catégorie, son nom seul est lu une fois par l’IA de Trame ; rien ne part si tu lui as demandé de ne pas lire tes listes.</li>
<li><strong>Tes fichiers :</strong> les originaux restent dans ton Google Drive (Mon Drive › Trame). Trame garde leur nom, leur taille, leur empreinte (SHA-256), leur emplacement dans le Drive, le texte lu dans les fichiers texte et PDF, et leurs versions.</li>
<li><strong>Le lien avec ton Drive :</strong> l’adresse du compte Google et un jeton d’accès chiffré. Trame ne voit que les fichiers qu’il a créés lui-même (autorisation « drive.file ») et ne supprime jamais un fichier que tu as déposé. Si tu allumes la copie rangée, il écrit chaque nuit tes fiches dans un dossier de ton Drive, et met à la corbeille celles de ses copies qui n’ont plus de fiche.</li>
<li><strong>Le lien avec ton Google Agenda</strong>, si tu le branches : l’adresse du compte Google et un jeton d’accès chiffré (autorisations « calendar.events » et « calendar.calendarlist.readonly »), et les calendriers que tu coches. Trame lit la liste de tes calendriers, puis les événements de ceux que tu as cochés, quand tu ouvres l’agenda et pour ton message du matin, et n’en garde aucun, sauf si tu choisis de synchroniser une collection : le titre et la date de ses fiches s’écrivent alors dans ton agenda et, si tu le demandes, le titre et la date de tes événements deviennent des fiches de cette collection.</li>
<li><strong>Les listes que tu relies à un autre outil</strong> (Google Tasks, un dossier de ton Google Drive, Todoist, Notion) : l’endroit que tu choisis, ce qu’il contient au dernier passage, et, pour Todoist et Notion, la clé que tu colles, chiffrée. Trame ne lit que cet endroit, et n’y écrit que si tu le demandes. Arrêter efface ce lien ; retirer la clé l’efface.</li>
<li><strong>Tes comptes en banque</strong>, si tu en ouvres un : tu donnes ton accord sur la page de ta banque, et Trame garde cet accord chiffré, avec le nom de la banque et de tes comptes et une empreinte de leurs numéros, jamais les numéros. Trame lit le solde et les opérations, et ne peut ni payer ni virer. Ce que la page de ta banque montre n’est pas gardé. Pour une liste que tu relies, Trame garde les opérations qui y entrent et celles qui attendent ta réponse. Fermer l’accord l’efface, chez la banque aussi.</li>
<li><strong>Tes boîtes mail</strong>, si tu en relies : leur adresse et le mot de passe d’application ou le jeton d’accès, chiffrés. Pour chaque mail lu, Trame garde l’expéditeur, l’objet, la date et, s’il compte, un résumé, une réponse préparée et la fiche liée. Le texte n’est pas gardé : il est relu dans ta boîte quand tu l’ouvres. Trame lit tes boîtes quand tu ouvres le courrier ou l’accueil, quand tu le lui demandes et quand une de tes routines le fait. Quand tu ajoutes une boîte, le domaine de ton adresse (ce qui suit le @) est envoyé à l’annuaire public de Thunderbird pour trouver ses serveurs.</li>
<li><strong>Tes conversations avec l’IA de Trame :</strong> tes demandes, ses réponses et ce qu’elle a dessiné, en texte, jusqu’à ce que tu les supprimes ; le temps et le coût utilisés chaque jour.</li>
<li><strong>Les IA que tu connectes</strong> (Claude, ChatGPT…) : leur nom, le droit que tu leur donnes, la date de connexion et de dernière utilisation, et des empreintes de leurs jetons (une heure pour l’accès, trente jours pour le renouvellement). Ce qu’une IA lit dans Trame passe ensuite par le service de cette IA, sous ton propre compte chez elle et selon ses conditions.</li>
<li><strong>Le lien avec Telegram</strong>, si tu le relies : le numéro de ta conversation avec le bot de Trame et l’espace où arrivent tes messages ; le code de liaison n’est gardé que sous forme d’empreinte, dix minutes au plus ; le numéro de chaque message reçu, sept jours, pour ne pas le compter deux fois. Ce que tu envoies au bot (texte, photo, document, message vocal) devient une note de ton espace ; un message vocal est d’abord mis par écrit par Google Gemini.</li>
<li><strong>Tes appareils</strong>, si tu y reçois tes rappels : leur nom (navigateur et système), l’adresse d’envoi et les clés que le navigateur donne, la date du dernier envoi. Un appareil retiré, ou qui n’existe plus, est effacé.</li>
<li><strong>Les accès que tu donnes</strong> (tes IA et tes programmes) : leur nom, leurs droits, leur limite par jour, l’empreinte de leur clé (jamais la clé elle-même) et le compte de leurs appels du jour.</li>
</ul>`,
      },
      {
        id: 'pourquoi',
        title: 'Pourquoi',
        html: '<p>Pour t’ouvrir ton compte, le protéger, te permettre de retrouver l’accès et prouver ton accord aux conditions. Rien d’autre : pas de publicité, pas de revente, pas de mesure d’audience.</p>',
      },
      {
        id: 'duree',
        title: 'Combien de temps',
        html: '<p>Ton compte et son journal tant que ton compte existe. Un achat reste noté après la suppression du compte, sans ton nom ni ton adresse, pour la comptabilité. Un fichier retiré de Trame y reste noté (pour pouvoir l’annuler) ; son original n’est jamais supprimé de ton Drive par Trame. Une session dure 30 jours au plus ; une session expirée est effacée à la connexion suivante de n’importe qui. Un lien de nouveau mot de passe est effacé quand un autre est demandé. Chaque nuit, une copie de toute la base est gardée sur le serveur de l’application pour pouvoir réparer une panne : ce que tu supprimes en disparaît au bout de 14 jours environ.</p>',
      },
      {
        id: 'acces',
        title: 'Qui y a accès',
        html: `<ul>
<li><strong>Contabo GmbH</strong>, qui héberge le serveur de l’application à Munich (Allemagne).</li>
<li><strong>Neon, Inc.</strong>, qui héberge la base de données de Trame à Francfort (Allemagne).</li>
<li><strong>Resend, Inc.</strong>, qui envoie les e-mails de Trame : il reçoit ton adresse et le contenu de l’e-mail.</li>
<li><strong>Enable Banking Oy</strong> (Espoo, Finlande), prestataire d’accès aux comptes agréé, seulement si tu ouvres une banque : il transmet ton accord à la banque, puis tes soldes et tes opérations à Trame. Quand tu regardes tes comptes, il reçoit aussi ton adresse IP et le nom de ton navigateur, que les banques demandent. Si tu choisis une catégorie proposée par Trame, seul le nom de chaque opération jamais vue est lu par l’IA, jamais son montant, sa date ni ton compte.</li>
<li><strong>Google LLC</strong>, si tu branches ton Drive : les originaux de tes fichiers y sont rangés, dans ton propre compte. Débrancher le Drive efface la clé gardée par Trame ; les fichiers restent dans ton Drive.</li>
<li><strong>Google LLC</strong>, si tu branches ton Google Agenda : Trame y lit tes événements, et n’y écrit que les fiches des collections que tu choisis de synchroniser. Débrancher l’agenda efface la clé gardée par Trame ; l’accès est retiré chez Google quand plus aucun de tes services Google (agenda ou Drive) n’est branché, car Google retire tout d’un seul coup.</li>
<li><strong>OpenAI</strong>, si tu demandes quelque chose à l’IA de Trame : il reçoit ta demande et ce qu’il faut lire dans ton espace pour y répondre. Il reçoit aussi les photos et les fichiers que tu donnes dans la conversation, pour les lire : Trame les garde une heure au plus en mémoire, et ce qui y a été lu reste dans la conversation jusqu’à ce que tu l’effaces. Une photo ou un scan déjà rangé lui est aussi envoyé quand toi, ou une IA que tu as branchée, demandez à le lire ; ses mots restent ensuite avec le fichier. Quand l’IA cherche sur internet, seule la question part, sans rien de ton espace : un nom de membre, une adresse e-mail ou un numéro la fait refuser. Trame lui demande de ne pas conserver la réponse. Si tu relies une boîte mail, il reçoit le texte des nouveaux mails pour les trier et préparer tes réponses. Si tu allumes le rangement quotidien, il reçoit aussi chaque jour tes notes à ranger et la structure de ton espace.</li>
<li><strong>Le fournisseur de ton IA</strong> (OpenAI, Anthropic, Google, ou un routeur comme RodiumAi, OpenRouter ou Vercel, ou le service dont tu donnes l’adresse), seulement si tu mets ta propre clé dans Mon IA : il reçoit alors, à la place de l’IA de Trame, ce qui est décrit ci-dessus, selon ton contrat avec lui. Un routeur transmet ces données au fabricant du modèle choisi, et parfois à un petit modèle d’OpenAI pour lire une image ou chercher sur Internet. Ta clé est chiffrée chez nous, jamais réaffichée, et effacée quand tu reviens à l’IA de Trame ou que tu supprimes ton compte. Les appels et les messages vocaux restent traités comme décrit sur cette page pour la voix de Trame.</li>
<li><strong>Google LLC</strong>, si tu parles à Trame à voix haute : ta voix, prise par ton navigateur, va directement à son service Gemini, avec ce qu’il faut de ton espace pour répondre. Si tu ouvres ta caméra pendant l’appel, ce qu’elle voit y va aussi, une image par seconde au plus, jusqu’à ce que tu la fermes ou coupes le micro. Trame ne reçoit ni ne garde aucun enregistrement ni aucune de ces images ; seuls le texte de la conversation et les photos prises pendant l’appel, par toi ou à ta demande, sont gardés. Un message vocal envoyé au bot Telegram passe aussi par Gemini, pour être mis par écrit.</li>
<li><strong>Agent37</strong>, si Trame ouvre un site pour toi : il fait tourner, dans l’Union européenne, le navigateur gardé pour toi seul. Les pages ouvertes y passent, et tes connexions aux sites y restent jusqu’à ce que tu les oublies dans Réglages › Comptes reliés, que tu supprimes ton compte, ou que 30 jours passent sans l’utiliser. Ce que tu tapes quand tu as la main va droit à ce navigateur : le serveur de Trame ne le reçoit pas, et son IA ne lit rien pendant ce temps. Il fait aussi tourner, à part, l’ordinateur qui exécute pour toi les programmes que Trame écrit : les fichiers que tu lui donnes y passent, sans accès à internet, et y restent 30 jours au plus, ou jusqu’à ce que tu effaces cet ordinateur au même endroit.</li>
<li><strong>Chariow</strong>, si tu achètes : il reçoit ton adresse e-mail, ton nom, ton téléphone et son pays, et ce que tu achètes. Le paiement se fait chez lui, selon ses conditions.</li>
<li><strong>Telegram Messenger</strong>, si tu relies ton téléphone : il transporte les messages entre toi et le bot de Trame, et les rappels que tu choisis d’y recevoir.</li>
<li><strong>Le service de notifications de ton navigateur</strong> (Google pour Chrome, Apple pour Safari, Mozilla pour Firefox, Microsoft pour Edge), si tu reçois tes rappels sur un appareil : il les transporte chiffrés et ne peut pas les lire ; il sait qu’un message arrive, et quand.</li>
</ul>
<p>Les membres d’un espace partagé voient les fichiers de cet espace : Trame les leur montre depuis le Drive de qui les a déposés.</p>
<p>L’administrateur de Trame (Kete) dispose d’un écran qui montre ton adresse, ton nom, tes dates d’inscription et de connexion, ton forfait, tes achats, et des quantités : espaces, changements, minutes, coût. Cet écran ne montre pas ce que tes espaces, tes fichiers et tes conversations contiennent.</p>
<p>Dans Trame, chaque compte est isolé des autres par la base elle-même.</p>`,
      },
      {
        id: 'droits',
        title: 'Tes droits',
        html: '<p>Dans les réglages de ton compte, tu exportes toi-même toutes tes données (un dossier Markdown, avec les originaux que Trame peut lire) et tu supprimes ton compte. À la suppression, tes espaces dont tu es le seul membre sont effacés avec leurs entrées et leurs fichiers, ton journal aussi ; tu quittes les espaces partagés, et leur historique garde ce qui a été fait sans ton nom ni ton adresse. Les originaux déjà dans ton Drive restent à toi. Tu peux aussi obtenir une copie de tes données, les faire corriger ou faire supprimer ton compte en écrivant à <a href="mailto:contact@kete.digital">contact@kete.digital</a>. Tu peux aussi saisir l’autorité de protection des données de ton pays.</p>',
      },
      {
        id: 'changements',
        title: 'Changements de cette politique',
        html: '<p>Cette page change quand Trame garde de nouvelles données ou confie des données à un nouveau prestataire. La date en haut de la page dit quand elle a changé.</p>',
      },
    ],
  },
  cookies: {
    title: 'Cookies',
    lead: 'Trame n’utilise aucun cookie de mesure ni de publicité. Voici la liste complète.',
    sections: [
      {
        id: 'liste',
        title: 'Les cookies de Trame',
        html: `<ul>
<li><code>trame_session</code> : garde ta session ouverte, 30 jours. Déposé quand tu te connectes.</li>
<li><code>trame_identity</code> et <code>trame_arrival</code> : si tu choisis « Continuer avec Google », vérifient que c’est bien toi qui reviens. Effacés dès que tu es entré, 10 et 15 minutes au plus.</li>
<li><code>trame_locale</code> : retient ta langue, 400 jours. Déposé quand tu ouvres une page publique dans une langue, ou quand tu en choisis une.</li>
<li><code>trame_theme</code> : retient le thème clair ou sombre, 400 jours. Déposé quand tu changes de thème.</li>
<li><code>trame_bar</code> : retient les pages que tu épingles dans le menu, 400 jours. Déposé quand tu en épingles une.</li>
<li><code>trame_pins_…</code> : retient, pour chaque espace, les sujets que tu épingles dans le menu, 400 jours. Déposé quand tu en épingles ou en retires un.</li>
</ul>
<p>Ces cookies servent seulement à faire marcher le service : aucun consentement n’est demandé pour eux.</p>`,
      },
    ],
  },
};
