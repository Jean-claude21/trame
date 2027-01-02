import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { BRANDS, Icon, type IconName } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { allHolders, HolderLink, HolderMark } from '@/shared/words/holders.tsx';
import { PINS_TOLD, sourcePin, useToolPins, useTopicPins } from '@/shared/ui/pins.ts';
import { sourceName } from '@/shared/data/sources.ts';
import * as m from '@/paraglide/messages.js';

interface Page {
  key: string;
  to: string;
  icon: IconName;
  name: () => string;
}
const EVERY_DAY = [
  { key: 'home', to: '/s/$space', icon: 'i-home', name: m.nav_home },
  { key: 'talk', to: '/s/$space/talk', icon: 'i-chat', name: m.nav_talk },
  { key: 'agenda', to: '/s/$space/agenda', icon: 'i-cal', name: m.nav_agenda },
] as const satisfies readonly Page[];
/** On the page « Everything else »: each can be pinned in the bar (specs 095, 117). */
export const TOOLS = [
  { key: 'mail', to: '/s/$space/mail', icon: 'i-mail', name: m.nav_mail, hint: m.nav_mail_hint },
  { key: 'all', to: '/s/$space/all', icon: 'i-layers', name: m.nav_views, hint: m.nav_views_hint },
  { key: 'map', to: '/s/$space/map', icon: 'i-merge', name: m.nav_map, hint: m.nav_map_hint },
  {
    key: 'files',
    to: '/s/$space/files',
    icon: 'i-file',
    name: m.nav_files,
    hint: m.nav_files_hint,
  },
  {
    key: 'skills',
    to: '/s/$space/skills',
    icon: 'i-book',
    name: m.nav_skills,
    hint: m.nav_skills_hint,
  },
] as const satisfies readonly (Page & { hint: () => string })[];

/** A pin set on « Everything else » shows at once in the bar. */
function useTold() {
  const [, again] = useState(0);
  useEffect(() => {
    const told = () => again((n) => n + 1);
    window.addEventListener(PINS_TOLD, told);
    return () => window.removeEventListener(PINS_TOLD, told);
  }, []);
}

/** The messages to answer, counted beside Home, where their answers wait. */
export const ToAnswer = ({ count }: Readonly<{ count: number }>) =>
  count ? (
    <span className="cnt" title={m.mail_waiting({ count })}>
      <span aria-hidden="true">{count}</span>
      <span className="sr">{m.mail_waiting({ count })}</span>
    </span>
  ) : null;

/** The pages of every day, and the tools pinned. */
export function BarPages({ path }: Readonly<{ path: string }>) {
  const { space, mail } = useConsole();
  const base = `/s/${space.id}`;
  const tools = useToolPins();
  useTold();
  const at = (key: string) =>
    path.replace(/\/$/, '') === (key === 'home' ? base : `${base}/${key}`);
  return (
    <nav className="nav" aria-label={m.nav_label()}>
      {[...EVERY_DAY, ...TOOLS.filter((t) => tools.on(t.key))].map((p) => (
        <Link
          key={p.key}
          className={`ni${at(p.key) ? ' on' : ''}`}
          aria-current={at(p.key) ? 'page' : undefined}
          to={p.to}
          params={{ space: space.id }}
        >
          <Icon name={p.icon} />
          <span>{p.name()}</span>
          {p.key === 'home' ? <ToAnswer count={mail.count} /> : null}
        </Link>
      ))}
    </nav>
  );
}

/** The topics pinned, the one on screen, and the way to all the others. */
export function BarTopics({ path }: Readonly<{ path: string }>) {
  const { space, structure } = useConsole();
  const holders = allHolders(structure);
  const pins = useTopicPins(
    space.id,
    holders.map((h) => h.id),
  );
  useTold();
  const at = (id: string) => path.split('/').includes(id);
  const tools = useToolPins();
  // A page that is not pinned is found behind « Tout le reste »: the bar itself never moves.
  const page = /\/([a-z-]+)\/?$/.exec(path)?.[1];
  const rest = page === 'apps' || TOOLS.some((t) => t.key === page && !tools.on(t.key));
  return (
    <nav className="nav topics" aria-label={m.nav_apps_bar()}>
      {holders
        .filter((h) => pins.on(h.id) || at(h.id))
        .map((holder) => (
          <HolderLink
            key={holder.id}
            className={`ni${at(holder.id) ? ' on' : ''}`}
            space={space.id}
            holder={holder}
          >
            <HolderMark holder={holder} />
            <span>{holder.name}</span>
            {holder.types.length > 1 ? (
              <small
                title={`${m.topic_lists({ count: holder.types.length })} : ${holder.types.map((t) => t.name).join(', ')}`}
              >
                <Icon name="i-layers" />
                <span aria-hidden="true">{holder.types.length}</span>
                <span className="sr">{m.topic_lists({ count: holder.types.length })}</span>
              </small>
            ) : null}
          </HolderLink>
        ))}
      {Object.entries(BRANDS)
        .filter(([id]) => tools.on(sourcePin(id)))
        .map(([id, brand]) => (
          <Link
            key={id}
            className={`ni${path.endsWith(`/source/${id}`) ? ' on' : ''}`}
            aria-current={path.endsWith(`/source/${id}`) ? 'page' : undefined}
            to="/s/$space/source/$tool"
            params={{ space: space.id, tool: id }}
          >
            <span className="hmark">
              <Icon name={brand.icon} />
            </span>
            <span>{sourceName(id)}</span>
          </Link>
        ))}
      <Link
        className={`ni${rest ? ' on' : ''}`}
        aria-current={rest ? 'page' : undefined}
        to="/s/$space/apps"
        params={{ space: space.id }}
      >
        <span className="hmark">
          <Icon name="i-more" />
        </span>
        <span>{m.nav_rest()}</span>
      </Link>
    </nav>
  );
}
