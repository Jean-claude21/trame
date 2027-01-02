import { useMemo, useRef, useState, useLayoutEffect, useEffect } from 'react';
import { Icon } from '@trame/design';
import { type Finding, type MapInput, mapLinks, mapFindings, type MapLink } from '@trame/contracts';
import type { Routine } from '@/shared/data/routineShapes.ts';
import type { Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { layoutMap } from './mapLayout.ts';
import * as m from '@/paraglide/messages.js';
import { findingText } from './findingText.ts';
import { MapDetail } from './MapDetail.tsx';
import { MapDoorList } from './MapDoorList.tsx';
import { MapList } from './MapList.tsx';
import { type MapDoors, AppMark, inApp } from './mapParts.tsx';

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
          <MapDoorList doors={doors} />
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
            <MapDetail
              type={current}
              count={counts[current.id] ?? 0}
              links={links}
              onSelect={setSelected}
            />
          ) : (
            <>
              <div className="aside-h">
                <h2>{m.map_findings()}</h2>
                <span className="n">{findings.length}</span>
              </div>
              <div className="aside-b">
                {findings.length ? (
                  findings.map((f, i) => {
                    const { title, body } = findingText(f, { apps, types });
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
          <MapDoorList doors={doors} />
          <MapList counts={counts} links={links} />
        </div>
      </div>
    </main>
  );
}
