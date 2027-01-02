import { KIND } from './mapParts.tsx';

import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { type MapLink } from '@trame/contracts';

import type { Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';

import * as m from '@/paraglide/messages.js';

/** One collection of the map, beside it: its fields, what is linked to it, the ways in. */
export function MapDetail({
  type: t,
  count,
  links,
  onSelect,
}: Readonly<{
  type: Type;
  count: number;
  links: MapLink[];
  onSelect: (id: string | null) => void;
}>) {
  const {
    space,
    structure: { apps, types },
  } = useConsole();
  const typeOf = (id: string) => types.find((x) => x.id === id);
  const appName = (id: string) => apps.find((a) => a.id === id)?.name ?? '';
  const ins = links.filter((l) => l.to === t.id && l.from !== t.id);
  const open =
    t.appId !== null
      ? ({
          to: '/s/$space/app/$app',
          params: { space: space.id, app: t.appId },
          search: { t: t.id },
        } as const)
      : ({ to: '/s/$space/c/$type', params: { space: space.id, type: t.id } } as const);
  return (
    <>
      <div className="aside-h">
        <button
          className="iconbtn"
          type="button"
          aria-label={m.map_back()}
          onClick={() => onSelect(null)}
        >
          <Icon name="i-back" />
        </button>
        <h2>{t.name}</h2>
        <span className="n">{m.map_entries({ count: count })}</span>
      </div>
      <div className="aside-b">
        <div className="mdet">
          <span className="muted">
            {t.appId ? appName(t.appId) : m.map_alone()}
            {t.description ? ` · ${t.description}` : ''}
          </span>
          <div>
            <h3>{m.map_fields_title()}</h3>
            <div className="mflist">
              {t.fields.map((f) => (
                <div key={f.key} className={`mfrow${f.kind === 'link' ? ' lnk' : ''}`}>
                  <span>{f.label}</span>
                  <span className="k">
                    {f.kind === 'link' ? `→ ${typeOf(f.target)?.name ?? ''}` : KIND[f.kind]!()}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3>{m.map_linked_here()}</h3>
            {ins.length ? (
              <div className="mflist">
                {ins.map((l) => (
                  <button
                    key={`${l.from}.${l.key}`}
                    type="button"
                    className="mfrow two lnk"
                    onClick={() => onSelect(l.from)}
                  >
                    <b>{typeOf(l.from)?.name}</b>
                    <small>{m.map_through({ field: l.label })}</small>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">{m.map_linked_none()}</p>
            )}
          </div>
          <div className="mdet-acts">
            <Link className="btn sm" {...open}>
              {m.map_open()}
            </Link>
            <Link
              className="btn sm ghost"
              to="/s/$space/c/$type/structure"
              params={{ space: space.id, type: t.id }}
            >
              {m.map_structure()}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
