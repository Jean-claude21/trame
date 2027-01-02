import { Link, useRouterState } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { useConsole } from '@/shared/data/context.tsx';
import { allHolders } from '@/shared/words/holders.tsx';
import { TAB_NAME, type SettingsTab } from '@/features/settings/index.ts';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

const PAGE: Record<string, () => string> = {
  agenda: m.agenda_title,
  all: m.nav_apps,
  apps: m.nav_apps,
  files: m.nav_files,
  history: m.nav_history,
  mail: m.nav_mail,
  map: m.map_title,
  'new-app': m.app_new,
  skills: m.nav_skills,
  source: TAB_NAME.services,
  talk: m.talk_title,
};

/** The name of the page, in the phone's top bar: the page's own heading stays for a screen reader. */
export function PhoneTitle() {
  const { space, structure, shared } = useConsole();
  const name = useRouterState({
    select: ({ location }) => {
      const [, , , page = '', id] = location.pathname.split('/');
      if (page === 'app' || page === 'c')
        return allHolders(structure).find((h) => h.id === id)?.name;
      if (page === 'shared') return shared.find((s) => s.id === id)?.name;
      if (page === 'settings')
        return (
          TAB_NAME[(location.search as { tab?: SettingsTab }).tab as SettingsTab] ?? m.nav_settings
        )();
      return PAGE[page]?.();
    },
  });
  return (
    <span className="mtitle" aria-hidden="true">
      {name ?? space.name}
    </span>
  );
}

/** The phone's five places (spec 107): what one goes to every day, Talk under the thumb. */
export function PhoneBar() {
  const { space, mail } = useConsole();
  const talk = useTalk();
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, '') });
  const base = `/s/${space.id}`;
  const on = (...pages: string[]) =>
    pages.some((p) => path === `${base}${p}` || (p && path.startsWith(`${base}${p}/`))) ? 'on' : '';
  const params = { space: space.id };
  return (
    <nav className="bnav" aria-label={m.nav_label()}>
      <Link className={on('')} to="/s/$space" params={params}>
        <Icon name="i-home" />
        <span>{m.nav_home()}</span>
      </Link>
      <Link className={on('/apps', '/app', '/c', '/shared')} to="/s/$space/apps" params={params}>
        <Icon name="i-apps" />
        <span>{m.nav_collections_short()}</span>
      </Link>
      <button
        className="bn-talk"
        type="button"
        aria-haspopup="dialog"
        onClick={() => talk.setOpen(true)}
      >
        <i>
          <svg aria-hidden="true">
            <use href="#m-trame" />
          </svg>
        </i>
        <span>{m.nav_talk()}</span>
      </button>
      <Link className={on('/agenda')} to="/s/$space/agenda" params={params}>
        <Icon name="i-cal" />
        <span>{m.nav_agenda()}</span>
      </Link>
      {mail.boxes ? (
        <Link className={on('/mail')} to="/s/$space/mail" params={params}>
          <Icon name="i-mail" />
          <span>{m.nav_mail()}</span>
        </Link>
      ) : (
        <Link className={on('/settings')} to="/s/$space/settings" params={params}>
          <Icon name="i-gear" />
          <span>{m.nav_settings()}</span>
        </Link>
      )}
    </nav>
  );
}
