import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canPropose, type App, type Entry, type Field, type Type } from './api.ts';
import { useConsole } from './context.tsx';
import { formatMoney, formatValue, isNumeric, titleOf } from './format.ts';
import { Dot } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';

/** Columns of a table: the title, then short fields, up to five (mockup `colsFor`). */
const columns = (type: Type): Field[] =>
  type.fields.filter((f) => !(f.kind === 'text' && f.long) && f.kind !== 'file').slice(0, 5);

function TypeTable({
  type,
  entries,
  selected,
}: Readonly<{ type: Type; entries: Entry[]; selected: string | undefined }>) {
  const navigate = useNavigate();
  const cols = columns(type);
  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({ ...prev, e: id, add: undefined }),
    });
  const sums = cols.map((f) => {
    if (f.kind !== 'money') return '';
    const total = entries.reduce((s, e) => {
      const v = e.values[f.key] as { amount: string; currency: string } | undefined;
      return v && v.currency === f.currency ? s + Math.round(Number(v.amount) * 100) : s;
    }, 0);
    return formatMoney({ amount: (total / 100).toFixed(2), currency: f.currency });
  });
  return (
    <table className="tbl">
      <thead>
        <tr>
          {cols.map((f) => (
            <th key={f.key} className={f.kind === 'money' ? 'r' : ''}>
              {f.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.length ? (
          entries.map((entry) => (
            <tr
              key={entry.id}
              className={entry.id === selected ? 'sel' : ''}
              tabIndex={0}
              onClick={() => open(entry.id)}
              onKeyDown={(e) =>
                (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(entry.id))
              }
            >
              {cols.map((f, i) => (
                <td
                  key={f.key}
                  className={`${i === 0 ? 't' : ''} ${f.kind === 'money' ? 'r' : ''}`}
                >
                  {i === 0 ? (
                    titleOf(entry)
                  ) : entry.values[f.key] === undefined ? (
                    <span className="muted">—</span>
                  ) : (
                    <span className={isNumeric(f) ? 'num' : ''}>
                      {formatValue(f, entry.values[f.key])}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={cols.length} className="muted" style={{ padding: '20px 12px' }}>
              {m.app_no_entries()}
            </td>
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr>
          {cols.map((f, i) => (
            <td key={f.key} className={f.kind === 'money' ? 'r num' : ''}>
              {i === 0
                ? m.entries_count({ count: entries.length })
                : sums[i]
                  ? `${m.total()} ${sums[i]}`
                  : ''}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

/** An app: its types, each as a table (views come with spec 007), and « Ajouter ». */
export function AppView({
  app,
  entries,
  selected,
}: Readonly<{ app: App; entries: Entry[]; selected: string | undefined }>) {
  const { space, structure } = useConsole();
  const types = structure.types.filter((t) => t.appId === app.id);
  const first = types[0];
  return (
    <>
      <div className="apph">
        <h1>
          <Dot hue={app.hue} />
          {app.name}
        </h1>
        <div className="sp" />
        {first && canPropose(space.role) ? (
          <Link className="btn sm pri" to="." search={{ add: first.id }}>
            <Icon name="i-plus" />
            <span className="hm-l">{m.add()}</span>
          </Link>
        ) : null}
      </div>
      <div className="vbody">
        {types.length === 0 ? (
          <div className="empty big">
            <b>{m.app_no_types()}</b>
          </div>
        ) : (
          types.map((type) => (
            <section key={type.id} className="type-block">
              {types.length > 1 ? (
                <div className="sec-h">
                  <h3>{type.name}</h3>
                  <div className="sp" />
                  {canPropose(space.role) ? (
                    <Link className="lk" to="." search={{ add: type.id }}>
                      <Icon name="i-plus" />
                      {m.add()}
                    </Link>
                  ) : null}
                </div>
              ) : null}
              <TypeTable
                type={type}
                entries={entries.filter((e) => e.typeId === type.id)}
                selected={selected}
              />
            </section>
          ))
        )}
      </div>
    </>
  );
}

/** The phone's list of apps (mockup `V.apps`). */
export function AppsList() {
  const { space, structure } = useConsole();
  return (
    <>
      <div className="ph">
        <h1>{m.nav_apps()}</h1>
        <div className="sp" />
        {space.role === 'edit' || space.role === 'owner' ? (
          <Link className="btn sm" to="/s/$space/new-app" params={{ space: space.id }}>
            <Icon name="i-plus" />
            {m.app_new()}
          </Link>
        ) : null}
      </div>
      <div className="pb">
        {structure.apps.length ? (
          <section className="blk" style={{ maxWidth: 560 }}>
            {structure.apps.map((app) => (
              <Link
                key={app.id}
                className="it click"
                to="/s/$space/app/$app"
                params={{ space: space.id, app: app.id }}
              >
                <span className="body">
                  <b style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Dot hue={app.hue} />
                    {app.name}
                  </b>
                  <small>
                    {structure.types
                      .filter((t) => t.appId === app.id)
                      .map((t) => t.name)
                      .join(', ')}
                  </small>
                </span>
                <span className="end">
                  <Icon name="i-chev" />
                </span>
              </Link>
            ))}
          </section>
        ) : (
          <div className="empty">{m.nav_no_apps()}</div>
        )}
      </div>
    </>
  );
}
