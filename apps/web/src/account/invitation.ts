import { createServerFn } from '@tanstack/react-start';
import type { InvitationResponse } from '@trame/contracts';
import type { ModelShown } from '@/console/ModelDrawing.tsx';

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

export interface ShareLink {
  name: string;
  from: string;
  email: string;
  right: 'read' | 'edit';
  state: 'pending' | 'expired' | 'open';
}
/** What the link of a share says, before anyone signs in; null when it is known no more (spec 086). */
export const readShareLink = createServerFn({ method: 'GET' })
  .validator((token: string) => token)
  .handler(async ({ data: token }): Promise<ShareLink | null> => {
    if (!token) return null;
    const response = await fetch(`${API()}/v1/shares/read`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return response.ok ? ((await response.json()) as ShareLink) : null;
  });

/** What a model holds, for anyone who has its link; null when it was stopped (spec 111). */
export const readModelLink = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }): Promise<ModelShown | null> => {
    const response = await fetch(`${API()}/v1/models/${encodeURIComponent(id)}`);
    return response.ok ? ((await response.json()) as ModelShown) : null;
  });

/** Only a path of this console (`/connect?r=…`, `/share`, `/shared?token=…`), never another site. */
export function safeNext(raw: unknown): string | undefined {
  return typeof raw === 'string' &&
    /^\/(connect\?r=[0-9a-f-]{36}|share|shared\?token=[\w-]{43}|model\/[0-9a-f-]{36})$/.test(raw)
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
