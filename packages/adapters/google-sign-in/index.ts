import { createHash } from 'node:crypto';

/**
 * Sign in with Google (OpenID Connect, code flow with PKCE). It asks who the person is and nothing
 * else: no refresh token, no access to their data. The shape matches `Identity` of
 * features/accounts; no Google type leaves this file.
 */
export interface GoogleSignInOptions {
  clientId: string;
  clientSecret: string;
  /** e.g. https://trame.example/auth/google/callback */
  redirectUri: string;
  fetch?: typeof fetch;
}

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export function googleSignIn(options: GoogleSignInOptions) {
  const http = options.fetch ?? fetch;
  return {
    id: 'google',
    authUrl: (state: string, verifier: string): string =>
      `${AUTH}?${new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        state,
      })}`,

    async person(code: string, verifier: string) {
      const response = await http(TOKEN, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: options.clientId,
          client_secret: options.clientSecret,
          redirect_uri: options.redirectUri,
          grant_type: 'authorization_code',
          code,
          code_verifier: verifier,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { id_token?: string };
      const payload = body.id_token?.split('.')[1];
      if (!response.ok || !payload) throw new Error(`google sign-in refused (${response.status})`);
      // The token comes straight from Google over TLS: its claims are read, its signature is not
      // needed (OpenID Connect Core, 3.1.3.7).
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        iss?: string;
        aud?: string;
        exp?: number;
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      if (
        !ISSUERS.includes(claims.iss ?? '') ||
        claims.aud !== options.clientId ||
        (claims.exp ?? 0) * 1000 < Date.now() ||
        !claims.sub ||
        !claims.email
      )
        throw new Error('google sign-in: the answer is not for this application');
      return {
        sub: claims.sub,
        email: claims.email,
        verified: claims.email_verified === true,
        name: claims.name ?? null,
      };
    },
  };
}
