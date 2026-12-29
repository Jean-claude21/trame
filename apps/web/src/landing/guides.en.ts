import type { Guide, GuideId } from './guides.ts';

const RIGHTS = 'A Trame page opens: sign in, choose “Read” or “Edit”, then accept.';
const CHECK = 'To check, ask it: “What do I have in Trame?”';

/** The useful pages and the help, in English. Same pages as guides.fr.ts. */
export const guidesEn: Record<GuideId, Guide> = {
  'what-is-a-life-os': {
    title: 'What is a Life OS?',
    description:
      'A Life OS keeps money, appointments, papers, projects and ideas in one place. What it is for, why many people give up, and what an AI changes.',
    lead: 'A Life OS is one place where you keep and find what makes up your life: money, appointments, papers, projects, ideas. Its aim is simple: stop carrying it all in your head.',
    parts: [
      {
        title: 'An example',
        text: [
          'On Saturday you spend €24 at the market. On Monday the dentist gives you an appointment. On Wednesday a gift idea comes to you on the bus.',
          'Without a Life OS, the expense is in your bank, the appointment on a slip of paper and the idea nowhere. With one, all three are in the same place, each in its app, and you find them by asking.',
        ],
      },
      {
        title: 'What it holds',
        table: [
          ['Part', 'What it is for', 'Example'],
          ['An app', 'Keep together what belongs together', 'Money, Home, Health'],
          ['An entry', 'Keep one precise thing', 'Market, €24, Saturday'],
          ['A link', 'Tie two things', 'This expense is part of the move'],
          ['A reminder', 'Tell you at the right time', 'The day before the appointment'],
        ],
      },
      {
        title: 'Why many people give up',
        text: [
          'A handmade Life OS asks for two efforts: building it, then filling it every day. The first is pleasant. The second is tiring, and a Life OS nobody fills is of no use.',
          'The other reason is structure. It suits the moment you draw it, then your life changes: a move, a child, a new job. Redoing it takes a weekend.',
        ],
      },
      {
        title: 'What Trame changes',
        text: [
          'You talk to your assistant, it files. You open no form.',
          'When your life changes, you ask for another structure the same way: one more column, a grouping, a new app tied to the others. Trame shows you the change, you accept it, and what you had already put in stays.',
        ],
      },
      {
        title: 'Where to start',
        steps: [
          'Pick one thing you often lose track of, such as your expenses.',
          'Ask for an app for it, in your own words.',
          'Use it for a week before adding a second one.',
        ],
      },
    ],
    next: ['sentences', 'trame-or-notion', 'trame-with-claude'],
  },
  'trame-with-claude': {
    title: 'Use Trame with Claude',
    description:
      'Connect Claude to Trame in four steps, free accounts included, and what Claude can do next.',
    lead: 'Claude accepts Trame as a connector, even with a free account. Once connected, it files and finds your things while you talk to it.',
    parts: [
      {
        title: 'Connect Claude',
        steps: [
          'Open claude.ai/customize/connectors in your browser.',
          'Choose “+ Add”, then “Add custom connector”.',
          'Type “Trame” as the name, paste the address {address}, then confirm.',
          RIGHTS,
        ],
      },
      { title: 'Try it', text: [CHECK], say: ['Note in Trame: €24 at the market this morning.'] },
      {
        title: 'Good to know',
        text: [
          'A free Claude account accepts one connector added by hand. If you already have one, you have to choose.',
          'In a team, the organisation’s owner adds the connector; each person then signs in with their own Trame account.',
          'Claude may ask you to confirm before it writes. The question comes from Claude, not from Trame.',
        ],
      },
      {
        title: 'Disconnect',
        text: [
          'In Trame, open Settings › Access, then pause Claude or disconnect it. Your data does not move.',
        ],
      },
    ],
    next: ['sentences', 'trame-with-other-assistants', 'your-data'],
    sources: [['Claude help', 'https://support.claude.com/en/articles/11175166']],
  },
  'trame-with-chatgpt': {
    title: 'Use Trame with ChatGPT',
    description:
      'Connect ChatGPT to Trame, which accounts can, and what to do if the button is missing.',
    lead: 'ChatGPT can connect to Trame from its website. Not every account can yet: first check that the button exists in yours.',
    parts: [
      {
        title: 'Which accounts',
        text: [
          'OpenAI’s help announces custom connectors for the Business, Enterprise and Edu plans, on the web only. In a Business plan, an administrator adds them.',
          'For personal accounts, OpenAI gives no clear list. The simplest way is to look: if step 2 below is not there, your account does not have it.',
        ],
      },
      {
        title: 'Connect ChatGPT',
        steps: [
          'Open chatgpt.com/plugins in your browser.',
          'Choose the “+” button, then “Add custom MCP server”.',
          'Type “Trame” as the name and paste the address {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Try it',
        text: [
          'In a conversation, type @ then choose Trame. ChatGPT asks you to confirm before it writes.',
        ],
        say: ['Note in Trame: dentist on Thursday at 3 pm.'],
      },
      {
        title: 'If the button is missing',
        text: [
          'Claude accepts Trame with a free account. You can also do without an assistant: write straight in Trame, or call it.',
        ],
      },
    ],
    next: ['trame-with-claude', 'sentences', 'help'],
    sources: [
      ['OpenAI help', 'https://help.openai.com/en/articles/12584461'],
      [
        'OpenAI documentation',
        'https://developers.openai.com/api/docs/guides/custom-mcp-server.md',
      ],
    ],
  },
  'trame-with-other-assistants': {
    title: 'Mistral, Cursor and other assistants',
    description: 'Connect Trame to Mistral, Cursor or any assistant that accepts an MCP connector.',
    lead: 'Trame speaks MCP, a language assistants share. Any assistant that accepts it connects with the same address.',
    parts: [
      {
        title: 'Mistral',
        steps: [
          'In the left menu, open “Intelligence”, then “Connectors”.',
          'Choose “+ Add Connector”, then the “Custom MCP Connector” tab.',
          'Type “trame” as the name, with no space, and paste the address {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Cursor',
        steps: [
          'Open Cursor’s settings, then the MCP part.',
          'Add a server named “trame” with the address {address}.',
          RIGHTS,
        ],
      },
      {
        title: 'Another assistant',
        text: [
          'Look for “connector”, “MCP” or “remote server” in its settings, then paste the address {address}. The connection is then made in your browser.',
        ],
      },
      {
        title: 'A program of your own',
        text: [
          'A script can write in Trame too. Create a key for it in Settings › Access: it works only for the space you choose, with the rights and the daily limit you give it.',
        ],
      },
    ],
    next: ['sentences', 'trame-with-claude', 'your-data'],
    sources: [
      [
        'Mistral documentation',
        'https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors',
      ],
    ],
  },
  'trame-or-notion': {
    title: 'Trame or Notion?',
    description:
      'Notion is made for writing and building by hand, Trame for talking and letting things be filed. An honest comparison, with the cases where Notion is the right choice.',
    lead: 'Both keep organised information. The difference is the gesture: in Notion you build and fill pages, in Trame you talk and things are filed.',
    parts: [
      {
        title: 'The difference in one table',
        table: [
          ['What you do', 'Notion', 'Trame'],
          ['Add an expense', 'Open the database, fill the row', 'Say it to your assistant'],
          ['Change the structure', 'Edit the database yourself', 'Ask for it, then accept'],
          ['Write long documents', 'Its strong point', 'Simple notes'],
          ['Build a site or a wiki', 'Yes', 'No'],
          ['Go back', 'Page history', 'Each change is undone on its own'],
        ],
      },
      {
        title: 'Choose Notion if',
        text: [
          'You write long documents, keep a team’s wiki, or enjoy drawing your pages yourself. Trame does not do that.',
        ],
      },
      {
        title: 'Choose Trame if',
        text: [
          'You have already built a fine space that you no longer fill. If writing things down is the effort, talking solves it; one more page does not.',
        ],
      },
      {
        title: 'And both?',
        text: [
          'That works: documents in Notion, everyday life in Trame. An assistant connected to both can read one and write in the other.',
        ],
      },
    ],
    next: ['what-is-a-life-os', 'sentences', 'trame-with-claude'],
  },
  help: {
    title: 'Help',
    description:
      'Connect an assistant, what to say to it, share a space, understand the plans and get your data back.',
    lead: 'Start by connecting the assistant you already use, then say one sentence to it.',
    parts: [
      {
        title: 'Your first three minutes',
        steps: [
          'Create your account: your personal space is ready.',
          'Connect your assistant with the address {address}, or stay in Trame to write and talk.',
          'Ask for your first app in your own words.',
        ],
        say: ['Make me an app to track my expenses, with a weekly total.'],
      },
      {
        title: 'Connect your mailboxes',
        steps: [
          'Open Mail, then Mailboxes.',
          'Add as many mailboxes as you like: Gmail with your account, another one with an app password.',
          'Trame shows what needs an answer and prepares it. You read, correct, then send.',
        ],
        say: ['Answer that I am free on Monday morning and attach my CV.'],
      },
      {
        title: 'Undo a mistake',
        text: [
          'Every change is noted with its author: you, a member or an assistant. Open the history, in your profile menu, and choose “Undo”.',
        ],
      },
      {
        title: 'Receive your reminders',
        text: [
          'In Settings, add your phone or computer to receive notifications. On iPhone and iPad, first add Trame to the home screen from the Share menu.',
        ],
      },
      {
        title: 'Talk to Trame',
        text: [
          'The call button opens a spoken conversation with your mascot. The browser asks for the microphone the first time. The text of the call stays in your conversations.',
        ],
      },
      {
        title: 'A question not answered here',
        text: ['Write to contact@kete.digital. Say what you did and what you saw.'],
      },
    ],
    next: ['sentences', 'shared-spaces', 'plans', 'your-data'],
  },
  sentences: {
    title: 'Sentences to start with',
    description:
      '25 sentences to copy for your assistant: make an app, note, find, change the structure, get reminders.',
    lead: 'Copy a sentence, change what does not fit you, then say it to your assistant or to Trame.',
    parts: [
      {
        title: 'Make an app',
        say: [
          'Make me an app to track my expenses, with a weekly total.',
          'I am moving in March. Make me an app with what is left to do, the dates and the prices.',
          'I want to keep the books I read, with a mark out of five.',
          'Make an app for my dog’s health record: vaccines, visits and weight.',
          'I am looking for a job. Sort my applications by stage.',
        ],
      },
      {
        title: 'Note',
        say: [
          'I spent 24 euros at the market this morning.',
          'Dentist on Thursday at 3 pm.',
          'Gift idea for Lina: a sketchbook.',
          'I finished the book I started yesterday. Four out of five.',
          'Here is a photo of the receipt: file the expense.',
        ],
      },
      {
        title: 'Find',
        say: [
          'How much did I spend on groceries this month?',
          'What do I have planned this week?',
          'Where is my lease?',
          'What ideas did I have for Lina?',
          'Show my expenses by category, as bars.',
        ],
      },
      {
        title: 'Change the structure',
        say: [
          'Add a category to each expense and fill it in.',
          'Group my expenses by category, with a total.',
          'Tie these expenses to my moving app.',
          'Show this app as a board with one column per stage.',
          'Add an end date to each contract and sort by that date.',
        ],
      },
      {
        title: 'Be told',
        say: [
          'Remind me the day before each appointment.',
          'Every Sunday at 6 pm, sum up my expenses of the week.',
          'Tell me a month before a contract ends.',
          'Every morning at 8, tell me what is ahead.',
          'Remind me on Saturday to call the plumber.',
        ],
      },
    ],
    next: ['help', 'shared-spaces', 'what-is-a-life-os'],
  },
  'shared-spaces': {
    title: 'Share a space',
    description:
      'Create a space for several people, choose what each can do, and what stays private.',
    lead: 'A shared space brings several people around the same apps: a family, a couple, an association. Your personal space stays private.',
    parts: [
      {
        title: 'Invite someone',
        steps: [
          'Create a space from the space’s name, at the top left.',
          'Open Settings › Space, then “Invite someone”, and type the person’s e-mail address.',
          'Choose their role. They receive an invitation by e-mail.',
        ],
      },
      {
        title: 'Roles',
        table: [
          ['Role', 'What the person can do'],
          ['Read', 'See, without changing anything'],
          ['Propose', 'Propose changes, which an owner accepts'],
          ['Edit', 'File and correct; everything can be undone'],
          ['Owner', 'Edit, and manage the members and the space'],
        ],
      },
      {
        title: 'And assistants?',
        text: [
          'Each person connects their own. An assistant never goes beyond the role of the person who connected it. The history says who changed what, and with which assistant.',
        ],
      },
      {
        title: 'Leave',
        text: [
          'You can leave a shared space at any time. What you put in it stays with its members.',
        ],
      },
    ],
    next: ['plans', 'your-data', 'sentences'],
  },
  plans: {
    title: 'Plans',
    description: 'What the free plan holds, what Plus adds, and what happens when a period ends.',
    lead: 'The free plan has no end. Plus lifts the limits for the period you pay for, then stops without renewing by itself.',
    parts: [
      {
        title: 'What each plan holds',
        table: [
          ['', 'Free', 'Plus'],
          ['Price', '€0', '€7 a month'],
          ['Apps', '3', 'As many as you want'],
          ['Spaces', 'Yours', '3, yours included'],
          ['Shared spaces', 'Join when invited', 'Invite up to 5 people'],
          ['Calls with Trame', '10 minutes a month', '60 minutes a month'],
          ['Your notes filed every day by Trame', 'No', 'Yes'],
          ['A tidy copy in your Google Drive', 'No', 'Yes'],
          ['Your assistants, your tools, export', 'Yes', 'Yes'],
        ],
      },
      {
        title: 'Move to Plus',
        text: [
          'Open Settings › Plan. You pay at Chariow, which collects for Trame; Trame never sees your card.',
          'If you pay before your period ends, the new one starts when the current one finishes: you lose no day.',
        ],
      },
      {
        title: 'When the period ends',
        text: [
          'Trame tells you by e-mail seven days before. Nothing is charged by itself.',
          'If you do not renew, you go back to the free plan. Nothing is erased: your apps stay open and can still be changed, you simply cannot add more beyond the limit.',
        ],
      },
      {
        title: 'When your minutes run out',
        text: [
          'The call stops, the rest goes on. The month’s minutes come back the next month; minutes you bought do not expire.',
        ],
      },
    ],
    next: ['shared-spaces', 'your-data', 'help'],
  },
  'your-data': {
    title: 'Your data and export',
    description:
      'Where your data is kept, who can read it, how to export it and how to delete your account.',
    lead: 'What you file in Trame belongs to you. You can take everything away and delete everything yourself, whatever your plan.',
    parts: [
      {
        title: 'Where it is',
        table: [
          ['What', 'Where'],
          ['Texts, dates, amounts, links', 'Trame’s database, in Frankfurt, Germany'],
          ['Photos and documents', 'Your own Google Drive, if you connect it'],
          ['Your voice during a call', 'Handled by Google Gemini, not recorded by Trame'],
        ],
      },
      {
        title: 'Export everything',
        steps: [
          'Open Settings › Account.',
          'Choose “Export everything”: you get a folder of Markdown files, readable without Trame, with your files.',
        ],
      },
      {
        title: 'Keep a copy in your Drive',
        text: [
          'With Plus and a connected Drive, Settings › Data copies your space every night as readable sheets, one folder per app. The copy goes from Trame to your Drive: what you change there is not taken back. Trame touches only the files it created.',
        ],
      },
      {
        title: 'Delete your account',
        text: [
          'Settings › Account › Delete. Your personal spaces and what they hold are erased. Shared spaces stay with their members, and what is in your Drive stays in your Drive.',
        ],
      },
      {
        title: 'The detail',
        text: [
          'The privacy policy, at the foot of the page, says what Trame keeps and who it entrusts it to.',
        ],
      },
    ],
    next: ['help', 'shared-spaces', 'plans'],
  },
};
