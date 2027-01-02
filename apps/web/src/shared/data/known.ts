import { useEffect, useState } from 'react';
import { call } from './api.ts';

/** The entries of a list that the tool filling it knows; asked only where it changes something. */
export function useKnown(type: string, on: boolean) {
  const [known, setKnown] = useState<{ tool: string; entries: string[] } | null>(null);
  useEffect(() => {
    if (!on) return;
    let here = true;
    call<{ known: typeof known }>('GET', `/v1/me/origins?type=${type}`).then(
      (r) => here && setKnown(r.known),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [type, on]);
  return known;
}
