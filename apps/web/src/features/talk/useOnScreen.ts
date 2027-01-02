import { useRouterState } from '@tanstack/react-router';
import { useConsole } from '@/shared/data/context.tsx';

/** What the person has on screen, in words for Trame: « this » means it. */
export function useOnScreen(): string {
  const { structure, files } = useConsole();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const [, , , place = '', id = ''] = pathname.split('/');
  const { e, f, v } = search as { e?: string; f?: string; v?: string };
  const app = place === 'app' ? structure.apps.find((a) => a.id === id) : null;
  const type = place === 'c' ? structure.types.find((t) => t.id === id) : null;
  const view = v ? structure.views.find((x) => x.id === v) : null;
  const file = f ? files.find((x) => x.id === f) : null;
  return [
    app ? `the app ${app.name} (${app.id})` : null,
    type ? `the collection ${type.name} (${type.id})` : null,
    !app && !type && place !== 'talk' ? `the ${place || 'home'} page` : null,
    view ? `the view ${view.name} (${view.id})` : null,
    e ? `the open entry ${e}` : null,
    file ? `the open file ${file.name} (${file.id})` : null,
  ]
    .filter(Boolean)
    .join(', ')
    .slice(0, 300);
}
