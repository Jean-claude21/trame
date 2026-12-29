import { ImapFlow } from 'imapflow';
import { simpleParser, type AddressObject } from 'mailparser';
import { createTransport } from 'nodemailer';
import { boxAt, reach, type BoxAddress } from './address.ts';
import { ACTIONS } from './actions.ts';

export { boxAt } from './address.ts';
export { findServers } from './find.ts';
export { gmailWay, standardWay } from './ways.ts';

/** Structural copy of the tools feature's shape: an adapter imports no feature. */
export interface Link {
  address: string;
  secrets: { key?: string | undefined };
}
export interface MailboxOptions {
  /** Whether an address belongs to an inside network, where nobody's mailbox may point. */
  isInside: (address: string) => boolean;
  /** Why it did not open, in the words of the door. */
  refuse: (
    reason: 'address_refused' | 'unreachable' | 'sign_in' | 'refused',
    said?: string,
  ) => Error;
  /** Development and tests only: a mailbox on this computer, without encryption. */
  local?: boolean;
}

const MAX_TEXT = 20_000;
const MAX_FOUND = 50;

const people = (list: AddressObject | AddressObject[] | undefined) =>
  [list ?? []]
    .flat()
    .flatMap((l) => l.value.map((p) => ({ name: p.name, email: p.address ?? '' })));
const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [];
const text = (value: unknown) => (typeof value === 'string' ? value : '');

interface Attached {
  filename?: string;
  mimeType?: string;
  content?: string;
}

/** A door on any mailbox: IMAP to find and read, SMTP to send. Its address says both servers. */
export function mailboxDoor(options: MailboxOptions) {
  const { refuse } = options;

  /** Closed doors told apart: a wrong password is the person's to mend, a silent server is not. */
  function troubled(error: unknown): Error {
    const e = error as {
      reason?: string;
      authenticationFailed?: boolean;
      code?: string;
      responseText?: string;
      response?: string;
      message?: string;
    };
    if (e.reason) return error as Error;
    if (e.authenticationFailed || e.code === 'EAUTH') return refuse('sign_in');
    const said = e.responseText ?? (typeof e.response === 'string' ? e.response : undefined);
    return said ? refuse('refused', said.slice(0, 400)) : refuse('unreachable', e.message);
  }

  async function reading<T>(link: Link, use: (client: ImapFlow) => Promise<T>): Promise<T> {
    const box = boxAt(link.address);
    if (!box) throw refuse('address_refused');
    const at = await reach(box.imap, options);
    const client = new ImapFlow({
      host: at.host,
      port: box.imap.port,
      secure: at.secure,
      ...(at.servername ? { servername: at.servername } : {}),
      tls: at.servername ? { servername: at.servername } : {},
      auth: { user: box.user, pass: link.secrets.key ?? '' },
      logger: false,
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 60_000,
    });
    // Without a listener, a connection cut later would stop the whole server.
    client.on('error', () => undefined);
    try {
      await client.connect();
      return await use(client);
    } catch (error) {
      throw troubled(error);
    } finally {
      await client.logout().catch(() => client.close());
    }
  }

  async function sending(box: BoxAddress, key: string) {
    const at = await reach(box.smtp, options);
    return createTransport({
      host: at.host,
      port: box.smtp.port,
      secure: at.secure && box.smtp.port !== 587,
      requireTLS: at.secure,
      tls: at.servername ? { servername: at.servername } : {},
      auth: { user: box.user, pass: key },
      connectionTimeout: 15_000,
      greetingTimeout: 10_000,
      socketTimeout: 90_000,
    });
  }

  /** A message by the name it was given: « folder:number ». */
  async function whole(client: ImapFlow, id: string) {
    const cut = id.lastIndexOf(':');
    const folder = decodeURIComponent(id.slice(0, cut));
    const uid = Number(id.slice(cut + 1));
    if (cut < 1 || !Number.isInteger(uid) || uid < 1) throw refuse('refused', 'unknown message');
    await client.mailboxOpen(folder, { readOnly: true });
    const found = await client.fetchOne(String(uid), { source: true, uid: true }, { uid: true });
    if (!found || !found.source) throw refuse('refused', 'unknown message');
    return simpleParser(found.source);
  }

  async function search(link: Link, input: Record<string, unknown>) {
    const since = text(input.since);
    const words = text(input.words);
    const from = text(input.from);
    const limit = Math.min(Math.max(Number(input.limit) || 20, 1), MAX_FOUND);
    const skip = Math.max(Math.floor(Number(input.skip)) || 0, 0);
    return reading(link, async (client) => {
      await client.mailboxOpen('INBOX', { readOnly: true });
      const uids =
        (await client.search(
          {
            ...(since ? { since: new Date(since) } : {}),
            ...(from ? { from } : {}),
            ...(words ? { text: words } : {}),
            ...(!since && !from && !words ? { all: true } : {}),
          },
          { uid: true },
        )) || [];
      const left = skip ? uids.slice(0, -skip) : uids;
      const last = left.slice(-limit);
      const messages = [];
      if (last.length)
        for await (const m of client.fetch(
          last,
          { envelope: true, internalDate: true, flags: true, uid: true },
          { uid: true },
        )) {
          const [sender] = m.envelope?.from ?? [];
          messages.push({
            id: `INBOX:${m.uid}`,
            from: sender?.address ?? '',
            name: sender?.name ?? '',
            subject: m.envelope?.subject ?? '',
            date: new Date(m.internalDate ?? m.envelope?.date ?? 0).toISOString(),
            unread: !m.flags?.has('\\Seen'),
          });
        }
      const more = left.length > last.length;
      return { messages: messages.reverse(), more, ...(more ? { next: skip + limit } : {}) };
    });
  }

  async function read(link: Link, input: Record<string, unknown>) {
    return reading(link, async (client) => {
      const mail = await whole(client, text(input.id));
      const said = mail.text ?? '';
      return {
        id: text(input.id),
        from: people(mail.from),
        to: people(mail.to),
        cc: people(mail.cc),
        subject: mail.subject ?? '',
        date: mail.date?.toISOString() ?? null,
        text: said.slice(0, MAX_TEXT),
        cut: said.length > MAX_TEXT,
        files: mail.attachments
          .filter((a) => !a.related)
          .map((a, n) => ({
            n,
            name: a.filename ?? `file-${n + 1}`,
            type: a.contentType,
            size: a.size,
          })),
      };
    });
  }

  async function file(link: Link, input: Record<string, unknown>) {
    return reading(link, async (client) => {
      const mail = await whole(client, text(input.id));
      const found = mail.attachments.filter((a) => !a.related)[Number(input.n)];
      if (!found) throw refuse('refused', 'unknown file');
      return {
        name: found.filename ?? 'file',
        type: found.contentType,
        content: found.content.toString('base64'),
      };
    });
  }

  async function send(link: Link, input: Record<string, unknown>) {
    const box = boxAt(link.address);
    if (!box) throw refuse('address_refused');
    const answered = text(input.reply_to)
      ? await reading(link, (client) => whole(client, text(input.reply_to)))
      : null;
    const to = texts(input.to);
    if (!to.length && answered)
      to.push(...people(answered.replyTo ?? answered.from).map((p) => p.email));
    if (!to.length) throw refuse('refused', 'no recipient');
    const subject = answered?.subject ?? '';
    const references = [answered?.references ?? [], answered?.messageId ?? []].flat();
    const transport = await sending(box, link.secrets.key ?? '');
    const message = {
      from: box.email,
      to,
      cc: texts(input.cc),
      bcc: texts(input.bcc),
      subject:
        text(input.subject) ||
        (/^re\s?:/i.test(subject) ? subject : `Re: ${subject}`).slice(0, 900),
      text: text(input.body),
      ...(answered?.messageId ? { inReplyTo: answered.messageId, references } : {}),
      attachments: (Array.isArray(input.attachments) ? (input.attachments as Attached[]) : []).map(
        (a) => ({
          filename: a.filename ?? 'file',
          content: Buffer.from(a.content ?? '', 'base64'),
          ...(a.mimeType ? { contentType: a.mimeType } : {}),
        }),
      ),
      // Never a path nor an address to fetch: only the bytes given.
      disableFileAccess: true,
      disableUrlAccess: true,
    };
    try {
      const sent = await transport.sendMail(message);
      return { sent: true, id: sent.messageId, from: box.email, to };
    } catch (error) {
      throw troubled(error);
    } finally {
      transport.close();
    }
  }

  const gestures = {
    search_messages: search,
    read_message: read,
    get_file: file,
    send_message: send,
  } as const;

  return {
    /** Opens the box, to be sure it does, then says what can be done with it. */
    async actions(link: Link) {
      await reading(link, (client) => client.mailboxOpen('INBOX', { readOnly: true }));
      const box = boxAt(link.address)!;
      const transport = await sending(box, link.secrets.key ?? '');
      try {
        await transport.verify();
      } catch (error) {
        throw troubled(error);
      } finally {
        transport.close();
      }
      return ACTIONS;
    },
    async call(link: Link, action: string, input: Record<string, unknown>) {
      const gesture = Object.hasOwn(gestures, action)
        ? gestures[action as keyof typeof gestures]
        : null;
      if (!gesture) throw refuse('refused', 'unknown action');
      return { text: JSON.stringify(await gesture(link, input)), failed: false };
    },
  };
}
