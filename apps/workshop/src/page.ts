import { Refused, type Work } from './contract.ts';

const MAX = 3_000_000;
const AGENT = 'TrameServices/1.0 (+https://trame.kete.digital)';
const NAME = 'trameservices';

/** What a site's `robots.txt` leaves to this reader: the longest rule that fits wins, as the norm says. */
export function allows(robots: string, path: string, name = NAME): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, key = '', raw = ''] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line) ?? [];
    const said = raw.trim();
    const what = key.toLowerCase();
    if (what === 'user-agent') {
      if (!open) groups.push({ agents: [], rules: [] });
      open = true;
      groups.at(-1)!.agents.push(said.toLowerCase());
    } else if (what === 'allow' || what === 'disallow') {
      open = false;
      if (said) groups.at(-1)?.rules.push({ allow: what === 'allow', path: said });
    }
  }
  const own = groups.filter((g) => g.agents.some((a) => a !== '*' && name.includes(a)));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes('*'))).flatMap(
    (g) => g.rules,
  );
  const fits = rules
    .filter(({ path: rule }) => {
      const pattern = rule
        .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
        .replace(/\*+/g, '.*')
        .replace(/\$(?!$)/g, '\\$');
      return new RegExp(`^${pattern}`).test(path);
    })
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return fits[0]?.allow ?? true;
}

async function get({ fetch: open, signal }: Work, url: URL, accept: string) {
  try {
    return await open(url, {
      signal,
      headers: { accept, 'accept-language': 'fr,en;q=0.8', 'user-agent': AGENT },
    });
  } catch (error) {
    if (signal.aborted) throw new Refused('too_slow');
    if ((error as { reason?: string }).reason === 'address_refused')
      throw new Refused('address_refused');
    throw new Refused('unreachable');
  }
}

async function bytesOf(response: Response, signal: AbortSignal): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.byteLength;
      if (size > MAX) throw new Refused('page_too_large');
      parts.push(part);
    }
  } catch (error) {
    if (error instanceof Refused) throw error;
    throw new Refused(signal.aborted ? 'too_slow' : 'unreachable');
  }
  return Buffer.concat(parts);
}

function decoded(bytes: Buffer, type: string): string {
  const said =
    /charset=["']?([\w-]+)/i.exec(type)?.[1] ??
    /(?:charset|encoding)=["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString('latin1'))?.[1];
  try {
    return new TextDecoder(said ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Opens one public page, as its site allows. The address it ended at comes with its text. */
export async function openPage(
  work: Work,
  address: string,
  accept = 'text/html,application/xhtml+xml',
): Promise<{ url: string; type: string; text: string }> {
  const url = new URL(address);
  const robots = await get(work, new URL('/robots.txt', url), 'text/plain');
  if (robots.ok) {
    const rules = (await bytesOf(robots, work.signal)).toString('utf8');
    if (!allows(rules, url.pathname + url.search)) throw new Refused('site_refuses');
  } else await robots.body?.cancel();
  const response = await get(work, url, accept);
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) throw new Refused('page_not_found');
    throw [401, 403, 429, 451].includes(response.status)
      ? new Refused('site_refuses', String(response.status))
      : new Refused('unreachable', String(response.status));
  }
  const type = response.headers.get('content-type') ?? '';
  if (!/html|xml|json|text/i.test(type)) {
    await response.body?.cancel();
    throw new Refused('not_a_page');
  }
  return {
    url: response.url || url.href,
    type,
    text: decoded(await bytesOf(response, work.signal), type),
  };
}
