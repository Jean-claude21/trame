import { AppMark, inApp } from './mapParts.tsx';

import { Icon } from '@trame/design';
import { type MapLink } from '@trame/contracts';

import { useConsole } from '@/shared/data/context.tsx';

import * as m from '@/paraglide/messages.js';

/** The same map as a list, on a phone. */
export function MapList({
  counts,
  links,
}: Readonly<{ counts: Record<string, number>; links: MapLink[] }>) {
  const {
    structure: { apps, types },
  } = useConsole();
  const typeOf = (id: string) => types.find((t) => t.id === id);
  const appName = (id: string) => apps.find((a) => a.id === id)?.name ?? '';
  return (
    <>
      {[...apps.map((a) => a.id), null].map((app) => {
        const list = types.filter((t) => (app ? t.appId === app : !inApp(t, apps)));
        if (!list.length) return null;
        return (
          <section key={app ?? 'alone'} className="mlist-app">
            <h2>
              <AppMark id={app} />
              {app ? appName(app) : m.map_alone()}
            </h2>
            {list.map((t) => (
              <div key={t.id} className="mlist-c">
                <div className="mlist-t">
                  {t.name}
                  <span className="num">{m.map_entries({ count: counts[t.id] ?? 0 })}</span>
                </div>
                {links
                  .filter((l) => l.from === t.id)
                  .map((l) => (
                    <p key={l.key}>
                      <Icon name="i-link" />
                      {l.label} → <b>{typeOf(l.to)?.name}</b>
                    </p>
                  ))}
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}
