import { useEffect, useState } from 'react';
import { BRANDS, mailLogo, type IconName } from '@trame/design';
import { call } from './api.ts';
import * as m from '@/paraglide/messages.js';

export type ToolRight = 'yes' | 'ask' | 'no';
export interface ToolAction {
  name: string;
  title: string;
  description: string;
  schema: { properties?: Record<string, { type?: string | string[]; description?: string }> };
  reads: boolean;
  right: ToolRight;
  fixed: Record<string, string | number | boolean>;
  /** What it carries that goes without asking again (spec 083). */
  inner?: string[];
  /** Of Trame's own services (spec 093): millionths of a euro for one call, or at most. */
  price?: number;
  upTo?: number;
}
export interface Tool {
  id: string;
  name: string;
  kind: 'mcp' | 'api' | 'mail';
  address: string;
  auth: 'none' | 'key' | 'oauth';
  preset: string | null;
  notes: string;
  state: 'sign_in' | 'connected' | 'broken';
  detail: string | null;
  /** What the service itself said, when it refused. */
  words: string | null;
  paused: boolean;
  actions: ToolAction[];
}
export interface OfferedTool {
  id: string;
  name: string;
  address: string;
  auth: 'oauth' | 'key';
  keyAt?: string;
  ready: boolean;
  /** The account it shares with others: one sign-in opens them all (spec 084). */
  account?: string;
  /** Its action that carries others: reading goes, acting asks. */
  carries?: string;
}
export interface ToolCall {
  id: string;
  tool: string;
  preset: string | null;
  action: string;
  input: Record<string, unknown>;
  via: 'console' | 'chat' | 'voice' | 'routine';
  why: string;
  state: 'waiting' | 'running' | 'done' | 'failed' | 'refused';
  result: string | null;
  createdAt: string;
}
export interface ToolList {
  tools: Tool[];
  offered: OfferedTool[];
  available: boolean;
}

export const readTools = () => call<ToolList>('GET', '/v1/me/tools');

/** The person's tools, read again each time `version` changes. */
export function useTools(version = 0): ToolList | null {
  const [list, setList] = useState<ToolList | null>(null);
  useEffect(() => {
    let live = true;
    readTools().then(
      (l) => live && setList(l),
      () => live && setList({ tools: [], offered: [], available: false }),
    );
    return () => {
      live = false;
    };
  }, [version]);
  return list;
}

/** A tool's real logo when Trame knows it, a plug otherwise. */
export const toolLogo = (preset: string | null, address = ''): IconName =>
  (preset && BRANDS[preset]?.icon) ||
  (address.startsWith('imaps:') ? mailLogo(null, emailIn(address)) : 'i-plug');
const emailIn = (address: string) => new URL(address).searchParams.get('email') ?? '';
/** Where a tool is, as a person reads it: a mailbox by its e-mail address. */
export const addressShown = ({ kind, address }: Pick<Tool, 'kind' | 'address'>) =>
  kind === 'mail' ? emailIn(address) : address;

const REASON: Record<string, () => string> = {
  address_refused: m.door_address_refused,
  unreachable: m.door_unreachable,
  sign_in: m.door_sign_in,
  refused: m.door_refused,
  not_allowed: m.door_not_allowed,
  service_off: () => m.door_service_off({ account: m.door_its_provider() }),
  not_a_tool: m.door_not_a_tool,
};
const HOUSE_REASON: Record<string, () => string> = {
  page_not_found: m.service_page_not_found,
  page_too_large: m.service_page_too_large,
  site_refuses: m.service_site_refuses,
  not_a_page: m.service_not_a_page,
  nothing_found: m.service_nothing_found,
  no_feed: m.service_no_feed,
  too_slow: m.service_too_slow,
  busy: m.service_busy,
  service_credit: m.service_credit,
};
/** A reason in words; what the service itself added stays after it. */
export function doorText(reason: string | null): string {
  if (reason && HOUSE_REASON[reason.split(':')[0]!]) return HOUSE_REASON[reason.split(':')[0]!]!();
  const [, code = '', words = ''] = /^([a-z_]+)(?:: (.*))?$/s.exec(reason ?? '') ?? [];
  const said = REASON[code]?.();
  return said ? [said, words].filter(Boolean).join(' · ') : (reason ?? '');
}
/** What is wrong with a service, and what to do about it. */
export function troubleOf(tool: Pick<Tool, 'detail' | 'auth'>, account?: string): string {
  if (tool.detail === 'refused' && tool.auth === 'key') return m.door_refused_key();
  if (tool.detail === 'service_off')
    return m.door_service_off({
      account: (account && BRANDS[account]?.name) || m.door_its_provider(),
    });
  return doorText(tool.detail);
}
/** Whether a new sign-in is what it takes; asking it again is enough otherwise. */
export const signsAgain = (tool: Pick<Tool, 'state' | 'detail' | 'auth'>) =>
  tool.auth === 'oauth' &&
  (tool.state === 'sign_in' || tool.detail === 'not_allowed' || tool.detail === 'refused');
/** Its name, told apart from another service of the same name. */
export const toolName = (tool: { name: string; preset: string | null }) =>
  tool.preset === 'gfiles' ? m.service_gfiles_name({ name: tool.name }) : tool.name;

export const CALL_STATE: Record<ToolCall['state'], () => string> = {
  waiting: m.tool_call_waiting,
  running: m.tool_call_running,
  done: m.tool_call_done,
  failed: m.tool_call_failed,
  refused: m.tool_call_refused,
};
export const CALL_VIA: Record<ToolCall['via'], () => string> = {
  console: m.tool_via_console,
  chat: m.tool_via_chat,
  voice: m.tool_via_voice,
  routine: m.tool_via_routine,
};

/** What a call sends, one line per value, long ones cut. */
export function inputLines(input: Record<string, unknown>): { key: string; value: string }[] {
  return Object.entries(input).map(([key, value]) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    return { key, value: text.length > 600 ? `${text.slice(0, 600)}…` : text };
  });
}

/** Sends the person to the service's own sign-in, or says it opened without. */
export async function signInTool(id: string, back: string): Promise<boolean> {
  const { url } = await call<{ url: string | null }>('POST', `/v1/me/tools/${id}/connect`, {
    back,
  });
  if (url) location.assign(url);
  return !url;
}
