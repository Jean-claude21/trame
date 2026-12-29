import { describe, expect, it } from 'vitest';
import { googleSignIn } from './index.ts';

const claims = {
  iss: 'https://accounts.google.com',
  aud: 'client',
  exp: Math.floor(Date.now() / 1000) + 600,
  sub: '1234',
  email: 'ada@example.com',
  email_verified: true,
  name: 'Ada',
};
const answering = (over: object, status = 200) => {
  const sent: URLSearchParams[] = [];
  const token = `x.${Buffer.from(JSON.stringify({ ...claims, ...over })).toString('base64url')}.y`;
  const google = googleSignIn({
    clientId: 'client',
    clientSecret: 'secret',
    redirectUri: 'https://trame.test/auth/google/callback',
    fetch: (async (_url: string, init: RequestInit) => {
      sent.push(init.body as URLSearchParams);
      return Response.json(status === 200 ? { id_token: token } : { error: 'invalid_grant' }, {
        status,
      });
    }) as unknown as typeof fetch,
  });
  return { google, sent };
};

describe('sign in with Google', () => {
  it('asks only who the person is, with a proof key', () => {
    const url = new URL(answering({}).google.authUrl('state', 'verifier'));
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('access_type')).toBeNull();
  });
  it('reads the person', async () => {
    const { google, sent } = answering({});
    expect(await google.person('code', 'verifier')).toEqual({
      sub: '1234',
      email: 'ada@example.com',
      verified: true,
      name: 'Ada',
    });
    expect(sent[0]!.get('code_verifier')).toBe('verifier');
  });
  it('refuses an answer for another application, too old, or an error', async () => {
    await expect(answering({ aud: 'other' }).google.person('c', 'v')).rejects.toThrow();
    await expect(answering({ exp: 1 }).google.person('c', 'v')).rejects.toThrow();
    await expect(answering({ iss: 'https://evil' }).google.person('c', 'v')).rejects.toThrow();
    await expect(answering({}, 400).google.person('c', 'v')).rejects.toThrow();
  });
});
