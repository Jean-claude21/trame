import { Hono } from 'hono';
import { AppError } from '@trame/platform';
import { requireSession, type AccountEnv } from '@trame/accounts';
import { validTimeZone } from '@trame/routines';
import { countMail, openMail, readMail, searchMail, takeMail } from './reading.ts';
import { keepFile, patchMail, sendMail, setMail, writeMail } from './sending.ts';
import { sortMail } from './sorting.ts';
import type { MailDeps } from './application.ts';

const zone = (said: unknown) =>
  typeof said === 'string' && validTimeZone(said) ? said : 'Europe/Paris';

/** The mail of the person, across their mailboxes. */
export function mailRoutes(
  deps: MailDeps & { findServers: (email: string) => Promise<unknown> },
): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const member = requireSession(deps.db, { terms: true });
  const body = async (c: { req: { json: () => Promise<unknown> } }) =>
    ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

  app.get('/v1/spaces/:id{[0-9a-f-]{36}}/mail', member, async (c) => {
    const entry = c.req.query('entry');
    if (entry && !/^[0-9a-f-]{36}$/.test(entry))
      throw new AppError('invalid_input', 400, { path: 'entry' });
    return c.json(await readMail(deps, c.get('account'), c.req.param('id'), entry));
  });
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/mail/sort', member, async (c) => {
    const said = await body(c);
    return c.json(
      await sortMail(deps, c.get('account'), c.req.param('id'), {
        timeZone: zone(said.timeZone),
        now: said.now === true,
      }),
    );
  });
  app.get('/v1/spaces/:id{[0-9a-f-]{36}}/mail/search', member, async (c) =>
    c.json(await searchMail(deps, c.get('account'), c.req.param('id'), c.req.query('q') ?? '')),
  );
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/mail/take', member, async (c) =>
    c.json(await takeMail(deps, c.get('account'), c.req.param('id'), await body(c)), 201),
  );
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/mail/send', member, async (c) =>
    c.json(await sendMail(deps, c.get('account'), c.req.param('id'), await body(c))),
  );
  app.post('/v1/spaces/:id{[0-9a-f-]{36}}/mail/write', member, async (c) => {
    const said = await body(c);
    return c.json(
      await writeMail(deps, c.get('account'), c.req.param('id'), zone(said.timeZone), said),
    );
  });
  app.get('/v1/me/mail/waiting', member, async (c) =>
    c.json(await countMail(deps, c.get('account'))),
  );
  app.get('/v1/me/mail/:item{[0-9a-f-]{36}}', member, async (c) =>
    c.json(await openMail(deps, c.get('account'), c.req.param('item'))),
  );
  app.patch('/v1/me/mail/:item{[0-9a-f-]{36}}', member, async (c) =>
    c.json(await patchMail(deps, c.get('account'), c.req.param('item'), await body(c))),
  );
  app.post('/v1/me/mail/:item{[0-9a-f-]{36}}/files/:n{[0-9]{1,3}}', member, async (c) =>
    c.json(
      await keepFile(deps, c.get('account'), c.req.param('item'), Number(c.req.param('n'))),
      201,
    ),
  );
  app.put('/v1/me/mail/settings', member, async (c) =>
    c.json(await setMail(deps, c.get('account'), await body(c))),
  );
  app.post('/v1/me/mail/servers', member, async (c) => {
    const { email } = await body(c);
    if (typeof email !== 'string' || !/^[^\s@<>"]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email))
      throw new AppError('invalid_input', 400, { path: 'email' });
    return c.json(await deps.findServers(email));
  });
  return app;
}
