import type { LegalPages } from './content.ts';

// The legal pages in English. Same pages and sections as content.fr.ts.
export const legalEn: LegalPages = {
  notice: {
    title: 'Legal notice',
    lead: 'Who publishes Trame, where your data is kept, and how to reach us.',
    sections: [
      {
        id: 'editeur',
        title: 'Publisher',
        html: `<p>Trame is an online service to file and find what matters in your life. It is published by <strong>Kete</strong> (<a href="https://kete.digital">kete.digital</a>), an independent business.</p>
<ul><li><strong>Contact:</strong> <a href="mailto:contact@kete.digital">contact@kete.digital</a></li></ul>`,
      },
      {
        id: 'hebergement',
        title: 'Hosting',
        html: `<ul><li><strong>Database:</strong> Neon, Inc. Data is stored in a data centre in Frankfurt, Germany (European Union).</li>
<li><strong>Application server:</strong> Contabo GmbH, Aschauer Straße 32a, 81549 Munich, Germany.</li>
<li><strong>E-mail delivery:</strong> Resend, Inc.</li>
<li><strong>Payment:</strong> Chariow, which collects purchases for Trame.</li></ul>`,
      },
      {
        id: 'propriete',
        title: 'Intellectual property',
        html: '<p>The Trame name, texts, interface and code belong to Kete. What you file in Trame belongs to you. See the <a href="/legal/terms">terms of use</a>.</p>',
      },
      {
        id: 'signaler',
        title: 'Report content or a vulnerability',
        html: '<p>To report illegal content or a security vulnerability, write to <a href="mailto:contact@kete.digital">contact@kete.digital</a> describing the problem.</p>',
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    lead: 'The rules between Kete, which publishes Trame, and you who use it. They apply as soon as you create your account.',
    sections: [
      {
        id: 'acces',
        title: 'Access to the service',
        html: '<p>You enter Trame with an e-mail address and a password, or with your Google account. You must be old enough under the law of your country to accept these terms.</p>',
      },
      {
        id: 'forfaits',
        title: 'Plans and payment',
        html: `<p>Trame has a free plan, with no time limit, and a paid plan, Plus, when it is offered in Settings › Plan. What each holds and its price are shown there before you buy.</p>
<ul>
<li><strong>One period, no renewal:</strong> you pay for a period in advance. Nothing is charged afterwards without a new purchase from you. Trame tells you by e-mail seven days before the end.</li>
<li><strong>Paying early:</strong> the new period starts when the current one finishes.</li>
<li><strong>At the end:</strong> you go back to the free plan. Nothing is erased; you can no longer add beyond its limits.</li>
<li><strong>Call minutes:</strong> those of your plan are for the month; those you buy on top do not expire.</li>
<li><strong>Payment</strong> is made on the page of Chariow, which collects for Trame. Trame never receives your bank details.</li>
<li><strong>A purchase by mistake, a withdrawal or a refund:</strong> write to <a href="mailto:contact@kete.digital">contact@kete.digital</a>. The rights your country’s law gives you always apply.</li>
</ul>`,
      },
      {
        id: 'compte',
        title: 'Your account',
        html: '<p>Your account is personal. Keep your password to yourself; if you think someone else knows it, change it with “Forgot password” and write to us. You agree not to use Trame for anything illegal, to harm other people or to attack the service.</p>',
      },
      {
        id: 'donnees',
        title: 'Your data',
        html: '<p>What you file in Trame belongs to you. Kete uses it only to run Trame for you. The <a href="/legal/privacy">privacy policy</a> says what Trame keeps and why.</p>',
      },
      {
        id: 'disponibilite',
        title: 'Availability and liability',
        html: '<p>Kete does its best to keep Trame running without interruption, without being able to guarantee it. Kete is liable for direct damage caused by a proven breach of its obligations, and not for indirect damage.</p>',
      },
      {
        id: 'fin',
        title: 'End of the account',
        html: '<p>You can delete your account at any time in Settings › Account, or ask <a href="mailto:contact@kete.digital">contact@kete.digital</a> to do it. A paid period still running then ends with it. Kete may close an account used against these terms, after warning you when possible.</p>',
      },
      {
        id: 'modification',
        title: 'Changes to the terms',
        html: '<p>Kete may change these terms. The new version is dated and shown to you on your next visit: you accept it to continue, or you ask for your account to be deleted.</p>',
      },
      {
        id: 'droit',
        title: 'Applicable law and disputes',
        html: '<p>These terms are governed by the law of the country where Kete operates, subject to the mandatory rules of your country. In case of disagreement, we first look for an amicable solution for 30 days.</p>',
      },
    ],
  },
  privacy: {
    title: 'Privacy policy',
    lead: 'What Trame keeps about you, why, and who it entrusts it to. This page describes what Trame really does today.',
    sections: [
      {
        id: 'responsable',
        title: 'Who is responsible for your data',
        html: '<p>Kete, which publishes Trame. For any question about your data: <a href="mailto:contact@kete.digital">contact@kete.digital</a>.</p>',
      },
      {
        id: 'donnees',
        title: 'The data Trame keeps',
        html: `<ul>
<li><strong>Your e-mail address</strong>, to sign you in and send you the new-password link when you ask for it.</li>
<li><strong>Your password</strong>, never in clear: only its fingerprint (scrypt).</li>
<li><strong>Your Google account</strong>, if you choose “Continue with Google”: its address, your name and the identifier Google gives it, to open your Trame account. Trame receives neither your Google password nor access to your data.</li>
<li><strong>Your language</strong>, your mascot and your role (member or administrator).</li>
<li><strong>Your photo</strong>, if you give one: made small on your device before it is sent, seen only by the members of your shared spaces, erased when you remove it or delete your account.</li>
<li><strong>Your purchases:</strong> the offer, the amount, the date and the sale’s number at Chariow, the end of your period and your call minutes. The name, phone and country asked for to pay are passed to Chariow and not kept by Trame.</li>
<li><strong>Your acceptance of the terms:</strong> the accepted version and its date.</li>
<li><strong>Your sessions:</strong> a fingerprint of each open session and its end date, never the session itself.</li>
<li><strong>New-password links:</strong> a fingerprint of each link, valid for one hour and once.</li>
<li><strong>The journal:</strong> account creation, sign-ins, new-password requests and acceptance of the terms, dated.</li>
<li><strong>What you keep in your spaces:</strong> apps, types, entries, views and the history of each change (who, when, by what means), visible to the space’s members according to their role. When no known word says which picture to give a topic, a list or a category, its name alone is read once by Trame’s AI; nothing is sent if you asked it not to read your lists.</li>
<li><strong>Your files:</strong> the originals stay in your Google Drive (My Drive › Trame). Trame keeps their name, size, fingerprint (SHA-256), place in the Drive, the text read from text and PDF files, and their versions.</li>
<li><strong>The link with your Drive:</strong> the Google account’s address and an encrypted access token. Trame sees only the files it created itself (“drive.file” permission) and never deletes a file you dropped. If you turn on the tidy copy, it writes your records every night into a folder of your Drive, and bins those of its own copies whose record is gone.</li>
<li><strong>The link with your Google Calendar</strong>, if you connect it: the Google account’s address and an encrypted access token (“calendar.events” and “calendar.calendarlist.readonly” permissions), and the calendars you tick. Trame reads the list of your calendars, then the events of those you ticked, when you open the agenda and for your morning message, and keeps none of them, unless you choose to sync a collection: the title and date of its records are then written to your calendar and, if you ask for it, the title and date of your events become records of that collection.</li>
<li><strong>The lists you link to another tool</strong> (Google Tasks, a folder of your Google Drive, Todoist, Notion): the place you choose, what it held at the last reading and, for Todoist and Notion, the key you paste, encrypted. Trame reads that place only, and writes there only if you ask. Stopping deletes this link; removing the key deletes it.</li>
<li><strong>Your bank accounts</strong>, if you open any: you agree on your bank’s own page, and Trame keeps that agreement encrypted, with the name of the bank and of your accounts and a fingerprint of their numbers, never the numbers. Trame reads the balance and the movements, and can neither pay nor transfer. What the bank’s page shows is not kept. For a list you link, Trame keeps the movements that enter it and those that wait for your answer. Closing the agreement deletes it, at the bank too.</li>
<li><strong>Your mailboxes</strong>, if you connect any: their address and the app password or access token, encrypted. For each e-mail read, Trame keeps the sender, the subject, the date and, if it matters, a summary, a prepared answer and the linked entry. The text is not kept: it is read again in your mailbox when you open it. Trame reads your mailboxes when you open the mail or the home page, when you ask it to, and when one of your routines does. When you add a mailbox, the domain of your address (what follows the @) is sent to Thunderbird’s public directory to find its servers.</li>
<li><strong>Your conversations with Trame’s AI:</strong> your requests, its answers and what it drew, as text, until you delete them; the time and cost used each day.</li>
<li><strong>The AIs you connect</strong> (Claude, ChatGPT…): their name, the right you give them, when they were connected and last used, and fingerprints of their tokens (one hour for access, thirty days for renewal). What an AI reads in Trame then goes through that AI’s service, under your own account there and its terms.</li>
<li><strong>The link with Telegram</strong>, if you link it: the number of your conversation with Trame’s bot and the space your messages arrive in; the link code is kept only as a fingerprint, ten minutes at most; the number of each message received, seven days, so it is never counted twice. What you send to the bot (text, photo, document, voice message) becomes a note in your space; a voice message is first written down by Google Gemini.</li>
<li><strong>Your devices</strong>, if you receive your reminders there: their name (browser and system), the sending address and keys the browser gives, the date of the last message. A device you remove, or that no longer exists, is erased.</li>
<li><strong>The accesses you give</strong> (your AIs and your programs): their name, their rights, their daily limit, their key’s fingerprint (never the key itself) and the count of their calls of the day.</li>
</ul>`,
      },
      {
        id: 'pourquoi',
        title: 'Why',
        html: '<p>To open your account, protect it, let you regain access and prove you agreed to the terms. Nothing else: no advertising, no resale, no audience measurement.</p>',
      },
      {
        id: 'duree',
        title: 'How long',
        html: '<p>Your account and its journal as long as your account exists. A purchase stays noted after the account is deleted, without your name or address, for the accounts. A file removed from Trame stays noted there (so the removal can be undone); Trame never deletes its original from your Drive. A session lasts 30 days at most; an expired session is erased at anyone’s next sign-in. A new-password link is erased when another one is asked for. Each night, a copy of the whole database is kept on the application’s server so a breakdown can be repaired: what you delete leaves it after about 14 days.</p>',
      },
      {
        id: 'acces',
        title: 'Who has access',
        html: `<ul>
<li><strong>Contabo GmbH</strong>, which hosts the application server in Munich (Germany).</li>
<li><strong>Neon, Inc.</strong>, which hosts Trame’s database in Frankfurt (Germany).</li>
<li><strong>Resend, Inc.</strong>, which sends Trame’s e-mails: it receives your address and the content of the e-mail.</li>
<li><strong>Enable Banking Oy</strong> (Espoo, Finland), a licensed account information provider, only if you open a bank: it passes your agreement to the bank, then your balances and movements to Trame. When you look at your accounts, it also receives your IP address and the name of your browser, which banks ask for. If you choose a category proposed by Trame, only the name of each movement never seen before is read by the AI, never its amount, its day or your account.</li>
<li><strong>Google LLC</strong>, if you connect your Drive: your files’ originals are kept there, in your own account. Disconnecting the Drive deletes the key Trame keeps; the files stay in your Drive.</li>
<li><strong>Google LLC</strong>, if you connect your Google Calendar: Trame reads your events there, and writes only the records of the collections you choose to sync. Disconnecting the calendar deletes the key Trame keeps; the access is removed at Google once none of your Google services (calendar or Drive) is connected, because Google removes everything at once.</li>
<li><strong>OpenAI</strong>, if you ask Trame’s AI something: it receives your request and what must be read in your space to answer it. It also receives the photos and files you give in the conversation, so they can be read: Trame keeps them an hour in memory at most, and what was read stays in the conversation until you delete it. A photo or a scan already filed is also sent to it when you, or an AI you connected, ask to read it; its words then stay with the file. When the AI searches the internet, only the question leaves, with nothing from your space: a member’s name, an e-mail address or a number makes it refused. Trame asks it not to store the answer. If you connect a mailbox, it receives the text of new e-mails to sort them and prepare your answers. If you turn on daily filing, it also receives, every day, your notes to file and your space’s structure.</li>
<li><strong>Your AI’s provider</strong> (OpenAI, Anthropic, Google, or a router such as RodiumAi, OpenRouter or Vercel, or the service whose address you give), only if you put your own key in My AI: it then receives, instead of Trame’s AI, what is described above, under your contract with it. A router passes this data on to the maker of the model you chose, and sometimes to a small OpenAI model to read a picture or search the internet. Your key is encrypted here, never shown again, and erased when you go back to Trame’s AI or delete your account. Calls and voice messages are still handled as described on this page for Trame’s voice.</li>
<li><strong>Google LLC</strong>, if you talk to Trame out loud: your voice, taken by your browser, goes straight to its Gemini service, with what is needed from your space to answer. If you open your camera during the call, what it sees goes there too, one picture a second at most, until you close it or mute yourself. Trame neither receives nor keeps any recording or any of these pictures; only the text of the conversation and the photos taken during the call, by you or at your request, are kept. A voice message sent to the Telegram bot goes through Gemini too, to be written down.</li>
<li><strong>Agent37</strong>, if Trame opens a site for you: it runs, in the European Union, the browser kept for you alone. The pages opened pass through it, and your sign-ins to sites stay there until you forget them in Settings › Linked accounts, you delete your account, or 30 days pass without using it. What you type while you have control goes straight to that browser: Trame’s server does not receive it, and its AI reads nothing meanwhile. It also runs, apart from it, the computer that executes for you the programs Trame writes: the files you give it pass through it, without access to the internet, and stay there 30 days at most, or until you erase that computer in the same place.</li>
<li><strong>Chariow</strong>, if you buy: it receives your e-mail address, your name, your phone and its country, and what you buy. Payment is made there, under its terms.</li>
<li><strong>Telegram Messenger</strong>, if you link your phone: it carries the messages between you and Trame’s bot, and the reminders you choose to receive there.</li>
<li><strong>Your browser’s notification service</strong> (Google for Chrome, Apple for Safari, Mozilla for Firefox, Microsoft for Edge), if you receive your reminders on a device: it carries them encrypted and cannot read them; it knows that a message arrives, and when.</li>
</ul>
<p>Members of a shared space see that space’s files: Trame shows them from the Drive of whoever dropped them.</p>
<p>Trame’s administrator (Kete) has a screen that shows your address, your name, the dates you signed up and signed in, your plan, your purchases, and amounts: spaces, changes, minutes, cost. That screen does not show what your spaces, files and conversations contain.</p>
<p>In Trame, each account is kept apart from the others by the database itself.</p>`,
      },
      {
        id: 'droits',
        title: 'Your rights',
        html: '<p>In your account settings, you export all your data yourself (a Markdown folder, with the originals Trame can read) and you delete your account. On deletion, the spaces where you are the only member are erased with their entries and files, and so is your journal; you leave shared spaces, and their history keeps what was done without your name or address. Originals already in your Drive stay yours. You can also get a copy of your data, have it corrected or have your account deleted by writing to <a href="mailto:contact@kete.digital">contact@kete.digital</a>. You can also contact the data protection authority of your country.</p>',
      },
      {
        id: 'changements',
        title: 'Changes to this policy',
        html: '<p>This page changes when Trame keeps new data or entrusts data to a new provider. The date at the top of the page says when it changed.</p>',
      },
    ],
  },
  cookies: {
    title: 'Cookies',
    lead: 'Trame uses no measurement or advertising cookie. Here is the full list.',
    sections: [
      {
        id: 'liste',
        title: 'Trame’s cookies',
        html: `<ul>
<li><code>trame_session</code>: keeps your session open, 30 days. Set when you sign in.</li>
<li><code>trame_identity</code> and <code>trame_arrival</code>: if you choose “Continue with Google”, check that it is you coming back. Erased as soon as you are in, 10 and 15 minutes at most.</li>
<li><code>trame_locale</code>: remembers your language, 400 days. Set when you open a public page in a language, or when you choose one.</li>
<li><code>trame_theme</code>: remembers the light or dark theme, 400 days. Set when you change the theme.</li>
<li><code>trame_bar</code>: remembers the pages you pin in the menu, 400 days. Set when you pin one.</li>
<li><code>trame_pins_…</code>: remembers, for each space, the topics you pin in the menu, 400 days. Set when you pin or unpin one.</li>
</ul>
<p>These cookies only make the service work: no consent is asked for them.</p>`,
      },
    ],
  },
};
