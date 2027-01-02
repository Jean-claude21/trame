import { useEffect, useRef } from 'react';
import { unknownNames } from '@trame/contracts';
import { call } from './api.ts';
import { useConsole } from './context.tsx';
import { canShape } from './shapes.ts';

/**
 * Asks Trame, behind the page, what the names no word knows look like (spec 136). Each name is asked
 * once: the space keeps the answer, and even that there is none.
 */
export function LookFinder() {
  const { space, structure, refresh } = useConsole();
  const asked = useRef('');
  const names = canShape(space) ? unknownNames(structure, structure.looks) : [];
  const key = names.length ? `${space.id} ${names.map((n) => n.name).join('|')}` : '';
  useEffect(() => {
    if (!key || asked.current === key) return;
    asked.current = key;
    call<{ looks: object }>('POST', `/v1/spaces/${space.id}/looks/find`)
      .then(({ looks }) =>
        Object.keys(looks).length > Object.keys(structure.looks ?? {}).length
          ? refresh()
          : undefined,
      )
      .catch(() => undefined);
  }, [key, space.id, structure.looks, refresh]);
  return null;
}
