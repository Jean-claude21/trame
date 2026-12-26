import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Agent, buildConnector, fetch as send } from 'undici';

/** Why the door did not open: `reason` is what Trame shows. */
export class DoorError extends Error {
  constructor(
    readonly reason:
      | 'address_refused'
      | 'unreachable'
      | 'sign_in'
      | 'refused'
      | 'service_off'
      | 'not_allowed'
      | 'not_a_tool',
    message: string = reason,
    /** What the service itself said, short, fit to be read. */
    readonly words?: string,
  ) {
    super(message);
    this.name = 'DoorError';
  }
}

/** Addresses inside a network: a person's tool may never point there (it would read our servers). */
const inside = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  inside.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  inside.addSubnet(net, bits, 'ipv6');

export function isInside(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return isInside(mapped);
  const kind = isIP(address);
  // An IPv4 written inside an IPv6 in hexadecimal is refused as a whole.
  if (kind === 6 && /^::ffff:/i.test(address)) return true;
  return !kind || inside.check(address, kind === 6 ? 'ipv6' : 'ipv4');
}

const MAX_BYTES = 5_000_000;

/**
 * A fetch that only reaches the public internet over https. The address is checked where the
 * connection is made, so a name that changes its address, or a redirect, is checked too.
 */
export function guardedFetch(options: { local?: boolean } = {}): typeof fetch {
  const connect = buildConnector({ timeout: 10_000 });
  const agent = new Agent({
    headersTimeout: 60_000,
    bodyTimeout: 60_000,
    maxResponseSize: MAX_BYTES,
    connect: (to, done) => {
      if (options.local) return connect(to, done);
      if (to.protocol !== 'https:')
        return done(new DoorError('address_refused', 'not https'), null);
      const host = to.hostname.replace(/^\[|\]$/g, '');
      (isIP(host) ? Promise.resolve([{ address: host }]) : lookup(host, { all: true })).then(
        (found) => {
          const [first] = found;
          if (!first || found.some((a) => isInside(a.address)))
            return done(new DoorError('address_refused', 'inside a network'), null);
          // The checked address is the one connected to; the name stays for the certificate.
          connect({ ...to, hostname: first.address, servername: to.servername || host }, done);
        },
        () => done(new DoorError('unreachable', 'unknown address'), null),
      );
    },
  });
  return (async (input: string | URL | Request, init?: RequestInit) => {
    try {
      return await send(
        input as string,
        { ...(init as object), dispatcher: agent } as Parameters<typeof send>[1],
      );
    } catch (error) {
      for (let e = error as { cause?: unknown } | undefined; e; e = e.cause as typeof e)
        if (e instanceof DoorError) throw e;
      throw error;
    }
  }) as typeof fetch;
}
