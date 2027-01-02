import { Icon } from '@trame/design';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** From here the day's end is said before it comes. */
const NEAR = 0.8;
const percent = (used: number) => Math.min(100, Math.floor(used * 100));

/** Settings › Plan: how much of the day's written AI is used, never in money (spec 078). */
export function AiToday() {
  const { available, used, own } = useTalk();
  if (!available) return null;
  const n = percent(used);
  const title = own ? m.own_ai_day_title() : m.ai_day_title();
  return (
    <section className="ai-day">
      <p>
        <b>{title}</b>
        <span>{used > 0 && n < 1 ? m.ai_day_little() : m.ai_day_used({ n })}</span>
      </p>
      <progress max={100} value={n} aria-label={title} />
      <small>{own ? m.own_ai_day_hint() : m.ai_day_hint()}</small>
    </section>
  );
}

/** In the conversation, when little is left. */
export function AiNearEnd() {
  const { available, used, own } = useTalk();
  // Their own limit is said in its place, where it can be changed.
  if (!available || used < NEAR || (own && used < 1)) return null;
  return (
    <p className="ai-near" role="status">
      <Icon name="i-alert" />
      {own
        ? m.error_own_ai_day_spent()
        : used >= 1
          ? m.ai_day_over()
          : m.ai_day_near({ n: percent(used) })}
    </p>
  );
}
