// A mailbox on this computer, for the tests and development: enough of IMAP and SMTP to be read, searched
// and written to by the real clients. It holds invented messages and sends nothing anywhere.
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';

export interface FakeMessage {
  uid: number;
  raw: string;
  at: Date;
}
export interface FakeMailbox {
  user: string;
  pass: string;
  /** As a connected tool holds it. */
  address: string;
  messages: FakeMessage[];
  sent: { from: string; to: string[]; raw: string }[];
  receive(raw: string, at?: Date): FakeMessage;
  /** How many times someone signed in to read. */
  opened(): number;
  close(): Promise<void>;
}

const listen = (server: Server) =>
  new Promise<number>((done) =>
    server.listen(0, '127.0.0.1', () => done((server.address() as AddressInfo).port)),
  );

/** The lines of a connection; a line that announces bytes (`{8}`) goes on with them, once asked. */
function reader(socket: Socket, onLine: (line: string) => void) {
  let held = '';
  let begun = '';
  let literal = 0;
  socket.setEncoding('latin1');
  socket.on('error', () => undefined);
  socket.on('data', (chunk) => {
    held += chunk;
    for (;;) {
      if (literal) {
        if (held.length < literal) return;
        begun += `"${held.slice(0, literal)}"`;
        held = held.slice(literal);
        literal = 0;
      }
      const end = held.indexOf('\r\n');
      if (end < 0) return;
      const line = begun + held.slice(0, end);
      held = held.slice(end + 2);
      begun = '';
      const more = / \{(\d+)\+?\}$/.exec(line);
      if (more) {
        begun = line.slice(0, more.index + 1);
        literal = Number(more[1]);
        socket.write('+ go on\r\n');
      } else onLine(line);
    }
  });
}

const header = (raw: string, name: string) => {
  const head = raw.split('\r\n\r\n')[0]!.replace(/\r\n[ \t]+/g, ' ');
  return new RegExp(`^${name}:\\s*(.*)$`, 'im').exec(head)?.[1] ?? '';
};
const quoted = (s: string) => (s ? `"${s.replace(/["\\]/g, '\\$&')}"` : 'NIL');
function people(said: string): string {
  if (!said) return 'NIL';
  const all = said.split(',').map((one) => {
    const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(one) ?? ['', '', one.trim()];
    const [local, domain] = m[2]!.split('@');
    return `(${quoted(m[1]!)} NIL ${quoted(local!)} ${quoted(domain ?? '')})`;
  });
  return `(${all.join('')})`;
}
const day = (d: Date) =>
  `${String(d.getUTCDate()).padStart(2, '0')}-${d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}-${d.getUTCFullYear()}`;
const bytes = (utf8: string) => Buffer.from(utf8, 'utf8').toString('latin1');

export async function fakeMailbox(user: string, pass = 'app-password'): Promise<FakeMailbox> {
  const messages: FakeMessage[] = [];
  const sent: FakeMailbox['sent'] = [];
  let opened = 0;

  const imap = createServer((socket) => {
    const say = (line: string) => socket.write(`${line}\r\n`, 'latin1');
    say('* OK ready');
    reader(socket, (line) => {
      const [, tag = '', verb = '', rest = ''] = /^(\S+) (?:UID )?(\S+) ?(.*)$/i.exec(line) ?? [];
      const ok = () => say(`${tag} OK done`);
      switch (verb.toUpperCase()) {
        case 'CAPABILITY':
          say('* CAPABILITY IMAP4rev1');
          return ok();
        case 'LOGIN': {
          const said = rest.replaceAll('"', '');
          if (said !== `${user} ${pass}`)
            return say(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`);
          opened += 1;
          return ok();
        }
        case 'LIST':
        case 'LSUB':
          say('* LIST (\\HasNoChildren) "/" "INBOX"');
          return ok();
        case 'SELECT':
        case 'EXAMINE':
          say('* FLAGS (\\Seen)');
          say(`* ${messages.length} EXISTS`);
          say('* 0 RECENT');
          say('* OK [UIDVALIDITY 1] ok');
          say(`* OK [UIDNEXT ${messages.length + 1}] ok`);
          return say(`${tag} OK [READ-ONLY] done`);
        case 'SEARCH': {
          const since = /SINCE "?([\w-]+)"?/i.exec(rest)?.[1];
          const text = /TEXT (?:"([^"]*)"|(\S+))/i.exec(rest);
          const words = (text?.[1] ?? text?.[2] ?? '').toLowerCase();
          const kept = messages.filter(
            (m) =>
              (!since || m.at >= new Date(`${since} UTC`)) &&
              (!words || bytes(m.raw).toLowerCase().includes(words)),
          );
          say(`* SEARCH${kept.map((m) => ` ${m.uid}`).join('')}`);
          return ok();
        }
        case 'FETCH': {
          const set = rest
            .split(' ')[0]!
            .split(',')
            .flatMap((part) => {
              const [a, b] = part.split(':').map(Number);
              return b ? Array.from({ length: b - a! + 1 }, (_, i) => a! + i) : [a!];
            });
          for (const m of messages.filter((x) => set.includes(x.uid))) {
            const h = (name: string) => header(bytes(m.raw), name);
            const parts = [`UID ${m.uid}`, 'FLAGS ()'];
            if (/ENVELOPE/i.test(rest))
              parts.push(
                `INTERNALDATE "${day(m.at)} ${m.at.toISOString().slice(11, 19)} +0000"`,
                `ENVELOPE (${quoted(h('Date'))} ${quoted(h('Subject'))} ${people(h('From'))} ${people(h('From'))} ${people(h('From'))} ${people(h('To'))} NIL NIL NIL ${quoted(h('Message-ID'))})`,
              );
            if (/BODY/i.test(rest)) {
              const raw = bytes(m.raw);
              parts.push(`BODY[] {${raw.length}}\r\n${raw}`);
            }
            say(`* ${messages.indexOf(m) + 1} FETCH (${parts.join(' ')})`);
          }
          return ok();
        }
        case 'LOGOUT':
          say('* BYE');
          ok();
          return socket.end();
        default:
          return ok();
      }
    });
  });

  const smtp = createServer((socket) => {
    const say = (line: string) => socket.write(`${line}\r\n`);
    let from = '';
    let to: string[] = [];
    let data: string[] | null = null;
    say('220 ready');
    reader(socket, (line) => {
      if (data) {
        if (line !== '.') return void data.push(line.replace(/^\./, ''));
        sent.push({ from, to, raw: Buffer.from(data.join('\r\n'), 'latin1').toString('utf8') });
        [data, to] = [null, []];
        return say('250 kept');
      }
      const verb = line.slice(0, 4).toUpperCase();
      if (verb === 'EHLO') return say('250-here\r\n250 AUTH PLAIN');
      if (verb === 'AUTH')
        return say(
          Buffer.from(line.split(' ')[2] ?? '', 'base64').toString() === `\0${user}\0${pass}`
            ? '235 ok'
            : '535 Invalid credentials',
        );
      if (verb === 'MAIL') from = /<([^>]*)>/.exec(line)?.[1] ?? '';
      if (verb === 'RCPT') to.push(/<([^>]*)>/.exec(line)?.[1] ?? '');
      if (verb === 'DATA') {
        data = [];
        return say('354 go on');
      }
      if (verb === 'QUIT') {
        say('221 bye');
        return socket.end();
      }
      say('250 ok');
    });
  });

  const [imapPort, smtpPort] = await Promise.all([listen(imap), listen(smtp)]);
  return {
    user,
    pass,
    address: `imaps://${encodeURIComponent(user)}@localhost:${imapPort}?smtp=localhost:${smtpPort}&email=${encodeURIComponent(user)}`,
    messages,
    sent,
    receive(raw, at = new Date()) {
      const message = { uid: messages.length + 1, raw: raw.replace(/\r?\n/g, '\r\n'), at };
      messages.push(message);
      return message;
    },
    opened: () => opened,
    close: async () => {
      await Promise.all([imap, smtp].map((s) => new Promise((done) => s.close(done))));
    },
  };
}
