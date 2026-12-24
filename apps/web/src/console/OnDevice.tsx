import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => undefined;

/**
 * What depends on the person's clock is drawn on their device: the server has another time zone, and
 * would draw yesterday around midnight. `before` keeps the place until then.
 */
export function OnDevice({
  children,
  before = null,
}: Readonly<{ children: ReactNode; before?: ReactNode }>) {
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return here ? children : before;
}
