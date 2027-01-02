import * as m from '@/paraglide/messages.js';

/** Keeps something in the bar, or takes it out. */
export function Pin({
  on,
  name,
  onPin,
}: Readonly<{ on: boolean; name: string; onPin: () => void }>) {
  return (
    <button
      className={`btn sm pin${on ? '' : ' ghost'}`}
      type="button"
      aria-pressed={on}
      aria-label={on ? m.nav_unpin({ name }) : m.nav_pin({ name })}
      onClick={onPin}
    >
      {on ? m.nav_pinned_short() : m.nav_pin_short()}
    </button>
  );
}
