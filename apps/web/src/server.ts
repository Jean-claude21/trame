import handler from '@tanstack/react-start/server-entry';
import { robots, sitemap } from './landing/seo.ts';
import { paraglideMiddleware } from './paraglide/server.js';

/** Where the API listens; the console is its only public door (same origin, same cookies). */
const API = process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';
// The assistant's doors too (spec 011): OAuth, its metadata and the MCP server; and the health
// checks (spec 019), so one public address proves both processes answer.
const RELAYED = /^\/(auth|v1|relay|oauth|mcp|\.well-known|health|messenger|download)(\/|$)/;

const HOP = [
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'content-length',
  'expect',
  'upgrade',
  'te',
  'trailer',
];

async function relay(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  // Headers of this hop only: the call to the API sets its own (a copied length or « expect »
  // makes the call fail).
  for (const name of HOP) headers.delete(name);
  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  // The body is read in full first: the API may answer before reading it (no session, too large),
  // and a body still streaming then makes the relay fail instead of passing the answer on.
  if (request.method !== 'GET' && request.method !== 'HEAD')
    init.body = await request.arrayBuffer();
  try {
    return await fetch(`${API}${url.pathname}${url.search}`, init);
  } catch {
    return Response.json({ error: { code: 'unreachable' } }, { status: 502 });
  }
}

/** For search engines (spec 065). `TRAME_HIDDEN=1` keeps a trial installation out of them. */
async function forEngines(path: string): Promise<Response> {
  const hidden = process.env.TRAME_HIDDEN === '1';
  const answer = await fetch(`${API}/v1/capabilities`).catch(() => null);
  if (!answer?.ok) return new Response(null, { status: 503 });
  const { address, offers } = (await answer.json()) as { address: string; offers: string[] };
  return path === '/robots.txt'
    ? new Response(robots(address, hidden), { headers: { 'content-type': 'text/plain' } })
    : new Response(sitemap(address, offers), { headers: { 'content-type': 'application/xml' } });
}

/** /fr and /en decide the language, and keep it: the sign-in and the console follow. */
async function inLanguage(request: Request, lang: string): Promise<Response> {
  const headers = new Headers(request.headers);
  const others = (headers.get('cookie') ?? '')
    .split(/;\s*/)
    .filter((c) => c && !c.startsWith('trame_locale='));
  headers.set('cookie', [...others, `trame_locale=${lang}`].join('; '));
  const asked = new Request(request.url, { headers, signal: request.signal });
  const answer = await paraglideMiddleware(asked, () => handler.fetch(asked));
  const kept = new Response(answer.body, answer);
  kept.headers.append(
    'set-cookie',
    `trame_locale=${lang}; Path=/; Max-Age=${400 * 24 * 60 * 60}; SameSite=Lax`,
  );
  return kept;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (RELAYED.test(path)) return relay(request);
    if (path === '/robots.txt' || path === '/sitemap.xml') return forEngines(path);
    const lang = /^\/(fr|en)(\/|$)/.exec(path)?.[1];
    if (lang && request.method === 'GET') return inLanguage(request, lang);
    // The language is resolved before rendering, so server-rendered text matches it.
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
