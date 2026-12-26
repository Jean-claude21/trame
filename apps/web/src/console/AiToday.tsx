import { Icon } from '@trame/design';
import { useTalk } from './talk.ts';
import * as m from '@/paraglide/messages.js';

/** From here the day's end is said before it comes. */
const NEAR = 0.8;
const percent = (used: number) => Math.min(100, Math.floor(used * 100));

/** Settings › Plan: how much of the day's written AI is used, never in money (spec 078). */
export function AiToday() {
  const { available, used } = useTalk();
  if (!available) return null;
  const n = percent(used);
  return (
    <section className="ai-day">
      <p>
        <b>{m.ai_day_title()}</b>
        <span>{used > 0 && n < 1 ? m.ai_day_little() : m.ai_day_used({ n })}</span>
      </p>
      <progress max={100} value={n} aria-label={m.ai_day_title()} />
      <small>{m.ai_day_hint()}</small>
    </section>
  );
}

/** In the conversation, when little is left. */
export function AiNearEnd() {
  const { available, used } = useTalk();
  if (!available || used < NEAR) return null;
  return (
    <p className="ai-near" role="status">
      <Icon name="i-alert" />
      {used >= 1 ? m.ai_day_over() : m.ai_day_near({ n: percent(used) })}
    </p>
  );
}
