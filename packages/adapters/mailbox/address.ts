import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { MailboxOptions } from './index.ts';

export interface Server {
  host: string;
  port: number;
}
export interface BoxAddress {
  user: string;
  email: string;
  imap: Server;
  smtp: Server;
}

/** The ports of the two standards: a mailbox address may not be used to knock anywhere else. */
const IMAP = [993, 143];
const SMTP = [465, 587, 25];

/** `imaps://user@imap.host:993?smtp=smtp.host:465&email=me@host`, or null when it is not one. */
export function boxAt(address: string): BoxAddress | null {
  try {
    const url = new URL(address);
    if (url.protocol !== 'imaps:' || !url.username || !url.hostname) return null;
    const [host = '', port = '465'] = (url.searchParams.get('smtp') ?? '').split(':');
    const user = decodeURIComponent(url.username);
    const email = url.searchParams.get('email') ?? user;
    if (!host || !/^[^\s@<>"]+@[^\s@<>"]+$/.test(email)) return null;
    return {
      user,
      email,
      imap: { host: url.hostname, port: Number(url.port || 993) },
      smtp: { host, port: Number(port) },
    };
  } catch {
    return null;
  }
}

/** Where to connect: the checked address itself, so that a name cannot change in between. */
export async function reach(
  server: Server,
  { local, isInside, refuse }: MailboxOptions,
): Promise<{ host: string; secure: boolean; servername?: string }> {
  if (local && ['localhost', '127.0.0.1'].includes(server.host))
    return { host: server.host, secure: false };
  if (![...IMAP, ...SMTP].includes(server.port)) throw refuse('address_refused', 'port');
  const host = server.host.replace(/^\[|\]$/g, '');
  const found = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => {
        throw refuse('unreachable', 'unknown address');
      });
  if (!found[0] || found.some((a) => isInside(a.address)))
    throw refuse('address_refused', 'inside a network');
  return { host: found[0].address, secure: true, ...(isIP(host) ? {} : { servername: host }) };
}
