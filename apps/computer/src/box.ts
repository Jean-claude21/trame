import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Job, kept, plainName, type Ask, type State } from './job.ts';

const ID = /^[0-9a-f-]{36}$/;
const MOST_BODY = 60_000_000;
const KEPT_MS = 30 * 86_400_000;
const ROOM = 2_000_000_000;

const sizeOf = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile())
    .reduce((n, f) => n + lstatSync(join(f.parentPath, f.name)).size, 0);

/** The program of one person's computer. Trame's server alone speaks to it, with a secret. */
export async function startComputer(options: {
  secret: string;
  dir: string;
  port: number;
  host?: string;
  python: string;
  /** Shuts each program in; left out only on a developer's own computer. */
  shut: boolean;
}): Promise<{ server: Server; port: number; close: () => Promise<void> }> {
  const { dir } = options;
  mkdirSync(dir, { recursive: true });
  const jobs = new Map<string, Job>();
  let busy: Job | null = null;

  /** What is a month old goes, and the oldest first when the room is short. */
  function sweep() {
    const all = readdirSync(dir)
      .filter((id) => ID.test(id))
      .map((id) => ({ id, at: statSync(join(dir, id)).mtimeMs, size: sizeOf(join(dir, id)) }))
      .sort((a, b) => b.at - a.at);
    let used = 0;
    for (const one of all) {
      used += one.size;
      if (one.at > Date.now() - KEPT_MS && used < ROOM) continue;
      rmSync(join(dir, one.id), { recursive: true, force: true });
      jobs.delete(one.id);
    }
  }
  async function tell(address: string) {
    for (let i = 0; i < 3; i++) {
      const heard = await fetch(address, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (heard && heard.status < 500) return;
      await new Promise((done) => setTimeout(done, 2000 * (i + 1)));
    }
  }
  const known = (request: IncomingMessage) => {
    const given = Buffer.from(request.headers.authorization ?? '');
    const good = Buffer.from(`Bearer ${options.secret}`);
    return given.length === good.length && timingSafeEqual(given, good);
  };
  const stateOf = (id: string): State | null =>
    ID.test(id) ? (jobs.get(id)?.state ?? kept(dir, id)) : null;

  async function answer(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', 'http://box');
    const send = (status: number, body: unknown) => {
      response.writeHead(status, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === '/ready') return send(200, { ready: true });
    if (!known(request)) return send(401, { error: 'unknown' });
    const id = url.searchParams.get('id') ?? '';
    if (request.method === 'GET' && url.pathname === '/run') {
      const state = stateOf(id);
      return state ? send(200, state) : send(404, { error: 'run' });
    }
    if (request.method === 'GET' && url.pathname === '/file') {
      const name = plainName(url.searchParams.get('name') ?? '');
      const made = stateOf(id)?.files.find((f) => f.name === name && f.ok);
      if (!made) return send(404, { error: 'file' });
      const path = join(dir, id, 'out', name);
      if (!lstatSync(path).isFile()) return send(404, { error: 'file' });
      return send(200, { base64: readFileSync(path).toString('base64') });
    }
    if (request.method !== 'POST') return send(404, { error: 'path' });
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of request as AsyncIterable<Buffer>) {
      if ((size += part.length) > MOST_BODY) return send(413, { error: 'size' });
      parts.push(part);
    }
    let body: Partial<Ask>;
    try {
      body = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}') as Partial<Ask>;
    } catch {
      return send(400, { error: 'json' });
    }
    if (url.pathname === '/stop') {
      jobs.get(body.id ?? '')?.stop();
      return send(200, {});
    }
    if (url.pathname === '/run') {
      if (!ID.test(body.id ?? '') || typeof body.code !== 'string')
        return send(400, { error: 'run' });
      // Asked twice, it is done once.
      if (stateOf(body.id!)) return send(200, stateOf(body.id!));
      if (busy) return send(409, { error: 'busy' });
      sweep();
      const ask: Ask = {
        id: body.id!,
        code: body.code,
        files: body.files ?? [],
        data: body.data,
        gives: body.gives ?? [],
        seconds: Math.min(900, Math.max(1, Number(body.seconds) || 300)),
        tell: body.tell,
      };
      const job = new Job(dir, ask, options);
      busy = job;
      jobs.set(ask.id, job);
      void job.run().finally(() => {
        busy = null;
        if (ask.tell) void tell(ask.tell);
      });
      return send(200, job.state);
    }
    return send(404, { error: 'path' });
  }

  const server = createServer((request, response) => {
    answer(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await new Promise<void>((done) => server.listen(options.port, options.host ?? '0.0.0.0', done));
  const bound = server.address();
  return {
    server,
    port: typeof bound === 'object' && bound ? bound.port : options.port,
    close: async () => {
      busy?.stop();
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
}
