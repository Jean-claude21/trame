import { Hono } from 'hono';
import { requireSession, type Account, type AccountEnv } from '@trame/accounts';
import type { Database } from '@trame/platform';
import { offeredApps, takeReady } from './application.ts';
import {
  giveModel,
  listModels,
  previewModel,
  readModel,
  stopModel,
  takeModel,
  type GivenModel,
} from './models.ts';

export function readyRoutes({
  db,
  publicUrl,
}: {
  db: Database;
  publicUrl: string;
}): Hono<AccountEnv> {
  const linked = (given: GivenModel) => ({ ...given, link: `${publicUrl}/model/${given.id}` });
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });
  // In the language on screen, which may not be the account's.
  const shown = (asked: unknown, account: Account) =>
    asked === 'fr' || asked === 'en' ? asked : account.locale;
  app.get('/v1/ready', member, (c) =>
    c.json({ apps: offeredApps(shown(c.req.query('locale'), c.get('account'))) }),
  );
  app.post('/v1/spaces/:space/ready/:app', member, async (c) => {
    const said = (await c.req.json().catch(() => ({}))) as {
      timeZone?: unknown;
      locale?: unknown;
      answers?: unknown;
    };
    const { space, app: id } = c.req.param();
    const timeZone = typeof said.timeZone === 'string' ? said.timeZone : undefined;
    const account = c.get('account');
    const locale = shown(said.locale, account);
    return c.json(
      await takeReady(db, account, space, id, { timeZone, locale, answers: said.answers }),
      201,
    );
  });

  // A topic given as a model (spec 111): read by its link alone, added by someone signed in.
  app.get('/v1/models/:model', async (c) => c.json(await readModel(db, c.req.param('model'))));
  app.get('/v1/spaces/:space/models', member, async (c) =>
    c.json({
      models: (await listModels(db, c.get('account'), c.req.param('space'))).map(linked),
    }),
  );
  app.get('/v1/spaces/:space/apps/:app/model', member, async (c) =>
    c.json(await previewModel(db, c.get('account'), c.req.param('space'), c.req.param('app'))),
  );
  app.post('/v1/spaces/:space/apps/:app/model', member, async (c) =>
    c.json(
      linked(await giveModel(db, c.get('account'), c.req.param('space'), c.req.param('app'))),
      201,
    ),
  );
  app.delete('/v1/models/:model', member, async (c) => {
    await stopModel(db, c.get('account'), c.req.param('model'));
    return c.json({ stopped: true });
  });
  app.post('/v1/spaces/:space/models/:model', member, async (c) => {
    const said = (await c.req.json().catch(() => ({}))) as { timeZone?: unknown };
    const timeZone = typeof said.timeZone === 'string' ? said.timeZone : undefined;
    const { space, model } = c.req.param();
    return c.json(await takeModel(db, c.get('account'), space, model, timeZone), 201);
  });
  return app;
}
