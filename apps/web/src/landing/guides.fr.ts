import type { Guide, GuideId } from './guides.ts';

const RIGHTS =
  'Une page de Trame s’ouvre\u00a0: connecte-toi, choisis «\u00a0Lire\u00a0» ou «\u00a0Modifier\u00a0», puis accepte.';
const CHECK =
  'Pour vérifier, demande-lui\u00a0: «\u00a0Qu’est-ce que j’ai dans Trame\u00a0?\u00a0»';

/** The useful pages and the help, in French. Same pages as guides.en.ts. */
export const guidesFr: Record<GuideId, Guide> = {
  'what-is-a-life-os': {
    title: 'C’est quoi, un Life OS\u00a0?',
    description:
      'Un Life OS réunit argent, rendez-vous, papiers, projets et idées en un seul endroit. À quoi il sert, pourquoi beaucoup l’abandonnent, et ce que change une IA.',
    lead: 'Un Life OS est un seul endroit où tu gardes et retrouves ce qui fait ta vie\u00a0: argent, rendez-vous, papiers, projets, idées. Son but est simple\u00a0: ne plus tout porter dans ta tête.',
    parts: [
      {
        title: 'Un exemple',
        text: [
          'Samedi, tu paies 24\u00a0€ au marché. Lundi, le dentiste fixe un rendez-vous. Mercredi, une idée de cadeau te vient dans le bus.',
          'Sans Life OS, la dépense est dans ta banque, le rendez-vous sur un papier et l’idée nulle part. Avec un Life OS, les trois sont au même endroit, chacun dans son app, et tu les retrouves en les demandant.',
        ],
      },
      {
        title: 'Ce qu’il contient',
        table: [
          ['Élément', 'À quoi il sert', 'Exemple'],
          ['Une app', 'Réunir ce qui va ensemble', 'Argent, Maison, Santé'],
          ['Une entrée', 'Garder une chose précise', 'Marché, 24\u00a0€, samedi'],
          ['Un lien', 'Relier deux choses', 'Cette dépense fait partie du déménagement'],
          ['Un rappel', 'Te prévenir au bon moment', 'La veille du rendez-vous'],
        ],
      },
      {
        title: 'Pourquoi beaucoup l’abandonnent',
        text: [
          'Un Life OS fait à la main demande deux efforts\u00a0: le construire, puis le remplir chaque jour. Le premier est plaisant. Le second fatigue, et un Life OS qu’on ne remplit plus ne sert à rien.',
          'L’autre raison est la structure. Elle convient au moment où tu la dessines, puis ta vie change\u00a0: un déménagement, un enfant, un nouveau travail. Tout refaire prend un week-end.',
        ],
      },
      {
        title: 'Ce que Trame change',
        text: [
          'Tu parles à ton assistant, il range. Tu n’ouvres pas de formulaire.',
          'Quand ta vie change, tu demandes une autre structure de la même façon\u00a0: une colonne en plus, un regroupement, une nouvelle app reliée aux autres. Trame te montre le changement, tu l’acceptes, et ce que tu avais déjà mis reste en place.',
        ],
      },
      {
        title: 'Par où commencer',
        steps: [
          'Choisis une seule chose que tu perds souvent de vue, par exemple tes dépenses.',
          'Demande une app pour elle, avec tes mots.',
          'Utilise-la une semaine avant d’en ajouter une deuxième.',
        ],
      },
    ],
    next: ['sentences', 'trame-or-notion', 'trame-with-claude'],
  },
  'trame-with-claude': {
    title: 'Utiliser Trame avec Claude',
    description:
      'Relier Claude à Trame en quatre étapes, y compris avec un compte gratuit, et ce que Claude peut faire ensuite.',
    lead: 'Claude accepte Trame comme connecteur, même avec un compte gratuit. Une fois relié, il range et retrouve tes affaires pendant que tu lui parles.',
    parts: [
      {
        title: 'Relier Claude',
        steps: [
          'Ouvre claude.ai/customize/connectors dans ton navigateur.',
          'Choisis «\u00a0+ Add\u00a0», puis «\u00a0Add custom connector\u00a0».',
          'Écris «\u00a0Trame\u00a0» comme nom, colle l’adresse {address}, puis valide.',
          RIGHTS,
        ],
      },
      {
        title: 'Essayer',
        text: [CHECK],
        say: ['Note dans Trame\u00a0: 24\u00a0€ au marché ce matin.'],
      },
      {
        title: 'Bon à savoir',
        text: [
          'Un compte Claude gratuit accepte un seul connecteur ajouté à la main. Si tu en as déjà un, il faut choisir.',
          'Dans une équipe, c’est le propriétaire de l’organisation qui ajoute le connecteur\u00a0; chacun se connecte ensuite avec son propre compte Trame.',
          'Claude peut te demander une confirmation avant d’écrire. C’est lui qui la demande, pas Trame.',
        ],
      },
      {
        title: 'Débrancher',
        text: [
          'Dans Trame, ouvre Réglages › Accès, puis mets Claude en pause ou déconnecte-le. Tes données ne bougent pas.',
        ],
      },
    ],
    next: ['sentences', 'trame-with-other-assistants', 'your-data'],
    sources: [['Aide de Claude', 'https://support.claude.com/en/articles/11175166']],
  },
  'trame-with-chatgpt': {
    title: 'Utiliser Trame avec ChatGPT',
    description:
      'Relier ChatGPT à Trame, quels comptes y ont droit, et quoi faire si le bouton n’apparaît pas.',
    lead: 'ChatGPT peut se relier à Trame depuis son site web. Tous les comptes n’y ont pas encore droit\u00a0: vérifie d’abord que le bouton existe chez toi.',
    parts: [
      {
        title: 'Quels comptes',
        text: [
          'L’aide d’OpenAI annonce les connecteurs personnalisés pour les offres Business, Enterprise et Edu, sur le web seulement. Dans une offre Business, un administrateur les ajoute.',
          'Pour un compte personnel, OpenAI ne donne pas de liste claire. Le plus simple est de regarder\u00a0: si l’étape 2 ci-dessous n’apparaît pas, ton compte ne l’a pas.',
        ],
      },
      {
        title: 'Relier ChatGPT',
        steps: [
          'Ouvre chatgpt.com/plugins dans ton navigateur.',
          'Choisis le bouton «\u00a0+\u00a0», puis «\u00a0Add custom MCP server\u00a0».',
          'Écris «\u00a0Trame\u00a0» comme nom et colle l’adresse {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Essayer',
        text: [
          'Dans une conversation, tape @ puis choisis Trame. ChatGPT te demande une confirmation avant d’écrire.',
        ],
        say: ['Note dans Trame\u00a0: rendez-vous chez le dentiste jeudi à 15 h.'],
      },
      {
        title: 'Si le bouton n’apparaît pas',
        text: [
          'Claude accepte Trame avec un compte gratuit. Tu peux aussi te passer d’assistant\u00a0: écris directement dans Trame, ou appelle-le.',
        ],
      },
    ],
    next: ['trame-with-claude', 'sentences', 'help'],
    sources: [
      ['Aide d’OpenAI', 'https://help.openai.com/en/articles/12584461'],
      [
        'Documentation d’OpenAI',
        'https://developers.openai.com/api/docs/guides/custom-mcp-server.md',
      ],
    ],
  },
  'trame-with-other-assistants': {
    title: 'Mistral, Cursor et les autres assistants',
    description:
      'Relier Trame à Mistral, à Cursor ou à tout assistant qui accepte un connecteur MCP.',
    lead: 'Trame parle le MCP, un langage commun aux assistants. Tout assistant qui l’accepte peut se relier avec la même adresse.',
    parts: [
      {
        title: 'Mistral',
        steps: [
          'Dans le menu de gauche, ouvre «\u00a0Intelligence\u00a0», puis «\u00a0Connectors\u00a0».',
          'Choisis «\u00a0+ Add Connector\u00a0», puis l’onglet «\u00a0Custom MCP Connector\u00a0».',
          'Écris «\u00a0trame\u00a0» comme nom, sans espace, et colle l’adresse {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Cursor',
        steps: [
          'Ouvre les réglages de Cursor, puis la partie MCP.',
          'Ajoute un serveur nommé «\u00a0trame\u00a0» avec l’adresse {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Un autre assistant',
        text: [
          'Cherche «\u00a0connecteur\u00a0», «\u00a0MCP\u00a0» ou «\u00a0serveur distant\u00a0» dans ses réglages, puis colle l’adresse {address}. La connexion se fait ensuite dans ton navigateur.',
        ],
      },
      {
        title: 'Un programme à toi',
        text: [
          'Un script peut aussi écrire dans Trame. Crée-lui une clé dans Réglages › Accès\u00a0: elle ne vaut que pour l’espace choisi, avec les droits et la limite par jour que tu lui donnes.',
        ],
      },
    ],
    next: ['sentences', 'trame-with-claude', 'your-data'],
    sources: [
      [
        'Documentation de Mistral',
        'https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors',
      ],
    ],
  },
  'trame-or-notion': {
    title: 'Trame ou Notion\u00a0?',
    description:
      'Notion est fait pour écrire et construire à la main, Trame pour parler et laisser ranger. Une comparaison honnête, avec les cas où Notion est le bon choix.',
    lead: 'Les deux gardent des informations organisées. La différence est dans le geste\u00a0: dans Notion tu construis et tu remplis des pages, dans Trame tu parles et les choses se rangent.',
    parts: [
      {
        title: 'La différence en un tableau',
        table: [
          ['Ce que tu fais', 'Notion', 'Trame'],
          ['Ajouter une dépense', 'Ouvrir la base, remplir la ligne', 'La dire à ton assistant'],
          ['Changer la structure', 'Modifier la base toi-même', 'La demander, puis accepter'],
          ['Écrire de longs documents', 'C’est son point fort', 'Des notes simples'],
          ['Construire un site ou un wiki', 'Oui', 'Non'],
          ['Revenir en arrière', 'Historique des pages', 'Chaque changement s’annule seul'],
        ],
      },
      {
        title: 'Choisis Notion si',
        text: [
          'Tu écris de longs documents, tu tiens le wiki d’une équipe, ou tu aimes dessiner tes pages toi-même. Trame ne fait pas cela.',
        ],
      },
      {
        title: 'Choisis Trame si',
        text: [
          'Tu as déjà construit un bel espace que tu ne remplis plus. Si l’effort est de noter, parler règle le problème\u00a0; une page de plus, non.',
        ],
      },
      {
        title: 'Et les deux\u00a0?',
        text: [
          'C’est possible\u00a0: les documents dans Notion, ta vie de tous les jours dans Trame. Un assistant relié aux deux peut lire l’un et écrire dans l’autre.',
        ],
      },
    ],
    next: ['what-is-a-life-os', 'sentences', 'trame-with-claude'],
  },
  help: {
    title: 'Aide',
    description:
      'Relier un assistant, quoi lui dire, partager un espace, comprendre les forfaits et récupérer tes données.',
    lead: 'Commence par relier l’assistant que tu utilises déjà, puis dis-lui une phrase.',
    parts: [
      {
        title: 'Tes trois premières minutes',
        steps: [
          'Crée ton compte\u00a0: ton espace personnel est prêt.',
          'Relie ton assistant avec l’adresse {address}, ou reste dans Trame pour écrire et parler.',
          'Demande ta première app avec tes mots.',
        ],
        say: ['Crée-moi une app pour suivre mes dépenses, avec un total par semaine.'],
      },
      {
        title: 'Relier tes boîtes mail',
        steps: [
          'Ouvre Courrier, puis Boîtes.',
          'Ajoute autant de boîtes que tu veux\u00a0: Gmail avec ton compte, une autre avec un mot de passe d’application.',
          'Trame montre ce qui demande une réponse et la prépare. Tu lis, tu corriges, puis tu envoies.',
        ],
        say: ['Réponds que je suis libre lundi matin et joins mon CV.'],
      },
      {
        title: 'Annuler une erreur',
        text: [
          'Chaque changement est noté avec son auteur\u00a0: toi, un membre ou un assistant. Ouvre l’historique, dans le menu de ton profil, et choisis «\u00a0Annuler\u00a0».',
        ],
      },
      {
        title: 'Recevoir tes rappels',
        text: [
          'Dans Réglages, ajoute ton téléphone ou ton ordinateur pour recevoir des notifications. Sur iPhone et iPad, ajoute d’abord Trame à l’écran d’accueil depuis le menu Partager.',
        ],
      },
      {
        title: 'Parler à Trame',
        text: [
          'Le bouton d’appel ouvre une conversation à voix haute avec ta mascotte. Le navigateur demande l’accès au micro la première fois. Le texte de l’appel reste dans tes conversations.',
        ],
      },
      {
        title: 'Une question sans réponse ici',
        text: ['Écris à contact@kete.digital. Dis ce que tu as fait et ce que tu as vu.'],
      },
    ],
    next: ['sentences', 'shared-spaces', 'plans', 'your-data'],
  },
  sentences: {
    title: 'Des phrases pour commencer',
    description:
      '25 phrases à copier pour ton assistant\u00a0: créer une app, noter, retrouver, changer la structure, recevoir des rappels.',
    lead: 'Copie une phrase, change ce qui ne te ressemble pas, puis dis-la à ton assistant ou à Trame.',
    parts: [
      {
        title: 'Créer une app',
        say: [
          'Crée-moi une app pour suivre mes dépenses, avec un total par semaine.',
          'Je déménage en mars. Fais-moi une app avec ce qu’il reste à faire, les dates et les prix.',
          'Je veux garder les livres que je lis, avec une note sur cinq.',
          'Fais une app pour le carnet de santé de mon chien\u00a0: vaccins, visites et poids.',
          'Je cherche un travail. Range mes candidatures par étape.',
        ],
      },
      {
        title: 'Noter',
        say: [
          'J’ai dépensé 24 euros au marché ce matin.',
          'Rendez-vous chez le dentiste jeudi à 15 h.',
          'Idée de cadeau pour Lina\u00a0: un carnet à dessin.',
          'J’ai fini le livre commencé hier. Quatre sur cinq.',
          'Voici une photo du ticket\u00a0: range la dépense.',
        ],
      },
      {
        title: 'Retrouver',
        say: [
          'Combien j’ai dépensé en courses ce mois-ci\u00a0?',
          'Qu’est-ce que j’ai de prévu cette semaine\u00a0?',
          'Où est mon contrat de location\u00a0?',
          'Quelles idées j’avais eues pour Lina\u00a0?',
          'Montre mes dépenses par catégorie, sous forme de barres.',
        ],
      },
      {
        title: 'Changer la structure',
        say: [
          'Ajoute une catégorie à chaque dépense et remplis-la.',
          'Regroupe mes dépenses par catégorie, avec un total.',
          'Relie ces dépenses à mon app de déménagement.',
          'Montre cette app en tableau à colonnes, une par étape.',
          'Ajoute une date de fin à chaque contrat et trie par cette date.',
        ],
      },
      {
        title: 'Être prévenu',
        say: [
          'Rappelle-moi la veille de chaque rendez-vous.',
          'Chaque dimanche à 18 h, résume mes dépenses de la semaine.',
          'Préviens-moi un mois avant la fin d’un contrat.',
          'Chaque matin à 8 h, dis-moi ce qui m’attend.',
          'Rappelle-moi samedi d’appeler le plombier.',
        ],
      },
    ],
    next: ['help', 'shared-spaces', 'what-is-a-life-os'],
  },
  'shared-spaces': {
    title: 'Partager un espace',
    description:
      'Créer un espace à plusieurs, choisir ce que chacun peut faire, et ce qui reste privé.',
    lead: 'Un espace partagé réunit plusieurs personnes autour des mêmes apps\u00a0: une famille, un couple, une association. Ton espace personnel reste privé.',
    parts: [
      {
        title: 'Inviter quelqu’un',
        steps: [
          'Crée un espace depuis le nom de l’espace, en haut à gauche.',
          'Ouvre Réglages › Espace, puis «\u00a0Inviter quelqu’un\u00a0», et écris l’adresse e-mail de la personne.',
          'Choisis son rôle. Elle reçoit une invitation par e-mail.',
        ],
      },
      {
        title: 'Les rôles',
        table: [
          ['Rôle', 'Ce que la personne peut faire'],
          ['Lire', 'Voir, sans rien changer'],
          ['Proposer', 'Proposer des changements, qu’un propriétaire accepte'],
          ['Modifier', 'Ranger et corriger\u00a0; tout reste annulable'],
          ['Propriétaire', 'Modifier, et gérer les membres et l’espace'],
        ],
      },
      {
        title: 'Et les assistants\u00a0?',
        text: [
          'Chacun relie le sien. Un assistant ne dépasse jamais le rôle de la personne qui l’a relié. L’historique dit qui a changé quoi, et avec quel assistant.',
        ],
      },
      {
        title: 'Partir',
        text: [
          'Tu peux quitter un espace partagé à tout moment. Ce que tu y as mis reste à ses membres.',
        ],
      },
    ],
    next: ['plans', 'your-data', 'sentences'],
  },
  plans: {
    title: 'Les forfaits',
    description:
      'Ce que contient le forfait gratuit, ce que Plus ajoute, et ce qui se passe à la fin d’une période.',
    lead: 'Le forfait gratuit n’a pas de fin. Plus lève les limites pour la période que tu paies, puis s’arrête sans se renouveler tout seul.',
    parts: [
      {
        title: 'Ce que chaque forfait contient',
        table: [
          ['', 'Gratuit', 'Plus'],
          ['Prix', '0\u00a0€', '7\u00a0€ par mois'],
          ['Apps', '3', 'Autant que tu veux'],
          ['Espaces', 'Le tien', '3, dont le tien'],
          ['Espaces partagés', 'Rejoindre sur invitation', 'Inviter jusqu’à 5 personnes'],
          ['Appels avec Trame', '10 minutes par mois', '60 minutes par mois'],
          ['Tes notes rangées chaque jour par Trame', 'Non', 'Oui'],
          ['Copie rangée dans ton Google Drive', 'Non', 'Oui'],
          ['Tes assistants, tes outils, l’export', 'Oui', 'Oui'],
        ],
      },
      {
        title: 'Passer à Plus',
        text: [
          'Ouvre Réglages › Forfait. Le paiement se fait chez Chariow, qui encaisse pour Trame\u00a0; Trame ne voit jamais ta carte.',
          'Si tu paies avant la fin de ta période, la nouvelle commence quand l’actuelle finit\u00a0: tu ne perds aucun jour.',
        ],
      },
      {
        title: 'À la fin de la période',
        text: [
          'Trame te prévient par e-mail sept jours avant. Rien n’est débité tout seul.',
          'Si tu ne renouvelles pas, tu reviens au forfait gratuit. Rien n’est effacé\u00a0: tes apps restent ouvertes et modifiables, tu ne peux simplement plus en ajouter au-delà de la limite.',
        ],
      },
      {
        title: 'Quand les minutes sont finies',
        text: [
          'L’appel s’arrête, le reste continue. Les minutes du mois reviennent le mois suivant\u00a0; les minutes achetées n’expirent pas.',
        ],
      },
    ],
    next: ['shared-spaces', 'your-data', 'help'],
  },
  'your-data': {
    title: 'Tes données et l’export',
    description:
      'Où sont gardées tes données, qui peut les lire, comment les exporter et comment supprimer ton compte.',
    lead: 'Ce que tu ranges dans Trame t’appartient. Tu peux tout emporter et tout supprimer toi-même, quel que soit ton forfait.',
    parts: [
      {
        title: 'Où elles sont',
        table: [
          ['Quoi', 'Où'],
          ['Textes, dates, montants, liens', 'La base de Trame, à Francfort en Allemagne'],
          ['Photos et documents', 'Ton propre Google Drive, si tu le relies'],
          ['Ta voix pendant un appel', 'Traitée par Google Gemini, non enregistrée par Trame'],
        ],
      },
      {
        title: 'Tout exporter',
        steps: [
          'Ouvre Réglages › Compte.',
          'Choisis «\u00a0Exporter tout\u00a0»\u00a0: tu reçois un dossier de fichiers Markdown, lisibles sans Trame, avec tes fichiers.',
        ],
      },
      {
        title: 'Garder une copie dans ton Drive',
        text: [
          'Avec Plus et un Drive relié, Réglages › Données recopie ton espace chaque nuit en fiches lisibles, un dossier par app. La copie va de Trame vers ton Drive\u00a0: ce que tu changes là-bas n’est pas repris. Trame ne touche qu’aux fichiers qu’il a créés.',
        ],
      },
      {
        title: 'Supprimer ton compte',
        text: [
          'Réglages › Compte › Supprimer. Tes espaces personnels et leur contenu sont effacés. Les espaces partagés restent à leurs membres, et ce qui est dans ton Drive reste dans ton Drive.',
        ],
      },
      {
        title: 'Le détail',
        text: [
          'La politique de confidentialité, en bas de page, dit ce que Trame garde et à qui il le confie.',
        ],
      },
    ],
    next: ['help', 'shared-spaces', 'plans'],
  },
};
