import { Link } from '@tanstack/react-router';
import * as m from '@/paraglide/messages.js';
import { useConsole } from '@/shared/data/context.tsx';

/** « With Plus », where the switch of something only Plus gives would be. */
export function WithPlus() {
  const { space } = useConsole();
  return (
    <Link
      className="btn sm"
      to="/s/$space/settings"
      params={{ space: space.id }}
      search={{ tab: 'plan' }}
    >
      {m.plan_with_plus()}
    </Link>
  );
}
