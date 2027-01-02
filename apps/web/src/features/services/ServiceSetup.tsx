import { useEffect, useMemo, useState } from 'react';
import { isComplete, type Condition } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { RoutineWhat } from '@/shared/data/routineShapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { actionTitle, fieldWords } from './house.ts';
import { myTimeZone } from '@/shared/words/routines.ts';
import { toolName, useTools, type Tool, type ToolAction } from '@/shared/data/tools.ts';
import { After } from './ServiceAfter.tsx';
import { FILLED, Found, Matched, type Tried } from './ServiceMatch.tsx';
import { TellWhen } from './ServiceTell.tsx';
import { filePlace, isDeep, sentAs, typesOf, type Schema } from './service-schema.ts';
import * as m from '@/paraglide/messages.js';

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
    t.actions.filter(
      (a) =>
        a.right !== 'no' && (kind === 'act' || a.reads || a.upTo !== undefined || carries(t, a)),
    );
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
  const [tell, setTell] = useState<Condition | null>(null);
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
              ...(type && tell && isComplete(tell) ? { tell } : {}),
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
                {actionTitle(tool, a)}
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
            name={fieldWords(tool, action.name, key)?.name() ?? key}
            hint={fieldWords(tool, action.name, key)?.hint() ?? schema.description?.slice(0, 240)}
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
                    setTell(null);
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
              {type ? <TellWhen fields={fields} value={tell} onChange={setTell} /> : null}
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
  hint,
  schema,
  needed,
  value,
  onChange,
}: Readonly<{
  name: string;
  hint: string | undefined;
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
      {hint ? <small className="muted">{hint}</small> : null}
    </label>
  );
}
