import { Hono, type Context } from 'hono';
import type { InvitationResponse, MembersResponse, SpacesResponse } from '@trame/contracts';
import type { Database } from '@trame/platform';
import { photoResponse, requireSession, type AccountEnv } from '@trame/accounts';
import {
  acceptInvitation,
  cancelInvitation,
  declineInvitation,
  invitationInfo,
  linkInvitation,
  invite,
} from './invitations.ts';
import { createSpace, deleteSpace, listSpaces, renameSpace, setCapture } from './application.ts';
import { listMembers, memberPhoto, removeMember, setRole } from './members.ts';
import type { Mailer } from './ports.ts';

export interface SpacesRoutesOptions {
  db: Database;
  mailer: Mailer;
  /** The console's public address: invitation links point there. */
  publicUrl: string;
}

async function body(c: Context): Promise<Record<string, unknown>> {
  return (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
}

/** `/v1/spaces*` for members; `/v1/invitations/*` for the invitation screen. */
export function spacesRoutes(options: SpacesRoutesOptions): Hono<AccountEnv> {
  const { db, mailer, publicUrl } = options;
  const app = new Hono<AccountEnv>();
  const member = requireSession(db, { terms: true });

  app.get('/v1/spaces', member, async (c) =>
    c.json<SpacesResponse>({ spaces: await listSpaces(db, c.get('account')) }),
  );

  app.post('/v1/spaces', member, async (c) =>
    c.json(await createSpace(db, c.get('account'), (await body(c)).name), 201),
  );

  app.patch('/v1/spaces/:id', member, async (c) => {
    await renameSpace(db, c.get('account'), c.req.param('id'), (await body(c)).name);
    return c.body(null, 204);
  });

  app.put('/v1/spaces/:id/capture', member, async (c) => {
    await setCapture(db, c.get('account'), c.req.param('id'), (await body(c)).type ?? null);
    return c.body(null, 204);
  });

  app.delete('/v1/spaces/:id', member, async (c) => {
    await deleteSpace(db, c.get('account'), c.req.param('id'), (await body(c)).confirm);
    return c.body(null, 204);
  });

  app.get('/v1/spaces/:id/people/:person/photo', member, async (c) =>
    photoResponse(
      await memberPhoto(db, c.get('account'), c.req.param('id'), c.req.param('person')),
    ),
  );

  app.get('/v1/spaces/:id/members', member, async (c) => {
    const { members, invitations } = await listMembers(db, c.get('account'), c.req.param('id'));
    return c.json<MembersResponse>({
      members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
      invitations: invitations.map((i) => ({
        ...i,
        createdAt: i.createdAt.toISOString(),
        expiresAt: i.expiresAt.toISOString(),
      })),
    });
  });

  app.post('/v1/spaces/:id/invitations', member, async (c) => {
    const created = await invite(db, mailer, c.get('account'), c.req.param('id'), await body(c), {
      publicUrl,
    });
    return c.json(
      {
        ...created,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
      201,
    );
  });

  // The link to copy, for whoever is not reached by e-mail (spec 077).
  app.post('/v1/spaces/:id/invitations/:invitation{[0-9a-f-]{36}}/link', member, async (c) =>
    c.json(
      await linkInvitation(db, c.get('account'), c.req.param('id'), c.req.param('invitation'), {
        publicUrl,
      }),
    ),
  );

  app.delete('/v1/spaces/:id/invitations/:invitation', member, async (c) => {
    await cancelInvitation(db, c.get('account'), c.req.param('id'), c.req.param('invitation'));
    return c.body(null, 204);
  });

  app.put('/v1/spaces/:id/members/:member', member, async (c) => {
    await setRole(
      db,
      c.get('account'),
      c.req.param('id'),
      c.req.param('member'),
      (await body(c)).role,
    );
    return c.body(null, 204);
  });

  app.delete('/v1/spaces/:id/members/:member', member, async (c) => {
    await removeMember(db, c.get('account'), c.req.param('id'), c.req.param('member'));
    return c.body(null, 204);
  });

  // The invitation screen reads the link before anyone signs in; the link is the proof.
  app.post('/v1/invitations/read', async (c) => {
    const token = String((await body(c)).token ?? '');
    return c.json<InvitationResponse>(await invitationInfo(db, token));
  });

  app.post('/v1/invitations/accept', member, async (c) =>
    c.json(await acceptInvitation(db, c.get('account'), String((await body(c)).token ?? ''))),
  );

  app.post('/v1/invitations/decline', async (c) => {
    await declineInvitation(db, String((await body(c)).token ?? ''));
    return c.body(null, 204);
  });

  return app;
}
