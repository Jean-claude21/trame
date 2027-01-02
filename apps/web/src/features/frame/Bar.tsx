import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { allHolders, HolderLink, HolderMark } from '@/shared/words/holders.tsx';
import { PINS_TOLD, useToolPins, useTopicPins } from './pins.ts';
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

/** Pinned by themselves: the mail, once a mailbox is connected. */
export const ownTools = (mail: { boxes: number }) => (mail.boxes ? ['mail'] : []);

/** A pin set on « Everything else » shows at once in the bar. */
function useTold() {
  const [, again] = useState(0);
  useEffect(() => {
    const told = () => again((n) => n + 1);
    window.addEventListener(PINS_TOLD, told);
    return () => window.removeEventListener(PINS_TOLD, told);
  }, []);
}

/** The pages of every day, and the tools pinned. */
export function BarPages({ path }: Readonly<{ path: string }>) {
  const { space, mail } = useConsole();
  const base = `/s/${space.id}`;
  const tools = useToolPins(ownTools(mail));
  useTold();
  const at = (key: string) =>
    path.replace(/\/$/, '') === (key === 'home' ? base : `${base}/${key}`);
  return (
    <nav className="nav" aria-label={m.nav_label()}>
      {[...EVERY_DAY, ...TOOLS.filter((t) => tools.on(t.key) || at(t.key))].map((p) => (
        <Link
          key={p.key}
          className={`ni${at(p.key) ? ' on' : ''}`}
          aria-current={at(p.key) ? 'page' : undefined}
          to={p.to}
          params={{ space: space.id }}
        >
          <Icon name={p.icon} />
          <span>{p.name()}</span>
          {p.key === 'mail' && mail.count ? (
            <span className="cnt" title={m.mail_to_answer()}>
              {mail.count}
            </span>
          ) : null}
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
  const rest = /\/apps\/?$/.test(path);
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
