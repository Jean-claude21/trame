import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { SharedLink } from '@/features/received/index.ts';
import { canApply } from '@/shared/data/shapes.ts';
import { ownTools, TOOLS } from './Bar.tsx';
import { useConsole } from '@/shared/data/context.tsx';
import { allHolders, HolderLink, HolderMark } from '@/shared/words/holders.tsx';
import { useToolPins, useTopicPins } from './pins.ts';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import * as m from '@/paraglide/messages.js';

function Pin({ on, name, onPin }: Readonly<{ on: boolean; name: string; onPin: () => void }>) {
  return (
    <button
      className={`btn sm pin${on ? '' : ' ghost'}`}
      type="button"
      aria-pressed={on}
      aria-label={on ? m.nav_unpin({ name }) : m.nav_pin({ name })}
      onClick={onPin}
    >
      {on ? m.nav_pinned_short() : m.nav_pin_short()}
    </button>
  );
}

/** Every topic and list, what is shared, and the tools; each to pin in the bar (spec 117). */
export function Everything() {
  const { space, structure, shared, mail } = useConsole();
  const holders = allHolders(structure);
  const topics = useTopicPins(
    space.id,
    holders.map((h) => h.id),
  );
  const tools = useToolPins(ownTools(mail));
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
        </ul>
      </div>
    </>
  );
}
