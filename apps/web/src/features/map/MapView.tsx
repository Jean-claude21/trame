import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { assistantLogo, BRANDS, Icon } from '@trame/design';
import { mapFindings, mapLinks, type Finding, type MapInput, type MapLink } from '@trame/contracts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import type { Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { holderById, HolderMark } from '@/shared/words/holders.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { layoutMap } from './mapLayout.ts';
import type { Access } from '@/features/connections/index.ts';
import * as m from '@/paraglide/messages.js';

/** What is plugged into the space, for the doors above the map. */
export interface MapDoors {
  accesses: Access[];
  drive: boolean | null;
  calendar: boolean | null;
  messenger: boolean | null;
}

const KIND: Record<string, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
  checkbox: m.kind_checkbox,
  file: m.kind_file,
  link: m.kind_link,
  person: m.kind_person,
  rollup: m.kind_rollup,
  formula: m.kind_formula,
};

/** The topic's own mark, the same as in the bar. */
function AppMark({ id }: Readonly<{ id: string | null }>) {
  const { structure } = useConsole();
  const holder = id ? holderById(structure, id) : null;
  return holder ? <HolderMark holder={holder} /> : null;
}

/** The dot of a finding: orange asks for an action, blue informs, gray is a plain fact. */
const TONE: Record<Finding['code'], 'o' | 'b' | 'g'> = {
  loose: 'o',
  mixed: 'o',
  belongs: 'o',
  rollup: 'o',
  deadline: 'o',
  hub: 'b',
  empty: 'g',
  idle: 'g',
};

/** The points that have a repair to ask for: the others only inform. */
const MENDED = new Set<Finding['code']>(['loose', 'mixed', 'belongs', 'rollup', 'deadline']);

/**
 * The map of the space (spec 031): its apps, collections and the links between them, drawn from
 * the structure alone, with the points worth a look. Nothing is kept: it is read on each visit.
 */
export function MapView({
  counts,
  gaps,
  routines,
  doors,
}: Readonly<{
  counts: Record<string, number>;
  gaps?: MapInput['gaps'];
  routines: Routine[];
  doors: MapDoors;
}>) {
  const { space, structure } = useConsole();
  const talk = useTalk();
  const { apps, types } = structure;
  const links = useMemo(() => mapLinks({ types }), [types]);
  const findings = useMemo(
    () =>
      mapFindings({
        apps,
        types,
        counts,
        routines,
        skills: structure.skills.length,
        ...(gaps ? { gaps } : {}),
      }),
    [apps, types, counts, gaps, routines, structure.skills.length],
  );
  // The room the board has, so the regions fill it in rows instead of one tall column.
  const wrap = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(1.6);
  const layout = useMemo(() => layoutMap(apps, types, links, aspect), [apps, types, links, aspect]);
  const [selected, setSelected] = useState<string | null>(null);
  const [finding, setFinding] = useState<number | null>(null);
  const [hover, setHover] = useState<string[] | null>(null);
  const [showLinks, setShowLinks] = useState(true);
  const [panel, setPanel] = useState(true);
  const typeOf = (id: string) => types.find((t) => t.id === id);
  const appName = (id: string) => apps.find((a) => a.id === id)?.name ?? '';
  const fieldLabel = (type: string, key: string) =>
    typeOf(type)?.fields.find((f) => f.key === key)?.label ?? key;
  const around = (id: string) => [
    id,
    ...links.filter((l) => l.from === id).map((l) => l.to),
    ...links.filter((l) => l.to === id).map((l) => l.from),
  ];
  const lit =
    hover ?? (selected ? around(selected) : finding !== null ? findings[finding]!.types : null);
  const litSet = lit && lit.length ? new Set(lit) : null;
  const entries = Object.values(counts).reduce((s, n) => s + n, 0);

  // Fit the board to the space it has, and again when that space changes.
  const [scale, setScale] = useState(1);
  // Hidden until measured, so the page never shows the board at a size it then jumps from.
  const [measured, setMeasured] = useState(false);
  const fit = () => {
    const box = wrap.current;
    if (!box) return;
    const next = (box.clientWidth - 32) / Math.max(box.clientHeight - 80, 1);
    if (Math.abs(next - aspect) > 0.15) setAspect(next);
    setMeasured(true);
    setScale(
      // Never so small that names cannot be read: past that, the board scrolls.
      Math.max(
        0.55,
        Math.min(
          1.1,
          (box.clientWidth - 32) / Math.max(layout.width, 1),
          (box.clientHeight - 80) / Math.max(layout.height, 1),
        ),
      ),
    );
  };
  useLayoutEffect(fit, [layout, panel]);
  useEffect(() => {
    const away = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setSelected(null);
      setFinding(null);
    };
    addEventListener('keydown', away);
    return () => removeEventListener('keydown', away);
  }, []);
  useEffect(() => {
    // The board's own room, not the window's: it settles after the first paint and with the panel.
    if (!wrap.current || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(wrap.current);
    return () => watch.disconnect();
  });

  const text = (f: Finding): { title: string; body: string } => {
    const name = (id: string) => typeOf(id)?.name ?? '';
    const names = (ids: string[]) => ids.map(name).join(', ');
    switch (f.code) {
      case 'loose':
        return {
          title: m.map_f_loose_t({ type: name(f.types[0]), count: f.count }),
          body: m.map_f_loose_b({
            fields: f.links.map((l) => fieldLabel(f.types[0], l)).join(', '),
          }),
        };
      case 'mixed':
        return {
          title: m.map_f_mixed_t({ field: fieldLabel(f.types[0], f.field) }),
          body: m.map_f_mixed_b({ type: name(f.types[0]) }),
        };
      case 'belongs':
        return {
          title: m.map_f_belongs_t({ type: name(f.types[0]), app: appName(f.app) }),
          body: m.map_f_belongs_b({ app: appName(f.app) }),
        };
      case 'rollup':
        return {
          title: m.map_f_rollup_t({ type: name(f.types[0]) }),
          body: m.map_f_rollup_b({
            from: name(f.types[1]),
            field: fieldLabel(f.types[1], f.of),
            link: fieldLabel(f.types[1], f.link),
          }),
        };
      case 'deadline':
        return {
          title: m.map_f_deadline_t({ field: fieldLabel(f.types[0], f.field) }),
          body: m.map_f_deadline_b({ type: name(f.types[0]) }),
        };
      case 'hub':
        return { title: m.map_f_hub_t({ types: names(f.types) }), body: m.map_f_hub_b() };
      case 'empty':
        return {
          title: m.map_f_empty_t({ count: f.types.length, all: types.length }),
          body: m.map_f_empty_b({ types: names(f.types) }),
        };
      case 'idle':
        return { title: m.map_f_idle_t(), body: m.map_f_idle_b() };
    }
  };

  const node = (t: Type) => {
    const pos = layout.nodes.get(t.id);
    if (!pos) return null;
    const n = counts[t.id] ?? 0;
    const inn = links.filter((l) => l.to === t.id && l.from !== t.id).length;
    const out = links.filter((l) => l.from === t.id && l.to !== t.id).length;
    return (
      <button
        key={t.id}
        type="button"
        className={`mnode${selected === t.id ? ' sel' : ''}${litSet && !litSet.has(t.id) ? ' dim' : ''}`}
        style={{ left: pos.x, top: pos.y }}
        onClick={() => {
          setSelected(t.id);
          setFinding(null);
          setPanel(true);
        }}
        onMouseEnter={() => !selected && finding === null && setHover(around(t.id))}
        onMouseLeave={() => setHover(null)}
        aria-label={[
          t.name,
          m.map_entries({ count: n }),
          m.map_in({ count: inn }),
          m.map_out({ count: out }),
        ].join(', ')}
      >
        <span className="mnode-t">
          <Icon name={t.id === space.captureTypeId ? 'i-inbox' : 'i-table'} />
          {t.name}
        </span>
        <span className="mnode-m">
          <span className={`num${n ? ' full' : ''}`}>{m.map_entries({ count: n })}</span>
          <span>{m.map_fields({ count: t.fields.length })}</span>
        </span>
        <span className="mnode-m">
          {t.id === space.captureTypeId ? (
            <span className="mk acc">{m.capture_short()}</span>
          ) : null}
          {t.fields.some((f) => f.kind === 'rollup' || f.kind === 'formula') ? (
            <span className="mk grn">{m.map_computed()}</span>
          ) : null}
          {inn ? (
            <span className="mk" title={m.map_in({ count: inn })}>
              ← {inn}
            </span>
          ) : null}
          {out ? (
            <span className="mk" title={m.map_out({ count: out })}>
              → {out}
            </span>
          ) : null}
        </span>
      </button>
    );
  };

  const detail = (t: Type) => {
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
            onClick={() => setSelected(null)}
          >
            <Icon name="i-back" />
          </button>
          <h2>{t.name}</h2>
          <span className="n">{m.map_entries({ count: counts[t.id] ?? 0 })}</span>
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
                      onClick={() => setSelected(l.from)}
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
  };

  const doorList = (
    <div className="mdoors">
      {doors.accesses.length ? (
        doors.accesses.map((a) => (
          <Link
            key={a.id}
            className={`door${a.paused ? ' off' : ''}`}
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'access' }}
          >
            <Icon name={a.kind === 'assistant' ? assistantLogo(a.name) : 'i-code'} />
            {a.name}
            <small>{a.paused ? m.map_door_paused() : m.map_door_on()}</small>
          </Link>
        ))
      ) : (
        <Link
          className="door off"
          to="/s/$space/settings"
          params={{ space: space.id }}
          search={{ tab: 'access' }}
        >
          <Icon name="i-bot" />
          {m.plugged_no_ai()}
        </Link>
      )}
      {(
        [
          ['drive', doors.drive],
          ['calendar', doors.calendar],
          ['messenger', doors.messenger],
        ] as const
      )
        .filter(([, state]) => state !== null)
        .map(([brand, state]) => (
          <Link
            key={brand}
            className={`door${state ? '' : ' off'}`}
            to="/s/$space/settings"
            params={{ space: space.id }}
            search={{ tab: 'services' }}
          >
            <Icon name={BRANDS[brand]!.icon} />
            {BRANDS[brand]!.name}
            <small>{state ? m.map_door_on() : m.map_door_off()}</small>
          </Link>
        ))}
    </div>
  );

  const edgeLabel = (ls: MapLink[]) => ls.map((l) => l.label).join(' · ');
  const current = selected ? typeOf(selected) : undefined;

  return (
    <main className="panel map">
      <div className="ph">
        <div className="ph-t">
          <h1>{m.map_title()}</h1>
          <p className="sub">
            {[
              m.map_apps({ count: apps.length }),
              m.map_region_count({ count: types.length }),
              m.map_links_n({ count: links.length }),
              m.map_entries({ count: entries }),
            ].join(' · ')}
          </p>
        </div>
        <div className="seg mlayers" role="group" aria-label={m.map_layers()}>
          <button
            type="button"
            className={showLinks ? 'on' : ''}
            aria-pressed={showLinks}
            onClick={() => setShowLinks(!showLinks)}
          >
            {m.map_links()}
          </button>
        </div>
        <button
          type="button"
          className={`btn sm${panel ? '' : ' pri'}`}
          aria-expanded={panel}
          onClick={() => setPanel(!panel)}
        >
          {m.map_findings()} <span className="num">{findings.length}</span>
        </button>
      </div>
      <div className={`map-body${panel ? '' : ' closed'}`}>
        <div
          className="board-wrap"
          ref={wrap}
          onClick={(e) => {
            // A click on the empty board lets go of what was picked.
            if (!(e.target as HTMLElement).closest('button, a')) {
              setSelected(null);
              setFinding(null);
            }
          }}
        >
          {doorList}
          {types.length ? (
            <div
              className="board-fit"
              style={{
                width: layout.width * scale,
                height: layout.height * scale,
                visibility: measured ? undefined : 'hidden',
              }}
            >
              <div
                className="board"
                style={{ width: layout.width, height: layout.height, transform: `scale(${scale})` }}
              >
                {layout.regions.map((r) => (
                  <div
                    key={r.app ?? 'alone'}
                    className={`region${r.app ? '' : ' alone'}`}
                    style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
                  >
                    <div className="region-h">
                      <AppMark id={r.app} />
                      {r.app ? appName(r.app) : m.map_alone()}
                      <span className="n">
                        {m.map_region_count({
                          count: types.filter((t) => (r.app ? t.appId === r.app : !inApp(t, apps)))
                            .length,
                        })}
                      </span>
                    </div>
                  </div>
                ))}
                {showLinks ? (
                  <svg
                    className="edges"
                    width={layout.width}
                    height={layout.height}
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="map-ar"
                        viewBox="0 0 8 8"
                        refX="7"
                        refY="4"
                        markerWidth="7"
                        markerHeight="7"
                        orient="auto-start-reverse"
                      >
                        <path d="M0 0L8 4L0 8z" fill="context-stroke" />
                      </marker>
                    </defs>
                    {layout.edges.map((e) => {
                      const hot = litSet ? litSet.has(e.from) && litSet.has(e.to) : false;
                      return (
                        <path
                          key={`${e.from}>${e.to}`}
                          className={`medge${hot ? ' hot' : ''}${litSet && !hot ? ' dim' : ''}`}
                          d={e.d}
                          markerEnd="url(#map-ar)"
                        />
                      );
                    })}
                  </svg>
                ) : null}
                {showLinks
                  ? layout.edges.map((e) => {
                      const hot = litSet ? litSet.has(e.from) && litSet.has(e.to) : false;
                      return (
                        <span
                          key={`l${e.from}>${e.to}`}
                          className={`melab${hot ? ' hot' : ''}${litSet && !hot ? ' dim' : ''}`}
                          style={{ left: e.lx, top: e.ly }}
                        >
                          {edgeLabel(e.links)}
                        </span>
                      );
                    })
                  : null}
                {types.map(node)}
              </div>
            </div>
          ) : (
            <p className="empty">{m.map_empty()}</p>
          )}
          <div className="mzoom" role="group" aria-label={m.map_zoom()}>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.map_zoom_out()}
              onClick={() => setScale((s) => Math.max(0.3, s / 1.15))}
            >
              <Icon name="i-minus" />
            </button>
            <button className="btn sm ghost" type="button" onClick={fit}>
              {m.map_fit()}
            </button>
            <button
              className="iconbtn"
              type="button"
              aria-label={m.map_zoom_in()}
              onClick={() => setScale((s) => Math.min(1.8, s * 1.15))}
            >
              <Icon name="i-plus" />
            </button>
          </div>
        </div>

        <aside className="maside" aria-live="polite">
          {current ? (
            detail(current)
          ) : (
            <>
              <div className="aside-h">
                <h2>{m.map_findings()}</h2>
                <span className="n">{findings.length}</span>
              </div>
              <div className="aside-b">
                {findings.length ? (
                  findings.map((f, i) => {
                    const { title, body } = text(f);
                    return (
                      <div className="mfind-w" key={`${f.code}${i}`}>
                        <button
                          type="button"
                          className={`mfind${finding === i ? ' on' : ''}`}
                          onClick={() => setFinding(finding === i ? null : i)}
                          onMouseEnter={() => finding === null && setHover(f.types)}
                          onMouseLeave={() => setHover(null)}
                        >
                          <span className={`dot ${TONE[f.code]}`} />
                          <span>
                            <b>{title}</b>
                            <p>{body}</p>
                          </span>
                        </button>
                        {finding === i && talk.available && MENDED.has(f.code) ? (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => {
                              talk.setOpen(true);
                              void talk.send(m.map_f_ask_say({ title, body }));
                            }}
                          >
                            {m.map_f_ask()}
                          </button>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <p className="empty">{m.map_findings_none()}</p>
                )}
                <p className="aside-foot">{m.map_findings_foot()}</p>
              </div>
            </>
          )}
        </aside>

        {/* Phone: the same map as a list. */}
        <div className="mlist">
          {doorList}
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
        </div>
      </div>
    </main>
  );
}

/** Whether a collection sits in an app of the space (one whose app is gone counts as on its own). */
function inApp(t: Type, apps: { id: string }[]) {
  return t.appId !== null && apps.some((a) => a.id === t.appId);
}
