import { useNavigate } from '@tanstack/react-router';

/** Opens an entry's sheet beside the page. */
export function useOpenEntry() {
  const navigate = useNavigate();
  return (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
}
