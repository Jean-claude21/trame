import { createContext, useContext } from 'react';
import { useNavigate } from '@tanstack/react-router';

/** Set where there is no room for a sheet (the companion, spec 052): the entry opens in Trame. */
export const OpenElsewhere = createContext<((entry: string) => void) | null>(null);

/** Opens an entry's sheet beside the page. */
export function useOpenEntry() {
  const navigate = useNavigate();
  const elsewhere = useContext(OpenElsewhere);
  return (id: string) =>
    elsewhere
      ? elsewhere(id)
      : void navigate({
          to: '.',
          search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
        });
}
