import type { Identity } from './ports.ts';

/**
 * A stand-in for Google in development and tests, never in production: it sends the person straight
 * back, as the address written before the @ in the code.
 */
export function localIdentity(options: { callbackUrl: string }): Identity {
  return {
    id: 'local',
    authUrl: (state) =>
      `${options.callbackUrl}?${new URLSearchParams({ code: 'local', state }).toString()}`,
    person: async (code) => ({
      sub: `local-${code}`,
      email: `${code}@example.com`,
      verified: !code.startsWith('unverified'),
      name: code[0]!.toUpperCase() + code.slice(1),
    }),
  };
}
