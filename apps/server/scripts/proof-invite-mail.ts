// Proof of spec 003 C3/C5 with the real sender: an invitation e-mail sent by Resend, its delivery
// record and the text that left read back from the sender, its link read and used by the invited
// address. Run: tsx apps/server/scripts/proof-invite-mail.ts (env: TRAME_TEST_DATABASE_URL,
// TRAME_MAIL_KEY, TRAME_MAIL_FROM, TESTMAIL_NAMESPACE). Prints steps only, never a key or a token.
import { Hono } from 'hono';
import { createTestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from '@trame/spaces';
import { resendMailer } from '@trame/adapter-resend';

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
const PUBLIC = 'https://console.test';
const stamp = Date.now();
const invited = `${env('TESTMAIL_NAMESPACE')}.invite${stamp}@inbox.testmail.app`;
const owner = `owner${stamp}@example.com`;

const test = await createTestDatabase(env('TRAME_TEST_DATABASE_URL'));
const db = createDatabase(test.url);
try {
  await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS, SPACES_MIGRATIONS]);
  const mailer = resendMailer({ apiKey: env('TRAME_MAIL_KEY'), from: env('TRAME_MAIL_FROM') });
  const app = new Hono();
  app.route(
    '/',
    accountsRoutes({ db, mailer, admins: [], publicUrl: PUBLIC, log: createLogger('warn') }),
  );
  app.route('/', spacesRoutes({ db, mailer, publicUrl: PUBLIC }));
  app.onError((error, c) => {
    const { status, body } = toErrorBody(error);
    return c.json(body, status as 400);
  });
  const send = (method: string, path: string, body: unknown, cookie = '') =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
      body: JSON.stringify(body),
    });
  const signUp = async (email: string) => {
    const pass = 'un-mot-de-passe-long';
    const r = await send('POST', '/auth/sign-up', {
      email,
      password: pass,
      confirm: pass,
      terms: true,
      locale: 'fr',
    });
    return `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1]}`;
  };

  const ownerCookie = await signUp(owner);
  const space = (await (
    await send('POST', '/v1/spaces', { name: 'Maison' }, ownerCookie)
  ).json()) as { id: string };
  const inv = await send(
    'POST',
    `/v1/spaces/${space.id}/invitations`,
    { email: invited, role: 'edit' },
    ownerCookie,
  );
  console.log('1. space created and invitation asked:', inv.status);

  const key = env('TRAME_MAIL_KEY');
  const resend = (path: string) =>
    fetch(`https://api.resend.com${path}`, { headers: { authorization: `Bearer ${key}` } }).then(
      (r) => r.json() as Promise<Record<string, unknown>>,
    );
  let mail: { last_event: string; from: string; subject: string; text: string } | undefined;
  for (let i = 0; i < 30 && !mail; i++) {
    const list = (await resend('/emails?limit=10')) as { data: { id: string; to: string[] }[] };
    const sent = list.data.find((e) => e.to.includes(invited));
    if (sent) {
      const detail = (await resend(`/emails/${sent.id}`)) as NonNullable<typeof mail>;
      if (detail.last_event === 'delivered') mail = detail;
    }
    if (!mail) await new Promise((r) => setTimeout(r, 2000));
  }
  if (!mail) throw new Error('the invitation e-mail was not delivered within a minute');
  console.log('2. e-mail delivered by the real sender:', mail.last_event, '· from', mail.from);
  console.log('   subject:', mail.subject);
  console.log('   role line:', mail.text.split('\n')[1]);
  const token = /invite\?token=([\w-]+)/.exec(mail.text)?.[1];
  console.log('3. seven-day link found in the e-mail:', Boolean(token));

  const info = (await (await send('POST', '/v1/invitations/read', { token })).json()) as Record<
    string,
    string
  >;
  console.log('4. invitation screen reads:', info.space, '·', info.role, '·', info.state);
  const invitedCookie = await signUp(invited);
  const joined = await send('POST', '/v1/invitations/accept', { token }, invitedCookie);
  console.log('5. invited address joins:', joined.status);
  const again = await send('POST', '/v1/invitations/accept', { token }, invitedCookie);
  console.log('6. same link again:', again.status);
  const spaces = (await (
    await app.request('/v1/spaces', { headers: { cookie: invitedCookie } })
  ).json()) as {
    spaces: { name: string; role: string }[];
  };
  console.log(
    '7. spaces of the invited person:',
    spaces.spaces.map((s) => `${s.name} (${s.role})`).join(', '),
  );
} finally {
  await db.end();
  await test.drop();
}
