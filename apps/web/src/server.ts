import handler from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from './paraglide/server.js';

/** Where the API listens; the console is its only public door (same origin, same cookies). */
const API = process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';
// The assistant's doors too (spec 011): OAuth, its metadata and the MCP server; and the health
// checks (spec 019), so one public address proves both processes answer.
const RELAYED = /^\/(auth|v1|relay|oauth|mcp|\.well-known|health|messenger)(\/|$)/;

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

export default {
  fetch(request: Request): Promise<Response> {
    if (RELAYED.test(new URL(request.url).pathname)) return relay(request);
    // The language is resolved before rendering, so server-rendered text matches it.
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
