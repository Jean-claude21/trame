import { useEffect, useState } from 'react';
import { BRANDS, type IconName } from '@trame/design';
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
}
export interface Tool {
  id: string;
  name: string;
  kind: 'mcp' | 'api';
  address: string;
  auth: 'none' | 'key' | 'oauth';
  preset: string | null;
  notes: string;
  state: 'sign_in' | 'connected' | 'broken';
  detail: string | null;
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
export const toolLogo = (preset: string | null): IconName =>
  (preset && BRANDS[preset]?.icon) || 'i-plug';

const REASON: Record<string, () => string> = {
  address_refused: m.door_address_refused,
  unreachable: m.door_unreachable,
  sign_in: m.door_sign_in,
  refused: m.door_refused,
  not_a_tool: m.door_not_a_tool,
};
export const doorText = (reason: string | null) => REASON[reason ?? '']?.() ?? reason ?? '';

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
