import { useState } from 'react';
import type { Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { SheetHead } from '@/shared/ui/SheetHead.tsx';
import * as m from '@/paraglide/messages.js';

const FORMATS = ['md', 'csv', 'both'] as const;
type Format = (typeof FORMATS)[number];
const named = (f: Format) =>
  f === 'md' ? m.export_md() : f === 'csv' ? m.export_csv() : m.export_both();

/** What leaves (spec 128): which lists of this space, and each in Markdown, as a table, or both. */
export function ExportSheet({ from }: Readonly<{ from?: string | undefined }>) {
  const { space, structure } = useConsole();
  const inFrom = (t: Type) => !from || t.appId === from || t.id === from;
  const [picked, setPicked] = useState<Record<string, Format>>(() =>
    Object.fromEntries(structure.types.filter(inFrom).map((t) => [t.id, 'md'])),
  );
  const [format, setFormat] = useState<Format>('md');
  const [rest, setRest] = useState(false);
  const alone = structure.types.filter((t) => !structure.apps.some((a) => a.id === t.appId));
  const groups = [
    ...structure.apps.map((a) => ({
      id: a.id,
      name: a.name,
      types: structure.types.filter((t) => t.appId === a.id),
    })),
    { id: '', name: m.export_alone(), types: alone },
  ].filter((g) => g.types.length);
  const count = Object.keys(picked).length;

  const pick = (types: Type[], on: boolean) =>
    setPicked((now) => {
      const next = { ...now };
      for (const t of types)
        if (!on) delete next[t.id];
        else next[t.id] ??= format;
      return next;
    });
  const all = (f: Format) => {
    setFormat(f);
    setPicked((now) => Object.fromEntries(Object.keys(now).map((id) => [id, f])));
  };
  const address = `/v1/me/export?${new URLSearchParams({
    space: space.id,
    lists: Object.entries(picked)
      .map(([id, f]) => `${id}:${f}`)
      .join(','),
    rest: rest ? '1' : '0',
  })}`;

  return (
    <aside className="sheet on export" aria-label={m.export_title()}>
      <SheetHead title={m.export_title()} />
      <div className="sh-b">
        <p className="hint">{m.export_hint({ space: space.name })}</p>
        <div className="seg" role="group" aria-label={m.export_format()}>
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              className={f === format ? 'on' : ''}
              aria-pressed={f === format}
              onClick={() => all(f)}
            >
              {named(f)}
            </button>
          ))}
        </div>
        <p className="hint">
          {format === 'md'
            ? m.export_md_hint()
            : format === 'csv'
              ? m.export_csv_hint()
              : m.export_both_hint()}
        </p>
        {groups.map((g) => {
          const on = g.types.filter((t) => picked[t.id]).length;
          const some = Boolean(on) && on !== g.types.length;
          return (
            <fieldset key={g.id} className="exp-g">
              <label className="exp-h">
                <input
                  type="checkbox"
                  checked={on === g.types.length}
                  ref={(el) => {
                    if (el) el.indeterminate = some;
                  }}
                  onChange={(e) => pick(g.types, e.target.checked)}
                />
                <b>{g.name}</b>
              </label>
              {g.types.map((t) => (
                <div key={t.id} className="exp-l">
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(picked[t.id])}
                      onChange={(e) => pick([t], e.target.checked)}
                    />
                    <span>{t.name}</span>
                  </label>
                  {picked[t.id] ? (
                    <select
                      className="finp sm"
                      aria-label={m.export_format_of({ name: t.name })}
                      value={picked[t.id]}
                      onChange={(e) =>
                        setPicked((now) => ({ ...now, [t.id]: e.target.value as Format }))
                      }
                    >
                      {FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {named(f)}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              ))}
            </fieldset>
          );
        })}
        <label className="check">
          <input type="checkbox" checked={rest} onChange={(e) => setRest(e.target.checked)} />
          <span>
            {m.export_rest()}
            <small className="muted">{m.export_rest_hint()}</small>
          </span>
        </label>
        {count ? (
          <a className="btn pri" href={address} download>
            {m.export_do({ count })}
          </a>
        ) : (
          <button className="btn pri" type="button" disabled>
            {m.export_none()}
          </button>
        )}
      </div>
    </aside>
  );
}
