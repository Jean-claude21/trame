// Proof of spec 002 C4/C5/C10 with real services: a reset e-mail sent by the real sender, received in a
// test inbox (the sender's delivery record and the text that left), its link followed, the new password used. Run:
//   tsx apps/server/scripts/proof-reset-mail.ts  (env: TRAME_TEST_DATABASE_URL, TRAME_MAIL_KEY, TRAME_MAIL_FROM,
//   TESTMAIL_NAMESPACE for the test address). Prints steps only, never a key or a token.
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
import { resendMailer } from '@trame/adapter-resend';

const env = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};
const PUBLIC = 'https://console.test';
const namespace = env('TESTMAIL_NAMESPACE');
const tag = `trame${Date.now()}`;
const address = `${namespace}.${tag}@inbox.testmail.app`;

const test = await createTestDatabase(env('TRAME_TEST_DATABASE_URL'));
const db = createDatabase(test.url);
try {
  await runMigrations(db, [PLATFORM_MIGRATIONS, ACCOUNTS_MIGRATIONS]);
  const app = new Hono();
  app.route(
    '/',
    accountsRoutes({
      db,
      mailer: resendMailer({ apiKey: env('TRAME_MAIL_KEY'), from: env('TRAME_MAIL_FROM') }),
      admins: [],
      publicUrl: PUBLIC,
      log: createLogger('warn'),
    }),
  );
  app.onError((error, c) => {
    const { status, body } = toErrorBody(error);
    return c.json(body, status as 400);
  });
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: PUBLIC },
      body: JSON.stringify(body),
    });

  const first = 'premier-mot-de-passe';
  const up = await post('/auth/sign-up', {
    email: address,
    password: first,
    confirm: first,
    terms: true,
    locale: 'fr',
  });
  console.log('1. account created:', up.status);
  const sentAt = Date.now();
  const forgot = await post('/auth/forgot', { email: address, locale: 'fr' });
  console.log('2. reset asked:', forgot.status);

  // The real sender's own record of the e-mail: its delivery state and the text that left.
  const key = env('TRAME_MAIL_KEY');
  const resend = (path: string) =>
    fetch(`https://api.resend.com${path}`, { headers: { authorization: `Bearer ${key}` } }).then(
      (r) => r.json() as Promise<Record<string, unknown>>,
    );
  let mail:
    { id: string; last_event: string; from: string; subject: string; text: string } | undefined;
  for (let i = 0; i < 30; i++) {
    const list = (await resend('/emails?limit=10')) as { data: { id: string; to: string[] }[] };
    const sent = list.data.find((e) => e.to.includes(address));
    if (sent) {
      const detail = (await resend(`/emails/${sent.id}`)) as typeof mail & {};
      if (detail?.last_event === 'delivered') {
        mail = detail;
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!mail) throw new Error('no delivered e-mail');
  console.log(
    '3. e-mail delivered (sender state):',
    mail.last_event,
    'after',
    Math.round((Date.now() - sentAt) / 1000),
    's at most',
  );
  console.log('   from:', mail.from);
  console.log('   subject:', mail.subject);
  const token = /reset\?token=([\w-]+)/.exec(mail.text)?.[1];
  console.log('   link to', `${PUBLIC}/reset?token=…`, token ? 'found' : 'MISSING');

  const second = 'second-mot-de-passe';
  const reset = await post('/auth/reset', { token, password: second, confirm: second });
  console.log('4. new password saved:', reset.status);
  const again = await post('/auth/reset', { token, password: second, confirm: second });
  console.log(
    '5. same link again:',
    again.status,
    ((await again.json()) as { error: { code: string } }).error.code,
  );
  console.log(
    '6. old password:',
    (await post('/auth/sign-in', { email: address, password: first })).status,
  );
  console.log(
    '7. new password:',
    (await post('/auth/sign-in', { email: address, password: second })).status,
  );
} finally {
  await db.end();
  await test.drop();
}
