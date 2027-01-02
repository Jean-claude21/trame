import { read } from '@/shared/data/api.ts';
import * as m from '@/paraglide/messages.js';

/** What an access may do in one app (spec 039): the same three rights for an AI and a program. */
export type Right = 'none' | 'read' | 'edit';
export const RIGHTS: Right[] = ['none', 'read', 'edit'];
export const RIGHT_NAME: Record<Right, () => string> = {
  none: m.access_right_none,
  read: m.assistant_access_read,
  edit: m.assistant_access_edit,
};

export interface AccessSettings {
  rights: Record<string, Right>;
  /** Calls a day, at most; null for no limit. */
  dailyLimit: number | null;
  /** What it writes arrives to check. */
  verify: boolean;
  /** An AI only: the outside tools of the person. */
  outside?: boolean;
}
interface Common extends AccessSettings {
  id: string;
  name: string;
  paused: boolean;
  usedToday: number;
}
/** An AI the person connected: it acts in all their spaces, its general right used by default. */
export interface Assistant extends Common {
  kind: 'assistant';
  access: Exclude<Right, 'none'>;
  connectedAt: string;
  /** It may use the outside tools the person connected. */
  outside: boolean;
  lastUsedAt: string | null;
}
/** A program with a key of one space. */
export interface Program extends Common {
  kind: 'program';
  keyTail: string;
}
export type Access = Assistant | Program;

/** Everything that reads or writes in the person's place: their AIs, then the space's programs. */
export async function readAccesses(space: string): Promise<{ accesses: Access[]; url: string }> {
  const [{ assistants, url }, { keys }] = await Promise.all([
    read<{ assistants: Omit<Assistant, 'kind'>[]; url: string }>('/v1/assistants'),
    read<{ keys: Omit<Program, 'kind'>[] }>(`/v1/spaces/${space}/keys`),
  ]);
  return {
    accesses: [
      ...assistants.map((a) => ({ ...a, kind: 'assistant' as const })),
      ...keys.map((k) => ({ ...k, kind: 'program' as const })),
    ],
    url,
  };
}

/** Where an access is changed. */
export const accessPath = (space: string, a: Pick<Access, 'kind' | 'id'>) =>
  a.kind === 'assistant' ? `/v1/assistants/${a.id}` : `/v1/spaces/${space}/keys/${a.id}`;

/** How the address names the sheet of an access (`add` in the search). */
export const accessSheet = (a: Pick<Access, 'kind' | 'id'>) => `${a.kind}:${a.id}`;
