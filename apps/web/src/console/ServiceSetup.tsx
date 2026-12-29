import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@trame/design';
import { call, type Entry, type Field, type RoutineWhat } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { FieldInput } from './FieldInput.tsx';
import { titleOf } from './format.ts';
import { myTimeZone } from './routines.ts';
import { toolName, useTools, type Tool, type ToolAction } from './tools.ts';
import * as m from '@/paraglide/messages.js';

interface Tried {
  lists: { path: string; count: number }[];
  list: string;
  unique: string | null;
  parts: { path: string; sample: string }[];
  map: Record<string, string>;
  words: string | null;
}
interface Schema {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  default?: unknown;
  items?: { type?: string; properties?: Record<string, unknown> };
}
/** The fields a service's part can fill. */
const FILLED = ['text', 'number', 'money', 'date', 'checkbox', 'choice'];

const typesOf = (s: Schema) => (Array.isArray(s.type) ? s.type : [s.type]);
const isDeep = (s: Schema) => typesOf(s).some((t) => t === 'object' || t === 'array') || !s.type;
/** Where a file goes in what an action takes: a list whose rows hold bytes and a name. */
function filePlace(schema: Schema) {
  const keys = Object.keys(schema.items?.properties ?? {});
  const content = keys.find((k) => /content|data|base64|bytes/i.test(k) && !/type/i.test(k));
  const name = keys.find((k) => /name/i.test(k));
  return content && name ? { content, name, type: keys.find((k) => /mime|type/i.test(k)) } : null;
}

/** What one value typed is sent as; `undefined` when left empty, an error when it cannot be read. */
function sentAs(schema: Schema, typed: string): { value?: unknown; wrong?: true } {
  if (!typed.trim()) return {};
  const types = typesOf(schema);
  if (types.includes('boolean')) return { value: typed === 'true' };
  if (types.includes('number') || types.includes('integer')) {
    const n = Number(typed.replace(',', '.'));
    return Number.isNaN(n) ? { value: typed } : { value: n };
  }
  if (types.includes('string')) return { value: typed };
  try {
    return { value: JSON.parse(typed) as unknown };
  } catch {
    // A list of words may be typed as words.
    if (types.includes('array') && schema.items?.type === 'string')
      return { value: typed.split(/[,\n]+/).flatMap((w) => w.trim() || []) };
    return schema.type ? { wrong: true } : { value: typed };
  }
}

/**
 * What a service does by itself (spec 092): chosen, tried for real, matched to the fields of a
 * collection. Gives back what the routine keeps, or null while something is missing.
 */
export function ServiceSetup({
  kind,
  onChange,
}: Readonly<{ kind: 'bring' | 'act'; onChange: (what: RoutineWhat | null) => void }>) {
  const { space, structure, files } = useConsole();
  const list = useTools();
  const usable = (list?.tools ?? []).filter((t) => t.state === 'connected' && !t.paused);
  const carries = (t: Tool, a: ToolAction) =>
    list?.offered.some((o) => o.address === t.address && o.carries === a.name) ?? false;
  const doable = (t: Tool) =>
    t.actions.filter((a) => a.right !== 'no' && (kind === 'act' || a.reads || carries(t, a)));
  const [toolId, setTool] = useState('');
  const tool = usable.find((t) => t.id === toolId) ?? usable[0];
  const actions = tool ? doable(tool) : [];
  const [actionName, setAction] = useState('');
  const action = actions.find((a) => a.name === actionName) ?? actions[0];
  const [name, setName] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [attached, setAttached] = useState<string[]>([]);
  const [typeId, setType] = useState(structure.types.find((t) => t.appId)?.id ?? '');
  const type = structure.types.find((t) => t.id === typeId);
  const [tried, setTried] = useState<Tried | null>(null);
  const [trying, setTrying] = useState(false);
  const [wrong, setWrong] = useState('');
  const [map, setMap] = useState<Record<string, string>>({});
  const [follow, setFollow] = useState<string[]>([]);
  const [same, setSame] = useState<string[]>([]);
  const [set, setSet] = useState<Record<string, unknown>>({});
  const [after, setAfter] = useState<{ entry: string; values: Record<string, unknown> } | null>(
    null,
  );

  const schemas = useMemo(
    () => Object.entries((action?.schema.properties ?? {}) as Record<string, Schema>),
    [action],
  );
  const required = (action?.schema as { required?: string[] } | undefined)?.required ?? [];
  const place = schemas.flatMap(([key, s]) => {
    const at = filePlace(s);
    return at ? [{ key, at }] : [];
  })[0];
  const input: Record<string, unknown> = {};
  const bad: string[] = [];
  for (const [key, schema] of schemas) {
    const said = sentAs(schema, typed[key] ?? '');
    if (said.wrong) bad.push(key);
    else if (said.value !== undefined) input[key] = said.value;
  }
  if (place && attached.length)
    input[place.key] = attached.map((id) => ({
      [place.at.content]: `{file:${id}:content}`,
      [place.at.name]: `{file:${id}:name}`,
      ...(place.at.type ? { [place.at.type]: `{file:${id}:type}` } : {}),
    }));
  const missing = required.some((key) => input[key] === undefined);
  const fields = type?.fields.filter((f) => FILLED.includes(f.kind) && !('formula' in f)) ?? [];
  const needsTitle = !type || fields.some((f) => f.key === 'title');
  const titled = type ? Boolean(map.title) || !needsTitle : Object.values(map).some(Boolean);

  const chosen = Object.fromEntries(Object.entries(map).filter(([, path]) => path));
  const what: RoutineWhat | null =
    !tool || !action || missing || bad.length || !name.trim()
      ? null
      : kind === 'act'
        ? {
            kind,
            name: name.trim(),
            tool: tool.id,
            action: action.name,
            input,
            ...(after?.entry && Object.keys(after.values).length ? { after } : {}),
          }
        : tried && titled
          ? {
              kind,
              name: name.trim(),
              tool: tool.id,
              action: action.name,
              input,
              list: tried.list,
              ...(tried.unique ? { unique: tried.unique } : {}),
              map: chosen,
              set: Object.fromEntries(
                Object.entries(set).filter(([k, v]) => v !== '' && v != null && !chosen[k]),
              ),
              follow: follow.filter((k) => chosen[k]),
              same: same.filter((k) => chosen[k]),
              ...(type ? { type: type.id } : {}),
            }
          : null;
  const said = JSON.stringify(what);
  useEffect(() => onChange(JSON.parse(said) as RoutineWhat | null), [said, onChange]);

  async function attempt(more: { list?: string; type?: string } = {}) {
    if (!tool || !action) return;
    setTrying(true);
    setWrong('');
    try {
      const into = more.type ?? typeId;
      const result = await call<Tried>('POST', `/v1/spaces/${space.id}/services/try`, {
        tool: tool.id,
        action: action.name,
        input,
        name,
        timeZone: myTimeZone(),
        ...(more.list === undefined ? {} : { list: more.list }),
        ...(into ? { type: into } : {}),
      });
      setTried(result);
      setMap(into ? result.map : asNote(result));
    } catch (error) {
      setTried(null);
      setWrong(failure(error));
    } finally {
      setTrying(false);
    }
  }
  function restart() {
    setTried(null);
    setMap({});
    setWrong('');
  }

  if (!list) return <p className="muted">{m.setup_loading()}</p>;
  if (!tool || !action) return <p className="note">{m.setup_none()}</p>;
  return (
    <>
      <div className="setup-2">
        <label className="field">
          <span>{m.setup_service()}</span>
          <select
            className="finp"
            value={tool.id}
            onChange={(e) => {
              setTool(e.target.value);
              setTyped({});
              restart();
            }}
          >
            {usable.map((t) => (
              <option key={t.id} value={t.id}>
                {toolName(t)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{m.setup_action()}</span>
          <select
            className="finp"
            value={action.name}
            onChange={(e) => {
              setAction(e.target.value);
              setTyped({});
              restart();
            }}
          >
            {actions.map((a) => (
              <option key={a.name} value={a.name}>
                {a.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {schemas.length ? <div className="sh-sec">{m.setup_ask()}</div> : null}
      {schemas
        .filter(([key]) => key !== place?.key)
        .map(([key, schema]) => (
          <Asked
            key={key}
            name={key}
            schema={schema}
            needed={required.includes(key)}
            value={typed[key] ?? ''}
            onChange={(v) => {
              setTyped({ ...typed, [key]: v });
              if (tried) restart();
            }}
          />
        ))}
      {bad.length ? (
        <p className="err-line">{m.setup_json_wrong({ fields: bad.join(', ') })}</p>
      ) : null}
      {place ? (
        <div className="field">
          <span>{m.setup_attached()}</span>
          {attached.map((id) => (
            <span className="setup-file" key={id}>
              {files.find((f) => f.id === id)?.name}
              <button
                type="button"
                className="iconbtn"
                aria-label={m.setup_detach()}
                onClick={() => setAttached(attached.filter((x) => x !== id))}
              >
                <Icon name="i-x" />
              </button>
            </span>
          ))}
          <select
            className="finp"
            aria-label={m.setup_attach()}
            value=""
            onChange={(e) => e.target.value && setAttached([...attached, e.target.value])}
          >
            <option value="">{m.setup_attach_pick()}</option>
            {files
              .filter((f) => !attached.includes(f.id) && !f.missingSince)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
          </select>
        </div>
      ) : null}
      {schemas.length ? (
        <p className="muted fnote">
          {m.setup_days({ today: '{today}', week: '{today-7}', last: '{last}' })}
        </p>
      ) : null}

      {kind === 'bring' ? (
        <>
          <div className="acts" style={{ margin: '12px 0' }}>
            <button
              className="btn"
              type="button"
              disabled={trying || missing || bad.length > 0}
              onClick={() => void attempt()}
            >
              {trying ? m.setup_trying() : m.setup_try()}
            </button>
          </div>
          {wrong ? (
            <p className="err-line" role="alert">
              {wrong}
            </p>
          ) : tried ? null : (
            <p className="muted fnote">{m.setup_try_hint()}</p>
          )}
          {tried?.words ? (
            <div className="note">
              <b>{m.setup_no_rows()}</b>
              <br />
              {tried.words}
            </div>
          ) : null}
          {tried && !tried.words ? (
            <>
              <Found tried={tried} onList={(l) => void attempt({ list: l })} />
              <label className="field">
                <span>{m.setup_where()}</span>
                <select
                  className="finp"
                  value={typeId}
                  onChange={(e) => {
                    setType(e.target.value);
                    setFollow([]);
                    setSame([]);
                    setSet({});
                    if (e.target.value) void attempt({ list: tried.list, type: e.target.value });
                    else setMap(asNote(tried));
                  }}
                >
                  {structure.types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                  <option value="">{m.setup_notes()}</option>
                </select>
                {type ? null : <small className="muted">{m.setup_notes_hint()}</small>}
              </label>
              {type ? (
                <Matched
                  fields={fields}
                  tried={tried}
                  map={map}
                  onMap={setMap}
                  follow={follow}
                  onFollow={setFollow}
                  same={same}
                  onSame={setSame}
                  set={set}
                  onSet={setSet}
                />
              ) : null}
              {titled ? null : (
                <p className="err-line">
                  {m.setup_need_title({
                    field: fields.find((f) => f.key === 'title')?.label ?? '',
                  })}
                </p>
              )}
            </>
          ) : null}
        </>
      ) : (
        <After value={after} onChange={setAfter} />
      )}
      <label className="field" style={{ marginTop: 14 }}>
        <span>{m.setup_name()}</span>
        <input
          className="finp"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <small className="muted">{m.setup_name_hint()}</small>
      </label>
      {kind === 'act' ? (
        <p className="note" style={{ marginBottom: 16 }}>
          {m.setup_act_warn()}
        </p>
      ) : null}
    </>
  );
}

/** Rows without a collection: the first parts that say something make the note. */
const asNote = (tried: Tried) =>
  Object.fromEntries(
    tried.parts
      .filter((p) => p.sample)
      .sort(
        (a, b) => Number(/title|name|nom/i.test(b.path)) - Number(/title|name|nom/i.test(a.path)),
      )
      .slice(0, 6)
      .map((p) => [p.path, p.path]),
  );

/** One thing an action takes, by its own description. */
function Asked({
  name,
  schema,
  needed,
  value,
  onChange,
}: Readonly<{
  name: string;
  schema: Schema;
  needed: boolean;
  value: string;
  onChange: (v: string) => void;
}>) {
  const options = typesOf(schema).includes('boolean') ? ['true', 'false'] : schema.enum;
  const long = /body|text|message|content/i.test(name);
  return (
    <label className="field">
      <span>
        {name}
        {needed ? <small className="muted"> · {m.setup_required()}</small> : null}
      </span>
      {options ? (
        <select className="finp" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="" />
          {options.map((o) => (
            <option key={String(o)} value={String(o)}>
              {String(o)}
            </option>
          ))}
        </select>
      ) : isDeep(schema) || long ? (
        <textarea
          className="finp"
          rows={long ? 5 : 3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input className="finp" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      {schema.description ? (
        <small className="muted">{schema.description.slice(0, 240)}</small>
      ) : null}
    </label>
  );
}

/** What came: how many rows, and the first one whole. */
function Found({ tried, onList }: Readonly<{ tried: Tried; onList: (path: string) => void }>) {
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

const toggled = (list: string[], key: string) =>
  list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

/** Each field of the collection, and the part of a row that fills it. */
function Matched({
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

/** The entry that changes once the action is done. */
function After({
  value,
  onChange,
}: Readonly<{
  value: { entry: string; values: Record<string, unknown> } | null;
  onChange: (v: { entry: string; values: Record<string, unknown> } | null) => void;
}>) {
  const { space, structure } = useConsole();
  const [typeId, setType] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [key, setKey] = useState('');
  const type = structure.types.find((t) => t.id === typeId);
  useEffect(() => {
    if (!typeId) return;
    let here = true;
    call<{ entries: Entry[] }>(
      'GET',
      `/v1/spaces/${space.id}/entries?type=${typeId}&limit=500`,
    ).then(
      (r) => here && setEntries(r.entries),
      () => here && setEntries([]),
    );
    return () => {
      here = false;
    };
  }, [typeId, space.id]);
  const fields =
    type?.fields.filter((f) => ['choice', 'checkbox', 'date', 'text', 'number'].includes(f.kind)) ??
    [];
  const field = fields.find((f) => f.key === key);
  return (
    <>
      <label className="field">
        <span>{m.setup_after()}</span>
        <select
          className="finp"
          value={typeId}
          onChange={(e) => {
            setType(e.target.value);
            setKey('');
            onChange(null);
          }}
        >
          <option value="">{m.setup_after_none()}</option>
          {structure.types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {type ? (
        <div className="setup-2">
          <label className="field">
            <span>{m.setup_after_entry()}</span>
            <select
              className="finp"
              value={value?.entry ?? ''}
              onChange={(e) => onChange({ entry: e.target.value, values: value?.values ?? {} })}
            >
              <option value="" />
              {entries.map((x) => (
                <option key={x.id} value={x.id}>
                  {titleOf(x)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{m.setup_after_field()}</span>
            <select
              className="finp"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                onChange({ entry: value?.entry ?? '', values: {} });
              }}
            >
              <option value="" />
              {fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {field ? (
        <div className="field">
          <span>{m.setup_after_value()}</span>
          <FieldInput
            field={field}
            value={value?.values[field.key]}
            onChange={(v) =>
              onChange({
                entry: value?.entry ?? '',
                values: v === '' || v == null ? {} : { [field.key]: v },
              })
            }
            plain
          />
        </div>
      ) : null}
    </>
  );
}
