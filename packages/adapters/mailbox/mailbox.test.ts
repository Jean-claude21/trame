import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { boxAt, findServers, gmailWay, mailboxDoor, standardWay } from './index.ts';
import { fakeMailbox, type FakeMailbox } from './fake.ts';

const refuse = (reason: string, said?: string) =>
  Object.assign(new Error(said ?? reason), { reason });
const options = { isInside: (a: string) => a.startsWith('127.') || a.startsWith('10.'), refuse };
const FILE = Buffer.from('%PDF-1.4 déroulé');

describe('any mailbox by IMAP and SMTP (spec 095)', () => {
  let box: FakeMailbox;
  const door = mailboxDoor({ ...options, local: true });
  const link = () => ({ address: box.address, secrets: { key: box.pass } });
  const call = async (action: string, input: Record<string, unknown>) =>
    (await door.call(link(), action, input)).text;

  beforeAll(async () => {
    box = await fakeMailbox('alex@boite.test');
    box.receive(
      `From: "Claire Morel" <claire@acme.test>
To: alex@boite.test
Subject: Entretien
Message-ID: <one@acme.test>
Date: Tue, 29 Dec 2026 08:42:00 +0000
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary=b

--b
Content-Type: text/plain; charset=utf-8

Êtes-vous libre jeudi ?
--b
Content-Type: application/pdf; name="plan.pdf"
Content-Disposition: attachment; filename="plan.pdf"
Content-Transfer-Encoding: base64

${FILE.toString('base64')}
--b--`,
    );
    box.receive(
      'From: shop@acme.test\nTo: alex@boite.test\nSubject: Promo\nMessage-ID: <two@acme.test>\n\nSoldes',
      new Date('2026-11-01T10:00:00Z'),
    );
  });
  afterAll(() => box.close());

  it('opens, and says what it can do', async () => {
    const actions = await door.actions(link());
    expect(actions.filter((a) => a.reads).map((a) => a.name)).toEqual([
      'search_messages',
      'read_message',
      'get_file',
    ]);
    expect(actions.find((a) => !a.reads)?.name).toBe('send_message');
  });

  it('tells a wrong password from a silent server', async () => {
    await expect(door.actions({ ...link(), secrets: { key: 'nope' } })).rejects.toMatchObject({
      reason: 'sign_in',
    });
    const gone = await fakeMailbox('x@y.test');
    await gone.close();
    await expect(
      door.actions({ address: gone.address, secrets: { key: 'k' } }),
    ).rejects.toMatchObject({ reason: 'unreachable' });
  });

  it('lists, searches, reads and gives the files', async () => {
    const all = standardWay.listed(
      await call('search_messages', { since: '2026-12-01', limit: 10 }),
    );
    expect(all.map((l) => [l.name, l.subject])).toEqual([['Claire Morel', 'Entretien']]);
    const found = standardWay.listed(await call('search_messages', { words: 'soldes' }));
    expect(found.map((l) => l.subject)).toEqual(['Promo']);
    const one = await call('search_messages', { limit: 1 });
    const rest = await call('search_messages', { limit: 1, skip: Number(standardWay.next(one)) });
    expect(standardWay.listed(one)[0]!.subject).toBe('Promo');
    expect(standardWay.listed(rest)[0]!.subject).toBe('Entretien');
    expect(standardWay.next(rest)).toBeNull();
    const id = all[0]!.id;
    const mail = standardWay.opened(await call('read_message', { id }), id);
    expect(mail.text).toContain('Êtes-vous libre jeudi ?');
    expect(mail.files).toMatchObject([{ n: 0, name: 'plan.pdf', type: 'application/pdf' }]);
    const file = JSON.parse(await call('get_file', { id, n: 0 })) as { content: string };
    expect(Buffer.from(file.content, 'base64').equals(FILE)).toBe(true);
  });

  it('answers in the conversation, its files whole', async () => {
    const { action, input } = standardWay.send({
      to: [],
      cc: [],
      subject: '',
      body: 'Oui, à jeudi.',
      answers: 'INBOX:1',
      attachments: [
        { filename: 'CV.pdf', mimeType: 'application/pdf', content: FILE.toString('base64') },
      ],
    });
    await call(action, input);
    const [left] = box.sent.slice(-1);
    expect(left!.to).toEqual(['claire@acme.test']);
    expect(left!.raw).toMatch(/In-Reply-To: <one@acme.test>/i);
    expect(left!.raw).toMatch(/Subject: Re: Entretien/);
    expect(left!.raw).toContain('CV.pdf');
    expect(left!.raw.replace(/\s/g, '')).toContain(FILE.toString('base64'));
  });

  it('never points inside a network, nor at another port', async () => {
    const outside = mailboxDoor(options);
    for (const address of [
      'imaps://a%40b.test@10.0.0.5:993?smtp=10.0.0.5:465&email=a@b.test',
      'imaps://a%40b.test@127.0.0.1:993?smtp=8.8.8.8:465&email=a@b.test',
      'imaps://a%40b.test@8.8.8.8:5432?smtp=8.8.8.8:465&email=a@b.test',
      box.address,
    ])
      await expect(outside.actions({ address, secrets: { key: 'k' } })).rejects.toMatchObject({
        reason: 'address_refused',
      });
    expect(boxAt('https://a@b.test')).toBeNull();
  });
});

describe('the ways to other mailboxes', () => {
  it('reads what Gmail’s own tools answer', () => {
    const listed = gmailWay.listed(
      JSON.stringify({
        threads: [
          {
            id: 't1',
            messages: [
              { id: 'm1', sender: 'claire@acme.test', subject: 'A', date: '2026-12-28T10:00:00Z' },
              {
                id: 'm2',
                sender: 'Claire <claire@acme.test>',
                subject: 'Re: A',
                date: '2026-12-29T10:00:00Z',
                viewUrl: 'https://mail.test/m2',
              },
              {
                id: 'm3',
                sender: 'me@acme.test',
                date: '2026-12-29T11:00:00Z',
                labelIds: ['SENT'],
              },
            ],
          },
        ],
      }),
    );
    expect(listed).toMatchObject([{ id: 'm2', name: 'Claire', from: 'claire@acme.test' }]);
    expect(gmailWay.listed('not json')).toEqual([]);
    expect(gmailWay.next(JSON.stringify({ nextPageToken: 'p2' }))).toBe('p2');
    expect(gmailWay.next('{}')).toBeNull();
    expect(gmailWay.list({ since: '', words: 'a', limit: 5, page: 'p2' }).input).toMatchObject({
      pageToken: 'p2',
    });
    expect(
      gmailWay.send({
        to: [],
        cc: [],
        subject: 'x',
        body: 'b',
        answers: 'm2',
        attachments: [],
      }),
    ).toEqual({ action: 'reply', input: { messageId: 'm2', body: 'b' } });
  });

  it('finds the servers of an address, or says it takes no password', async () => {
    const xml = (auth: string) => `<incomingServer type="imap"><hostname>imap.s.test</hostname>
      <port>993</port><socketType>SSL</socketType><username>%EMAILLOCALPART%</username>
      <authentication>${auth}</authentication></incomingServer><outgoingServer type="smtp">
      <hostname>smtp.s.test</hostname><port>587</port><socketType>STARTTLS</socketType></outgoingServer>`;
    const answer = (auth: string) => (async () => new Response(xml(auth))) as typeof fetch;
    expect(await findServers('ada@s.test', answer('password-cleartext'))).toEqual({
      user: 'ada',
      imap: { host: 'imap.s.test', port: 993 },
      smtp: { host: 'smtp.s.test', port: 587 },
      sure: 'known',
    });
    expect((await findServers('ada@s.test', answer('OAuth2'))).sure).toBe('closed');
    expect((await findServers('ada@proton.me', answer('OAuth2'))).sure).toBe('local');
    const none = (async () => new Response('', { status: 404 })) as typeof fetch;
    expect(await findServers('ada@nowhere.invalid', none)).toMatchObject({
      imap: { host: 'imap.nowhere.invalid' },
      sure: 'guess',
    });
  });
});
