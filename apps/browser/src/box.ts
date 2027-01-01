import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { Hand, type Ask } from './hand.ts';
import { readPass, webAddress } from './guard.ts';
export type { Answer, Ask } from './hand.ts';

/**
 * The program of one person's machine. Trame's server speaks to it with a secret; the person's own screen
 * opens the live view with a pass that ends. What they type comes straight here, and is written nowhere.
 */
export async function startBox(options: {
  secret: string;
  profile: string;
  port: number;
  host?: string;
  executable?: string | undefined;
  local?: boolean;
}): Promise<{ server: Server; port: number; close: () => Promise<void> }> {
  const hand = await Hand.start(options);
  const viewers = new Map<WebSocket, { touch: boolean }>();
  /** The screen that has the hand: one at a time. */
  let holder: WebSocket | null = null;

  const known = (request: IncomingMessage) => {
    const given = Buffer.from(request.headers.authorization ?? '');
    const good = Buffer.from(`Bearer ${options.secret}`);
    return given.length === good.length && timingSafeEqual(given, good);
  };
  const tell = (to: WebSocket, what: unknown) =>
    to.readyState === 1 && to.send(JSON.stringify(what));
  async function tellAll() {
    const where = await hand.where();
    for (const [v] of viewers)
      tell(v, {
        ...where,
        who: hand.who,
        mine: v === holder,
        w: hand.size.width,
        h: hand.size.height,
      });
  }
  hand.onMove = () => void hand.notice().then(tellAll);
  let signed: string[] = [];
  async function give(who: 'trame' | 'person') {
    const done = await hand.take(who);
    if (done.signed) signed = [...new Set([...signed, done.signed])];
    if (who === 'trame') holder = null;
    await tellAll();
  }
  const state = async () => ({
    who: hand.who,
    watched: viewers.size,
    ...(hand.who === 'person' ? { at: '', title: '' } : await hand.where()),
    signed,
  });

  // One gesture after the other, whoever asks.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = last.then(work, work);
    last = next.catch(() => undefined);
    return next;
  };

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
    let body: Record<string, unknown> = {};
    if (request.method === 'POST') {
      let text = '';
      for await (const part of request) if ((text += part).length > 100_000) return send(413, {});
      try {
        body = (JSON.parse(text || '{}') as Record<string, unknown>) ?? {};
      } catch {
        return send(400, { error: 'json' });
      }
    }
    if (url.pathname === '/state') return send(200, await state());
    if (url.pathname === '/do')
      return send(200, await inTurn(() => hand.act(body as unknown as Ask)));
    if (url.pathname === '/hand') {
      if (body.who === 'person' || body.who === 'trame') await give(body.who);
      return send(200, await state());
    }
    if (url.pathname === '/forget') {
      const host = webAddress(String(body.host ?? ''), options.local);
      if (!host) return send(400, { error: 'host' });
      await inTurn(() => hand.forget(new URL(host).hostname));
      signed = signed.filter((h) => h !== body.host);
      return send(200, await state());
    }
    return send(404, { error: 'path' });
  }

  const server = createServer((request, response) => {
    answer(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 20_000 });
  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://box');
    const pass = readPass(url.searchParams.get('pass') ?? '', options.secret);
    if (url.pathname !== '/live' || !pass) return socket.destroy();
    sockets.handleUpgrade(request, socket, head, (viewer) => {
      viewers.set(viewer, { touch: pass.touch });
      const end = setTimeout(() => viewer.close(4001, 'over'), pass.until - Date.now());
      // A slow line gets fewer pictures, never older ones.
      if (viewers.size === 1)
        void hand.watch((jpeg) => {
          for (const [v] of viewers)
            if (v.readyState === 1 && v.bufferedAmount < 400_000) v.send(jpeg);
        });
      // Someone who joins a still page sees it at once.
      else void hand.watch(hand.onFrame);
      void tellAll();
      viewer.on('message', (data) => {
        let m: Record<string, unknown>;
        try {
          m = JSON.parse(String(data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!pass.touch) return;
        if (m.a === 'take') {
          holder = viewer;
          void give('person')
            .then(() => hand.resize(Number(m.w) || 1280, Number(m.h) || 800))
            .then(tellAll);
        } else if (viewer !== holder) return;
        else if (m.a === 'give') void give('trame');
        else if (m.a === 'size') void hand.resize(Number(m.w), Number(m.h)).then(tellAll);
        else
          void hand
            .touch(m)
            .then(async () => {
              await hand.notice();
              if (m.a === 'tap' && (await hand.typing())) tell(viewer, { typing: true });
            })
            .catch(() => undefined);
      });
      viewer.on('close', () => {
        clearTimeout(end);
        viewers.delete(viewer);
        // The hand is not given back by a phone that locks: the person does it, or Trame's server later.
        if (viewer === holder) holder = null;
        if (!viewers.size) void hand.watch(null);
      });
    });
  });
  await new Promise<void>((done) => server.listen(options.port, options.host ?? '0.0.0.0', done));
  const bound = server.address();
  return {
    server,
    port: typeof bound === 'object' && bound ? bound.port : options.port,
    close: async () => {
      for (const [v] of viewers) v.terminate();
      await hand.close();
      await new Promise((done) => server.close(done));
    },
  };
}
