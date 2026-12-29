import { boxAt } from './address.ts';

/** Structural copies of the mail feature's shapes: an adapter imports no feature. */
interface Letter {
  id: string;
  from: string;
  name: string;
  subject: string;
  date: string;
  url?: string | undefined;
}
interface OpenLetter extends Letter {
  to: string[];
  text: string;
  files: { n: number; name: string; type: string; size: number | null }[];
}
interface Outgoing {
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  answers?: string | undefined;
  attachments: { filename: string; mimeType: string; content: string }[];
}
interface Ask {
  action: string;
  input: Record<string, unknown>;
}

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const list = (v: unknown): Json[] =>
  Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : [];
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
function read(answer: string): Json {
  try {
    const found: unknown = JSON.parse(answer);
    return typeof found === 'object' && found !== null ? (found as Json) : {};
  } catch {
    return {};
  }
}
/** « Ada Byron <ada@example.com> » or the address alone. */
function person(said: string): { name: string; email: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(said);
  return m ? { name: m[1]!, email: m[2]! } : { name: '', email: said.trim() };
}
const joined = (o: Outgoing) => (o.attachments.length ? { attachments: o.attachments } : {});

/** Any mailbox by the open standards: the actions are this adapter's own. */
export const standardWay = {
  is: (tool: { kind: string }) => tool.kind === 'mail',
  email: (tool: { address: string }) => boxAt(tool.address)?.email ?? null,
  list: (ask: { since: string; words: string; limit: number; page?: string }): Ask => ({
    action: 'search_messages',
    input: {
      limit: ask.limit,
      ...(ask.page ? { skip: Number(ask.page) } : {}),
      ...(ask.since ? { since: ask.since } : {}),
      ...(ask.words ? { words: ask.words } : {}),
    },
  }),
  next(answer: string): string | null {
    const { next } = read(answer);
    return typeof next === 'number' ? String(next) : null;
  },
  listed: (answer: string): Letter[] =>
    list(read(answer).messages).map((m) => ({
      id: str(m.id),
      from: str(m.from),
      name: str(m.name),
      subject: str(m.subject),
      date: str(m.date),
    })),
  open: (id: string): Ask => ({ action: 'read_message', input: { id } }),
  opened(answer: string, id: string): OpenLetter {
    const m = read(answer);
    const [from] = list(m.from);
    return {
      id,
      from: str(from?.email),
      name: str(from?.name),
      to: list(m.to).map((p) => str(p.email)),
      subject: str(m.subject),
      date: str(m.date),
      text: str(m.text),
      files: list(m.files).map((f) => ({
        n: Number(f.n),
        name: str(f.name),
        type: str(f.type),
        size: typeof f.size === 'number' ? f.size : null,
      })),
    };
  },
  file: (id: string, n: number): Ask => ({ action: 'get_file', input: { id, n } }),
  send: (o: Outgoing): Ask => ({
    action: 'send_message',
    input: {
      to: o.to,
      ...(o.cc.length ? { cc: o.cc } : {}),
      subject: o.subject,
      body: o.body,
      ...(o.answers ? { reply_to: o.answers } : {}),
      ...joined(o),
    },
  }),
  sent: (action: string, input: Json) =>
    action === 'send_message'
      ? {
          to: strings(input.to),
          subject: str(input.subject),
          files: list(input.attachments).length,
          answers: str(input.reply_to) || null,
        }
      : null,
};

/** Gmail, by Google's own tools. It names the files of a message without giving them. */
export const gmailWay = {
  is: (tool: { preset: string | null; address: string }) =>
    tool.address === 'https://gmailmcp.googleapis.com/mcp/v1',
  email: () => null,
  list: (ask: { since: string; words: string; limit: number; page?: string }): Ask => ({
    action: 'search_threads',
    input: {
      ...(ask.page ? { pageToken: ask.page } : {}),
      query: [
        ...(ask.words ? [ask.words] : ['in:inbox', '-in:sent']),
        ...(ask.since ? [`after:${ask.since.replaceAll('-', '/')}`] : []),
      ].join(' '),
      pageSize: Math.min(ask.limit, 50),
    },
  }),
  next: (answer: string): string | null => str(read(answer).nextPageToken) || null,
  listed: (answer: string): Letter[] =>
    list(read(answer).threads).flatMap((t) => {
      // The last message of the conversation that someone else wrote.
      const m = list(t.messages)
        .filter((x) => !strings(x.labelIds).includes('SENT'))
        .sort((a, b) => Date.parse(str(b.date)) - Date.parse(str(a.date)))[0];
      if (!m) return [];
      const from = person(str(m.sender));
      return [
        {
          id: str(m.id),
          from: from.email,
          name: from.name || named(m, from.email),
          subject: str(m.subject) || str(t.subject),
          date: str(m.date),
          url: str(m.viewUrl) || str(t.viewUrl) || undefined,
        },
      ];
    }),
  open: (id: string): Ask => ({
    action: 'get_message',
    input: { messageId: id, messageFormat: 'PLAIN_TEXT' },
  }),
  opened(answer: string, id: string): OpenLetter {
    const all = read(answer);
    const m = (typeof all.message === 'object' && all.message ? all.message : all) as Json;
    const from = person(str(m.sender));
    return {
      id,
      from: from.email,
      name: from.name || named(m, from.email),
      to: strings(m.toRecipients).map((p) => person(p).email),
      subject: str(m.subject),
      date: str(m.date),
      text: str(m.plaintextBody) || str(m.snippet),
      url: str(m.viewUrl) || undefined,
      files: list(m.attachments).map((f, n) => ({
        n,
        name: str(f.filename) || `file-${n + 1}`,
        type: str(f.mimeType),
        size: null,
      })),
    };
  },
  send: (o: Outgoing): Ask =>
    o.answers
      ? {
          action: 'reply',
          input: {
            messageId: o.answers,
            body: o.body,
            // Left out, the answer goes to who wrote: the service knows the address best.
            ...(o.to.length ? { to: o.to } : {}),
            ...(o.cc.length ? { cc: o.cc } : {}),
            ...joined(o),
          },
        }
      : {
          action: 'send_message',
          input: {
            to: o.to,
            ...(o.cc.length ? { cc: o.cc } : {}),
            subject: o.subject,
            body: o.body,
            ...joined(o),
          },
        },
  sent: (action: string, input: Json) =>
    ['reply', 'send_message'].includes(action)
      ? {
          to: strings(input.to),
          subject: str(input.subject),
          files: list(input.attachments).length,
          answers: str(input.messageId) || null,
        }
      : null,
};
function named(message: Json, email: string): string {
  const names = message.addressDisplayNames;
  if (Array.isArray(names))
    return str(list(names).find((n) => str(n.address ?? n.email) === email)?.displayName);
  return typeof names === 'object' && names ? str((names as Json)[email]) : '';
}
