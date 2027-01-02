import { Link } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import type { SharedPart, SharedRow } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import * as m from '@/paraglide/messages.js';

export const PART_ICON: Record<SharedPart['kind'], IconName> = {
  app: 'i-apps',
  type: 'i-inbox',
  view: 'i-eye',
  entry: 'i-note',
};

/** The way to something shared with the person, from the bar and the phone's list. */
export function SharedLink({
  shared,
  className,
  tall = false,
}: Readonly<{ shared: SharedRow; className: string; tall?: boolean }>) {
  const { space } = useConsole();
  return (
    <Link
      className={className}
      to="/s/$space/shared/$share"
      params={{ space: space.id, share: shared.id }}
      title={m.shared_by({ from: shared.from })}
    >
      <Icon name={PART_ICON[shared.kind]} />
      {tall ? (
        <span className="body">
          <b>{shared.name}</b>
          <small>{m.shared_by({ from: shared.from })}</small>
        </span>
      ) : (
        <span>{shared.name}</span>
      )}
    </Link>
  );
}
