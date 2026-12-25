import { createServerFn } from '@tanstack/react-start';
import type { InvitationResponse } from '@trame/contracts';

const API = () => process.env.TRAME_API_URL ?? 'http://127.0.0.1:8787';

/** What an invitation link says, read on the server before anyone signs in; null when unknown. */
export const readInvitation = createServerFn({ method: 'GET' })
  .validator((token: string) => token)
  .handler(async ({ data: token }): Promise<InvitationResponse | null> => {
    if (!token) return null;
    const response = await fetch(`${API()}/v1/invitations/read`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return response.ok ? ((await response.json()) as InvitationResponse) : null;
  });

/** Only a path of this console (`/connect?r=…`, `/share`), never another site. */
export function safeNext(raw: unknown): string | undefined {
  return typeof raw === 'string' && /^\/(connect\?r=[0-9a-f-]{36}|share)$/.test(raw)
    ? raw
    : undefined;
}

/** After signing up or in from an invitation: joins the space, then opens the application. */
export async function joinAfterEntry(token: string, next?: string): Promise<void> {
  if (token) {
    const response = await fetch('/v1/invitations/accept', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    }).catch(() => null);
    // Entered with another address, or too late: the invitation's page says it and what to do.
    if (!response?.ok) {
      window.location.href = `/invite?token=${encodeURIComponent(token)}`;
      return;
    }
    if (!next) {
      const { spaceId } = (await response.json()) as { spaceId: string };
      window.location.href = `/s/${spaceId}`;
      return;
    }
  }
  window.location.href = next ?? '/';
}
