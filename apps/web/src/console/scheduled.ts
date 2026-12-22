import type { IconName } from '@trame/design';
import { BRANDS, SCHEDULERS_AT } from '@trame/design';
import * as m from '@/paraglide/messages.js';

/** What a scheduled task of the person's own AI does in Trame: only what they filled in. */
export interface ScheduledAsk {
  space: string;
  /** A saved view that says what waits. */
  view?: string | undefined;
  skill?: string | undefined;
  text?: string | undefined;
}

/** The words to paste in the assistant's own scheduled task, or null while nothing is asked. */
export function scheduledPrompt(ask: ScheduledAsk): string | null {
  const text = ask.text?.trim();
  if (!ask.skill && !text) return null;
  const steps = [
    ask.view ? m.sched_p_view({ name: ask.view }) : null,
    ask.skill ? m.sched_p_skill({ name: ask.skill }) : null,
    text || null,
    m.sched_p_check(),
    m.sched_p_end(),
  ].filter((line): line is string => Boolean(line));
  return [m.sched_p_head({ space: ask.space }), ...steps.map((s, i) => `${i + 1}. ${s}`)].join(
    '\n',
  );
}

/** Where each assistant keeps its scheduled tasks: its own help said so on 22/12/2026. */
export const SCHEDULERS: {
  id: string;
  name: string;
  icon: IconName;
  url: string;
  help: string;
  steps: (() => string)[];
  note: () => string;
}[] = [
  {
    id: 'chatgpt',
    name: BRANDS.chatgpt!.name,
    icon: BRANDS.chatgpt!.icon,
    ...SCHEDULERS_AT.chatgpt,
    steps: [m.sched_chatgpt_1, m.sched_chatgpt_2],
    note: m.sched_chatgpt_note,
  },
  {
    id: 'claude',
    name: BRANDS.claude!.name,
    icon: BRANDS.claude!.icon,
    ...SCHEDULERS_AT.claude,
    steps: [m.sched_claude_1, m.sched_claude_2, m.sched_claude_3],
    note: m.sched_claude_note,
  },
];
