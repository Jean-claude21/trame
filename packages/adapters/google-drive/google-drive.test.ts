import { describe, expect, it } from 'vitest';
import { DriveRefused, googleDrive } from './index.ts';

type Seen = { url: string; method: string; body: string; headers: Record<string, string> };

/** A fetch that answers like Google's endpoints and keeps what it was sent. */
function fakeFetch(answers: ((s: Seen) => Response | undefined)[]) {
  const seen: Seen[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const body = init?.body;
    const s: Seen = {
      url: String(input),
      method: init?.method ?? 'GET',
      body: body instanceof Buffer ? body.toString('utf8') : String(body ?? ''),
      headers: Object.fromEntries(
        Object.entries((init?.headers as Record<string, string>) ?? {}).map(([k, v]) => [
          k.toLowerCase(),
          v,
        ]),
      ),
    };
    seen.push(s);
    for (const answer of answers) {
      const r = answer(s);
      if (r) return r;
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
  return { fn, seen };
}

const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const options = {
  clientId: 'cid',
  clientSecret: 'secret',
  redirectUri: 'https://t.test/auth/drive/callback',
};

describe('the Google Drive adapter', () => {
  it('asks only for the files Trame creates, offline', () => {
    const url = new URL(googleDrive(options).authUrl('st'));
    expect(url.searchParams.get('scope')).toBe(
      'openid email https://www.googleapis.com/auth/drive.file',
    );
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('state')).toBe('st');
    expect(url.searchParams.get('redirect_uri')).toBe(options.redirectUri);
  });

  it('exchanges a code and reads the email from the id token', async () => {
    const idToken = `x.${Buffer.from(JSON.stringify({ email: 'jo@gmail.test' })).toString('base64url')}.y`;
    const { fn, seen } = fakeFetch([
      (s) =>
        s.url.startsWith('https://oauth2.googleapis.com/token')
          ? json({ access_token: 'a', refresh_token: 'r', expires_in: 3600, id_token: idToken })
          : undefined,
    ]);
    const got = await googleDrive({ ...options, fetch: fn }).exchange('code-1');
    expect(got).toMatchObject({ refreshToken: 'r', accessToken: 'a', email: 'jo@gmail.test' });
    expect(seen[0]!.body).toContain('grant_type=authorization_code');
    expect(seen[0]!.body).toContain('code=code-1');
  });

  it('finds or makes each folder of the path, then uploads in one multipart request', async () => {
    const { fn, seen } = fakeFetch([
      (s) =>
        s.method === 'GET' && s.url.includes('/drive/v3/files?') && s.url.includes('Trame')
          ? json({ files: [{ id: 'f-trame' }] })
          : undefined,
      (s) =>
        s.method === 'GET' && s.url.includes('/drive/v3/files?') ? json({ files: [] }) : undefined,
      (s) =>
        s.method === 'POST' && s.url.startsWith('https://www.googleapis.com/drive/v3/files')
          ? json({ id: 'f-app' })
          : undefined,
      (s) =>
        s.url.startsWith('https://www.googleapis.com/upload/drive/v3/files')
          ? json({ id: 'file-9', webViewLink: 'https://drive.test/9' })
          : undefined,
    ]);
    const drive = googleDrive({ ...options, fetch: fn });
    const parent = await drive.folder('tok', ['Trame', "L'atelier"]);
    expect(parent).toBe('f-app');
    const created = seen.find((s) => s.method === 'POST')!;
    expect(JSON.parse(created.body)).toEqual({
      name: "L'atelier",
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['f-trame'],
    });
    // The quote in the name is escaped in the query.
    expect(new URL(seen[1]!.url).searchParams.get('q')).toContain("name = 'L\\'atelier'");

    const made = await drive.upload('tok', {
      parent,
      name: 'bail.pdf',
      mime: 'application/pdf',
      bytes: new TextEncoder().encode('%PDF'),
    });
    expect(made).toEqual({ id: 'file-9', link: 'https://drive.test/9' });
    const up = seen.at(-1)!;
    expect(up.headers.authorization).toBe('Bearer tok');
    expect(up.headers['content-type']).toMatch(/^multipart\/related; boundary=/);
    expect(up.body).toContain('{"name":"bail.pdf","parents":["f-app"]}');
    expect(up.body).toContain('%PDF');
  });

  it('writes a file of its own again, moved and renamed; one gone or in the bin is said so (063)', async () => {
    const seen: { url: string; method: string; body: string }[] = [];
    let state: Response;
    const drive = googleDrive({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'https://trame.test/back',
      fetch: (async (url: string, init: RequestInit = {}) => {
        seen.push({
          url: String(url),
          method: init.method ?? 'GET',
          body: String(init.body ?? ''),
        });
        return init.method ? Response.json({ id: 'f1' }) : state;
      }) as typeof fetch,
    });
    const file = {
      parent: 'new',
      name: 'Lac.md',
      mime: 'text/markdown',
      bytes: new TextEncoder().encode('# Lac'),
    };
    state = Response.json({ parents: ['old'], trashed: false });
    expect(await drive.rewrite('a', 'f1', file)).toBe(true);
    expect(seen[1]!.method).toBe('PATCH');
    expect(seen[1]!.url).toContain('addParents=new&removeParents=old');
    expect(seen[1]!.body).toContain('"name":"Lac.md"');
    expect(seen[1]!.body).toContain('# Lac');
    state = Response.json({ parents: ['new'], trashed: true });
    expect(await drive.rewrite('a', 'f1', file)).toBe(false);
    state = new Response('', { status: 404 });
    expect(await drive.rewrite('a', 'f1', file)).toBe(false);
    expect(seen).toHaveLength(4);
    await drive.bin('a', 'f1');
    expect(seen[4]!.body).toBe('{"trashed":true}');
  });

  it('gives null for a file gone from the Drive, and refuses loudly otherwise', async () => {
    const { fn } = fakeFetch([
      (s) => (s.url.includes('/files/trashed?') ? json({ trashed: true }) : undefined),
      (s) => (s.url.includes('/files/boom?') ? new Response('no', { status: 500 }) : undefined),
    ]);
    const drive = googleDrive({ ...options, fetch: fn });
    expect(await drive.download('tok', 'gone')).toBeNull();
    expect(await drive.download('tok', 'trashed')).toBeNull();
    await expect(drive.download('tok', 'boom')).rejects.toBeInstanceOf(DriveRefused);
  });
});
