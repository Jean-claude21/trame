import handler from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from './paraglide/server.js';

/** Where the API listens; the console is its only public door (same origin, same cookies). */
const API = process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';
// The assistant's doors too (spec 011): OAuth, its metadata and the MCP server; and the health
// checks (spec 019), so one public address proves both processes answer.
const RELAYED = /^\/(auth|v1|relay|oauth|mcp|\.well-known|health|messenger)(\/|$)/;

async function relay(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half';
  }
  return fetch(`${API}${url.pathname}${url.search}`, init);
}

export default {
  fetch(request: Request): Promise<Response> {
    if (RELAYED.test(new URL(request.url).pathname)) return relay(request);
    // The language is resolved before rendering, so server-rendered text matches it.
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
