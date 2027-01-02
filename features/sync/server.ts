import { Hono } from 'hono';
import { z } from 'zod';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import type { SyncDeps } from './kept.ts';
import {
  dropKey,
  keepKey,
  listFollows,
  listSources,
  lookAt,
  knownOf,
  originOf,
  placesOf,
  runMine,
  startFollow,
  stopFollow,
} from './follows.ts';
import { listClashes, settle } from './clashes.ts';
import { listSames, partOne, say, saySame } from './sames.ts';
import { fitPlace } from './fit.ts';
import { beginSignIn, choicesOf, closeOne, endSignIn } from './signin.ts';
import type { Asker } from './domain.ts';

/** Who asks, as their browser says it: some tools allow more when the person is there. */
function askerOf(headers: Headers): Asker | undefined {
  const address = headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (!address) return undefined;
  const said = ['user-agent', 'accept', 'accept-language', 'accept-encoding', 'referer'];
  return {
    address,
    ...Object.fromEntries(
      said.flatMap((name) => (headers.get(name) ? [[name, headers.get(name)!.slice(0, 500)]] : [])),
    ),
  };
}

/** What a person follows in their other tools (`/v1/me/follows`), and the tools themselves. */
export function syncRoutes(
  deps: SyncDeps,
  opened?: (type: string, asker?: Asker) => void,
): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });
  const body = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => ({}));

  app.get('/v1/me/sources', member, async (c) =>
    c.json({ sources: await listSources(deps, c.get('account')) }),
  );
  app.put('/v1/me/sources/:tool/key', member, async (c) => {
    const { key } = (await body(c)) as { key?: unknown };
    await keepKey(deps, c.get('account'), c.req.param('tool'), key);
    return c.body(null, 204);
  });
  app.delete('/v1/me/sources/:tool/key', member, async (c) => {
    await dropKey(deps, c.get('account'), c.req.param('tool'));
    return c.body(null, 204);
  });
  app.get('/v1/me/sources/:tool/places', member, async (c) =>
    c.json({
      places: await placesOf(
        deps,
        c.get('account'),
        c.req.param('tool'),
        askerOf(c.req.raw.headers),
      ),
    }),
  );
  app.get('/v1/me/sources/:tool/look', member, async (c) =>
    c.json(
      await lookAt(
        deps,
        c.get('account'),
        c.req.param('tool'),
        c.req.query('place') ?? '',
        askerOf(c.req.raw.headers),
      ),
    ),
  );

  app.put('/v1/me/sources/:tool/said', member, async (c) => {
    await say(
      deps,
      c.get('account'),
      c.req.param('tool'),
      await body(c),
      askerOf(c.req.raw.headers),
    );
    return c.body(null, 204);
  });
  app.get('/v1/me/sources/:tool/choices', member, async (c) =>
    c.json(await choicesOf(deps, c.req.param('tool'), c.req.query('region') ?? '')),
  );
  app.post('/v1/me/sources/:tool/open', member, async (c) =>
    c.json(
      await beginSignIn(deps, c.get('account'), c.req.param('tool'), (await body(c)) as object),
    ),
  );
  app.delete('/v1/me/sources/:tool/opened/:one', member, async (c) => {
    await closeOne(deps, c.get('account'), c.req.param('tool'), c.req.param('one'));
    return c.body(null, 204);
  });
  app.post('/v1/me/sources/:tool/fit', member, async (c) =>
    c.json(await fitPlace(deps, c.get('account'), c.req.param('tool'), await body(c))),
  );
  // Back from a tool's own page: the address is the one registered there.
  for (const back of new Set(deps.tools.flatMap((t) => t.signIn?.back ?? [])))
    app.get(back, requireSession(deps.db), async (c) => {
      const end = await endSignIn(deps, c.get('account'), c.req.query());
      const query = new URLSearchParams(end.problem ? { problem: end.problem } : { opened: '1' });
      return c.redirect(
        end.tool && end.space
          ? `${deps.publicUrl}/s/${end.space}/source/${end.tool}?${query}`
          : `${deps.publicUrl}/?${query}`,
      );
    });

  app.get('/v1/me/follows', member, async (c) =>
    c.json({ follows: await listFollows(deps, c.get('account')) }),
  );
  app.post('/v1/me/follows', member, async (c) =>
    c.json(
      await startFollow(deps, c.get('account'), await body(c), askerOf(c.req.raw.headers)),
      201,
    ),
  );
  app.post('/v1/me/follows/:follow/run', member, async (c) => {
    await runMine(deps, c.get('account'), c.req.param('follow'), askerOf(c.req.raw.headers));
    return c.json({ follows: await listFollows(deps, c.get('account')) });
  });
  app.delete('/v1/me/follows/:follow', member, async (c) =>
    c.json(await stopFollow(deps, c.get('account'), c.req.param('follow'), await body(c))),
  );
  app.get('/v1/me/follows/clashes', member, async (c) =>
    c.json({ clashes: await listClashes(deps, c.get('account')) }),
  );
  app.post('/v1/me/follows/:follow/settle', member, async (c) => {
    await settle(deps, c.get('account'), c.req.param('follow'), await body(c));
    return c.body(null, 204);
  });
  app.get('/v1/me/follows/sames', member, async (c) =>
    c.json({ sames: await listSames(deps, c.get('account')) }),
  );
  app.post('/v1/me/follows/:follow/same', member, async (c) => {
    await saySame(deps, c.get('account'), c.req.param('follow'), await body(c));
    return c.body(null, 204);
  });
  app.post('/v1/me/follows/:follow/part/:entry', member, async (c) => {
    await partOne(deps, c.get('account'), c.req.param('follow'), c.req.param('entry'));
    return c.body(null, 204);
  });
  // A list was opened: what it follows is read again if it was not just now.
  app.post('/v1/me/follows/opened/:type', member, (c) => {
    opened?.(c.req.param('type'), askerOf(c.req.raw.headers));
    return c.body(null, 204);
  });
  app.get('/v1/me/origins', member, async (c) => {
    const type = z.uuid().safeParse(c.req.query('type'));
    if (!type.success) throw new AppError('invalid_input', 400, { path: 'type' });
    return c.json({ known: await knownOf(deps, c.get('account'), type.data) });
  });
  app.get('/v1/me/origins/:entry', member, async (c) =>
    c.json({ origins: await originOf(deps, c.get('account'), c.req.param('entry')) }),
  );
  return app;
}
