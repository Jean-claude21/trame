const list = (description: string) => ({ type: 'array', items: { type: 'string' }, description });

/** What any mailbox does, told to whoever calls it. */
export const ACTIONS = [
  {
    name: 'search_messages',
    title: 'Search messages',
    description:
      'The messages of the inbox, the newest first: sender, subject, date. Any of the filters may be left out.',
    schema: {
      type: 'object',
      properties: {
        words: { type: 'string', description: 'Words found anywhere in the message.' },
        from: { type: 'string', description: 'A sender: a name or an address.' },
        since: { type: 'string', description: 'A day, YYYY-MM-DD.' },
        limit: { type: 'integer', description: 'At most 50; 20 when left out.' },
        skip: {
          type: 'integer',
          description: 'Leaves out that many of the newest: the `next` of the answer before.',
        },
      },
    },
    reads: true,
  },
  {
    name: 'read_message',
    title: 'Read a message',
    description: 'One message whole: people, words, and the files that came with it, by number.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'As search_messages gives it.' } },
      required: ['id'],
    },
    reads: true,
  },
  {
    name: 'get_file',
    title: 'Get a file of a message',
    description: 'A file that came with a message, in base 64.',
    schema: {
      type: 'object',
      properties: { id: { type: 'string' }, n: { type: 'integer', description: 'Its number.' } },
      required: ['id', 'n'],
    },
    reads: true,
  },
  {
    name: 'send_message',
    title: 'Send a message',
    description:
      'Sends a message from this mailbox, or answers one in its conversation with reply_to. Files of the space go in attachments.',
    schema: {
      type: 'object',
      properties: {
        to: list('Addresses; when answering, the sender when left out.'),
        cc: list('Addresses in copy.'),
        bcc: list('Addresses in hidden copy.'),
        subject: { type: 'string', description: 'When answering, may be left out.' },
        body: { type: 'string', description: 'Plain words, no Markdown.' },
        reply_to: { type: 'string', description: 'The id of the message answered.' },
        attachments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              filename: {
                type: 'string',
                description: '{file:<id>:name} for a file of the space.',
              },
              mimeType: { type: 'string', description: '{file:<id>:type}' },
              content: { type: 'string', description: '{file:<id>:content}' },
            },
            required: ['filename', 'content'],
          },
        },
      },
      required: ['body'],
    },
    reads: false,
  },
];
