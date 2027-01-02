import type { SharedPart } from '@/shared/data/shapes.ts';
import * as m from '@/paraglide/messages.js';

export type Right = SharedPart['right'];
export const RIGHTS = ['read', 'edit'] as const satisfies readonly Right[];
/** A right, in the words of who gives it. */
export const RIGHT_NAME: Record<Right, () => string> = {
  read: m.share_right_read,
  edit: m.share_right_edit,
};
export type FieldsShown = Record<string, string[]>;
export type Part = { kind: SharedPart['kind']; target: string; name: string };

export interface ShareRow {
  id: string;
  kind: Part['kind'];
  target: string;
  name: string | null;
  email: string;
  right: Right;
  fields: FieldsShown;
  state: 'pending' | 'expired' | 'open';
  createdAt: string;
}
export interface Preview {
  name: string;
  entries: number;
  types: { id: string; name: string; fields: { key: string; label: string; shown: boolean }[] }[];
}
export const STATE_NAME: Record<ShareRow['state'], () => string> = {
  pending: m.share_state_pending,
  expired: m.share_state_expired,
  open: m.share_state_open,
};
