import type { Field } from '@/shared/data/shapes.ts';
import { FieldInput } from '@/features/fields/index.ts';
import * as m from '@/paraglide/messages.js';

export interface Tried {
  lists: { path: string; count: number }[];
  list: string;
  unique: string | null;
  parts: { path: string; sample: string }[];
  map: Record<string, string>;
  words: string | null;
}

/** The fields a service's part can fill. */
export const FILLED = ['text', 'number', 'money', 'date', 'checkbox', 'choice'];

/** What came: how many rows, and the first one whole. */
export function Found({
  tried,
  onList,
}: Readonly<{ tried: Tried; onList: (path: string) => void }>) {
  const count = tried.lists.find((l) => l.path === tried.list)?.count ?? 1;
  return (
    <>
      {tried.lists.length > 1 ? (
        <label className="field">
          <span>{m.setup_list()}</span>
          <select className="finp" value={tried.list} onChange={(e) => onList(e.target.value)}>
            {tried.lists.map((l) => (
              <option key={l.path} value={l.path}>
                {m.setup_list_row({ path: l.path || m.setup_list_root(), count: l.count })}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="note setup-row">
        <b>{count === 1 ? m.setup_found_one() : m.setup_found({ count })}</b>
        <dl>
          {tried.parts
            .filter((p) => p.sample)
            .slice(0, 12)
            .map((p) => (
              <div key={p.path}>
                <dt>{p.path}</dt>
                <dd>{p.sample}</dd>
              </div>
            ))}
        </dl>
      </div>
    </>
  );
}

export const toggled = (list: string[], key: string) =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

/** Each field of the collection, and the part of a row that fills it. */
export function Matched({
  fields,
  tried,
  map,
  onMap,
  follow,
  onFollow,
  same,
  onSame,
  set,
  onSet,
}: Readonly<{
  fields: Field[];
  tried: Tried;
  map: Record<string, string>;
  onMap: (map: Record<string, string>) => void;
  follow: string[];
  onFollow: (keys: string[]) => void;
  same: string[];
  onSame: (keys: string[]) => void;
  set: Record<string, unknown>;
  onSet: (values: Record<string, unknown>) => void;
}>) {
  const free = fields.filter((f) => !map[f.key] && f.kind === 'choice');
  const filled = fields.filter((f) => map[f.key]);
  return (
    <>
      <div className="sh-sec">{m.setup_fields()}</div>
      <div className="blk setup-map">
        {fields.map((f) => (
          <div className="setup-f" key={f.key}>
            <label>
              <b>{f.label}</b>
              <select
                className="finp"
                value={map[f.key] ?? ''}
                onChange={(e) => onMap({ ...map, [f.key]: e.target.value })}
              >
                <option value="">{m.setup_leave()}</option>
                {tried.parts.map((p) => (
                  <option key={p.path} value={p.path}>
                    {p.sample ? `${p.path} : ${p.sample.slice(0, 50)}` : p.path}
                  </option>
                ))}
              </select>
            </label>
            {map[f.key] ? (
              <label className="check">
                <input
                  type="checkbox"
                  checked={follow.includes(f.key)}
                  onChange={() => onFollow(toggled(follow, f.key))}
                />
                {m.setup_follow()}
              </label>
            ) : null}
          </div>
        ))}
      </div>
      <p className="muted fnote">{m.setup_follow_hint()}</p>
      {free.length ? (
        <>
          <div className="sh-sec">{m.setup_new_values()}</div>
          {free.map((f) => (
            <div className="field" key={f.key}>
              <span>{f.label}</span>
              <FieldInput
                field={f}
                value={set[f.key]}
                onChange={(v) => onSet({ ...set, [f.key]: v })}
              />
            </div>
          ))}
        </>
      ) : null}
      {filled.length ? (
        <div className="field" style={{ marginTop: 14 }}>
          <span>{m.setup_same()}</span>
          <span className="choices" role="group" aria-label={m.setup_same()}>
            {filled.map((f) => (
              <label className="check" key={f.key}>
                <input
                  type="checkbox"
                  checked={same.includes(f.key)}
                  onChange={() => onSame(toggled(same, f.key).slice(0, 5))}
                />
                {f.label}
              </label>
            ))}
          </span>
          <small className="muted">{m.setup_same_hint()}</small>
        </div>
      ) : null}
    </>
  );
}
