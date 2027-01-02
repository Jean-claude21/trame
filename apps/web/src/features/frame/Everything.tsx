import { Link } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { SharedLink } from '@/features/received/index.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { TOOLS } from './Bar.tsx';
import { useConsole } from '@/shared/data/context.tsx';
import { allHolders, HolderLink, HolderMark } from '@/shared/words/holders.tsx';
import { Pin } from '@/shared/ui/Pin.tsx';
import { sourcePin, useToolPins, useTopicPins } from '@/shared/ui/pins.ts';
import { useSources } from '@/shared/data/sources.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import * as m from '@/paraglide/messages.js';

/** Every topic and list, what is shared, and the tools; each to pin in the bar (spec 117). */
export function Everything() {
  const { space, structure, shared } = useConsole();
  const holders = allHolders(structure);
  const topics = useTopicPins(
    space.id,
    holders.map((h) => h.id),
  );
  const tools = useToolPins();
  const opened = useSources()?.filter((s) => s.opened.length) ?? [];
  return (
    <>
      <PageHead title={m.nav_rest()}>
        {canApply(space.role) ? (
          <Link className="btn pri" to="/s/$space/new-app" params={{ space: space.id }}>
            <Icon name="i-plus" />
            {m.app_new()}
          </Link>
        ) : null}
      </PageHead>
      <div className="pb">
        <p className="lede rest-lede">{m.nav_rest_hint()}</p>
        {holders.length ? (
          <ul className="shelf">
            {holders.map((holder) => (
              <li key={holder.id}>
                <HolderLink space={space.id} holder={holder}>
                  <HolderMark holder={holder} big />
                  <span className="body">
                    <b>{holder.name}</b>
                    <small>
                      {holder.app
                        ? holder.types.map((t) => t.name).join(', ')
                        : holder.id === space.captureTypeId
                          ? m.capture_here()
                          : m.collection_alone()}
                    </small>
                  </span>
                </HolderLink>
                <Pin
                  on={topics.on(holder.id)}
                  name={holder.name}
                  onPin={() => topics.toggle(holder.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty">{m.nav_no_apps()}</div>
        )}
        {shared.length ? (
          <>
            <div className="sec-h">
              <h3>{m.shared_with_you()}</h3>
            </div>
            <div className="shelf">
              {shared.map((s) => (
                <SharedLink key={s.id} shared={s} className="it click" tall />
              ))}
            </div>
          </>
        ) : null}
        <div className="sec-h">
          <h3>{m.nav_tools()}</h3>
        </div>
        <ul className="tools">
          {TOOLS.map((t) => (
            <li key={t.key}>
              <Link to={t.to} params={{ space: space.id }}>
                <span className="hmark big">
                  <Icon name={t.icon} />
                </span>
                <b>{t.name()}</b>
                <small>{t.hint()}</small>
              </Link>
              <Pin on={tools.on(t.key)} name={t.name()} onPin={() => tools.toggle(t.key)} />
            </li>
          ))}
          {opened.map((s) => (
            <li key={s.id}>
              <Link to="/s/$space/source/$tool" params={{ space: space.id, tool: s.id }}>
                <span className="hmark big">
                  <Icon name={BRANDS[s.id]?.icon ?? 'i-plug'} />
                </span>
                <b>{s.name}</b>
                <small>{s.opened.map((o) => o.name).join(', ')}</small>
              </Link>
              <Pin
                on={tools.on(sourcePin(s.id))}
                name={s.name}
                onPin={() => tools.toggle(sourcePin(s.id))}
              />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
