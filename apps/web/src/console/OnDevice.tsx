import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => undefined;

/**
 * What depends on the person's clock is drawn on their device: the server has another time zone, and
 * would draw yesterday around midnight.
 */
export function OnDevice({ children }: Readonly<{ children: ReactNode }>) {
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return here ? children : null;
}
