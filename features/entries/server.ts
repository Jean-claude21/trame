import { Hono, type Context } from 'hono';
import type { Database } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { countEntries, gapsOf, linkedEntries, listEntries, readEntry, search } from './reading.ts';
import {
  acceptChange,
  changeSources,
  listChanges,
  listDeleted,
  refuseChange,
  submitChange,
  undoChange,
} from './application.ts';
import { nameOf } from './kept.ts';
import { CHANGE_SOURCES, type ChangeSource, type ChangeState } from './domain.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The history filters of a query (spec 011); anything malformed is ignored. */
function history(c: Context): {
  who?: ChangeSource;
  app?: string;
  by?: string;
  before?: string;
} {
  const by = c.req.query('by');
  const who = c.req.query('who') as ChangeSource | undefined;
  const app = c.req.query('app');
  const before = c.req.query('before');
  return {
    ...(who && CHANGE_SOURCES.includes(who) ? { who } : {}),
    ...(app && UUID.test(app) ? { app } : {}),
    ...(by ? { by: by.slice(0, 60) } : {}),
    ...(before && !Number.isNaN(Date.parse(before)) ? { before } : {}),
  };
}

const STATES = new Set<ChangeState>(['proposed', 'applied', 'refused', 'undone']);

/** The single pipe (`/v1/spaces/:id/changes*`) and reading entries (`/v1/spaces/:id/entries*`). */
export function entriesRoutes(options: { db: Database }): Hono<AccountEnv> {
  const { db } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  const space = (c: Context<AccountEnv>) => c.req.param('id')!;

  app.post('/v1/spaces/:id/changes', member, async (c) => {
    const body = await c.req.json().catch(() => ({}));
    return c.json(await submitChange(db, c.get('account'), space(c), body), 201);
  });

  app.get('/v1/spaces/:id/changes', member, async (c) => {
    const state = c.req.query('state') as ChangeState | undefined;
    const limit = Number(c.req.query('limit') ?? 50) || 50;
    return c.json({
      changes: await listChanges(db, c.get('account'), space(c), {
        ...(state && STATES.has(state) ? { state } : {}),
        ...history(c),
        limit,
      }),
    });
  });
  app.get('/v1/spaces/:id/changes/sources', member, async (c) =>
    c.json({ sources: await changeSources(db, c.get('account'), space(c)) }),
  );

  app.get('/v1/spaces/:id/deleted', member, async (c) =>
    c.json({
      entries: await listDeleted(db, c.get('account'), space(c), history(c).before),
    }),
  );

  app.post('/v1/spaces/:id/changes/:change/accept', member, async (c) =>
    c.json(await acceptChange(db, c.get('account'), space(c), c.req.param('change'))),
  );
  app.post('/v1/spaces/:id/changes/:change/refuse', member, async (c) =>
    c.json(await refuseChange(db, c.get('account'), space(c), c.req.param('change'))),
  );
  app.post('/v1/spaces/:id/changes/:change/undo', member, async (c) =>
    c.json(await undoChange(db, c.get('account'), space(c), c.req.param('change'))),
  );

  app.get('/v1/spaces/:id/entries', member, async (c) => {
    const type = c.req.query('type');
    const limit = Number(c.req.query('limit') ?? 100) || 100;
    const entries = await listEntries(db, c.get('account'), space(c), {
      ...(type ? { type } : {}),
      limit,
    });
    const linked = await linkedEntries(db, c.get('account'), space(c), entries);
    const listed = new Set(entries.map((e) => e.id));
    return c.json({
      entries,
      names: Object.fromEntries(linked.map((e) => [e.id, nameOf(e)])),
      // What a filter reads of linked entries that are not in the list already (spec 034).
      linked: Object.fromEntries(
        linked.filter((e) => !listed.has(e.id)).map((e) => [e.id, e.values]),
      ),
    });
  });

  app.get('/v1/spaces/:id/counts', member, async (c) =>
    c.json({
      counts: await countEntries(db, c.get('account'), space(c)),
      gaps: await gapsOf(db, c.get('account'), space(c)),
    }),
  );

  app.get('/v1/spaces/:id/search', member, async (c) =>
    c.json(await search(db, c.get('account'), space(c), (c.req.query('q') ?? '').slice(0, 500))),
  );
  app.get('/v1/spaces/:id/entries/:entry', member, async (c) =>
    c.json(await readEntry(db, c.get('account'), space(c), c.req.param('entry'))),
  );

  return app;
}
