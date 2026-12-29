import { resolveMx } from 'node:dns/promises';

export interface Found {
  user: string;
  imap: { host: string; port: number };
  smtp: { host: string; port: number };
  /**
   * `known`: published by the service. `guess`: the usual names. `closed`: it takes no password.
   * `local`: encrypted, it only opens through a program on the person's own computer.
   */
  sure: 'known' | 'guess' | 'closed' | 'local';
}

/** Encrypted from end to end: their servers answer no mail program (Proton says so of its own). */
const LOCAL = new Set(['proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me']);
const DIRECTORY = 'https://autoconfig.thunderbird.net/v1.1/';
const tag = (xml: string, name: string) =>
  new RegExp(`<${name}>\\s*([^<]+?)\\s*</${name}>`).exec(xml)?.[1] ?? '';

/** The servers of a mailbox, read in the public directory of mail services by the name of its domain. */
export async function findServers(email: string, fetchFn: typeof fetch = fetch): Promise<Found> {
  const [local = '', domain = ''] = email.toLowerCase().split('@');
  const known = async (name: string): Promise<Found | null> => {
    const answer = await fetchFn(DIRECTORY + encodeURIComponent(name), {
      signal: AbortSignal.timeout(6_000),
    }).catch(() => null);
    if (!answer?.ok) return null;
    const xml = await answer.text();
    const server = (kind: string, type: string) =>
      [...xml.matchAll(new RegExp(`<${kind} type="${type}">([\\s\\S]*?)</${kind}>`, 'g'))]
        .map((m) => m[1]!)
        .find((s) => tag(s, 'socketType') !== 'plain');
    const imap = server('incomingServer', 'imap');
    const smtp = server('outgoingServer', 'smtp');
    if (!imap || !smtp) return null;
    return {
      user: tag(imap, 'username')
        .replace('%EMAILADDRESS%', email)
        .replace('%EMAILLOCALPART%', local)
        .replace('%EMAILDOMAIN%', domain),
      imap: { host: tag(imap, 'hostname'), port: Number(tag(imap, 'port')) },
      smtp: { host: tag(smtp, 'hostname'), port: Number(tag(smtp, 'port')) },
      sure: /password-(cleartext|encrypted)/.test(imap) ? 'known' : 'closed',
    };
  };
  const usual = (sure: Found['sure']): Found => ({
    user: email,
    imap: { host: `imap.${domain}`, port: 993 },
    smtp: { host: `smtp.${domain}`, port: 465 },
    sure,
  });
  if (LOCAL.has(domain)) return usual('local');
  const own = await known(domain);
  if (own) return own;
  // A domain of one's own is often kept by a known service: its mail exchanger says which.
  const [mx] = (await resolveMx(domain).catch(() => [])).sort((a, b) => a.priority - b.priority);
  const keeper = mx?.exchange.split('.').slice(-2).join('.');
  if (keeper && LOCAL.has(keeper)) return usual('local');
  const theirs = keeper && keeper !== domain ? await known(keeper) : null;
  return theirs ?? usual('guess');
}
