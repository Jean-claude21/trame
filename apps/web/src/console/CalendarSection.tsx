import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BRANDS, Icon } from '@trame/design';
import { errorText } from '@/account/errors.ts';
import * as m from '@/paraglide/messages.js';
import { connectCalendar, type CalendarState } from './AgendaView.tsx';
import { call, canApply, type CalendarSync } from './api.ts';
import { failure, useConsole } from './context.tsx';
import { formatDate, formatTime } from './format.ts';

interface Status {
  state: CalendarState;
  email: string;
  writes: boolean;
}
/** The hour today; the day before that. */
const lastTime = (iso: string) =>
  Date.now() - Date.parse(iso) < 86_400_000 ? formatTime(iso) : formatDate(iso);
const OFF: Status = { state: 'off', email: '', writes: false };

/** The person's own calendar: beside the agenda (spec 017), and followed both ways (spec 050). */
export function CalendarSection() {
  const { toast } = useConsole();
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    call<Status>('GET', '/v1/me/calendar')
      .then(setStatus)
      .catch(() => setStatus({ ...OFF, state: 'unavailable' }));
  }, []);
  async function disconnect() {
    try {
      await call('DELETE', '/v1/me/calendar');
      setStatus(OFF);
      toast(m.calendar_disconnected());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  if (!status) return null;
  const { state, email, writes } = status;
  const consent = () =>
    void connectCalendar().catch((e: unknown) => toast(failure(e), { refused: true }));
  return (
    <div className="crow">
      <span className="lg">
        <Icon name={BRANDS.calendar!.icon} />
      </span>
      <div className="body">
        <div className="ttl">
          <b>{m.calendar_brand()}</b>
          {state === 'unavailable' ? null : (
            <span
              className={
                state === 'connected' ? 'state ok' : state === 'broken' ? 'state warn' : 'state'
              }
            >
              <i />
              {state === 'connected'
                ? m.calendar_state_ok()
                : state === 'broken'
                  ? m.calendar_state_broken()
                  : m.messenger_not_linked()}
            </span>
          )}
        </div>
        {state === 'unavailable' ? (
          <p>{m.calendar_unavailable()}</p>
        ) : state === 'connected' ? (
          <>
            <p>
              {m.drive_connected_as()} <b>{email}</b>
            </p>
            {writes ? (
              <Syncs />
            ) : (
              <>
                <p>{m.calendar_read_only()}</p>
                <button className="btn sm cal-more" type="button" onClick={consent}>
                  {m.calendar_allow_write()}
                </button>
              </>
            )}
          </>
        ) : state === 'broken' ? (
          <p>{m.calendar_broken_lead()}</p>
        ) : (
          <>
            <p>{m.calendar_lead()}</p>
            <p>{m.calendar_scope()}</p>
          </>
        )}
      </div>
      {state === 'unavailable' ? null : (
        <div className="crow-acts">
          {state === 'connected' || state === 'broken' ? (
            <button className="btn sm ghost" type="button" onClick={() => void disconnect()}>
              {m.calendar_disconnect()}
            </button>
          ) : null}
          {state === 'connected' ? null : (
            <button className="btn sm pri" type="button" onClick={consent}>
              {state === 'broken' ? m.calendar_reconnect() : m.calendar_connect()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The collections that follow the calendar, and the way to add one. */
function Syncs() {
  const { space, spaces, structure, toast, refresh } = useConsole();
  const [syncs, setSyncs] = useState<CalendarSync[] | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(
    () =>
      call<{ syncs: CalendarSync[] }>('GET', '/v1/me/calendar/syncs')
        .then((r) => setSyncs(r.syncs))
        .catch(() => setSyncs([])),
    [],
  );
  useEffect(() => void load(), [load]);
  async function stop(sync: CalendarSync) {
    try {
      await call('DELETE', `/v1/me/calendar/syncs/${sync.id}`);
      toast(m.sync_stopped());
      await load();
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  }
  if (!syncs) return null;
  const nameOf = (s: CalendarSync) =>
    structure.types.find((t) => t.id === s.typeId)?.name ??
    m.sync_elsewhere({ space: spaces.find((p) => p.id === s.spaceId)?.name ?? '…' });
  return (
    <>
      {syncs.length ? (
        <ul className="cal-syncs">
          {syncs.map((s) => (
            <li key={s.id}>
              <div>
                <b>{nameOf(s)}</b>
                <span>{s.imports ? m.sync_two_ways() : m.sync_out_only()}</span>
                {s.problem ? (
                  <span className="bad">{errorText(s.problem)}</span>
                ) : s.lastAt ? (
                  <span>{m.sync_last({ time: lastTime(s.lastAt) })}</span>
                ) : null}
              </div>
              <button className="btn sm ghost" type="button" onClick={() => void stop(s)}>
                {m.sync_stop()}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{m.calendar_scope()}</p>
      )}
      {!canApply(space.role) ? null : adding ? (
        <AddSync
          taken={syncs.map((s) => s.typeId)}
          onDone={async (name) => {
            setAdding(false);
            if (!name) return;
            toast(m.sync_started({ name }));
            await load();
            await refresh();
          }}
        />
      ) : (
        <button className="btn sm cal-more" type="button" onClick={() => setAdding(true)}>
          {m.sync_add()}
        </button>
      )}
    </>
  );
}

function AddSync({
  taken,
  onDone,
}: Readonly<{ taken: string[]; onDone: (name?: string) => Promise<void> }>) {
  const { space, structure, toast } = useConsole();
  const types = structure.types.filter(
    (t) => !taken.includes(t.id) && t.fields.some((f) => f.kind === 'date'),
  );
  const [typeId, setType] = useState(types[0]?.id ?? '');
  const [field, setField] = useState('');
  const [imports, setImports] = useState(false);
  const [busy, setBusy] = useState(false);
  const type = types.find((t) => t.id === typeId);
  const dates = type?.fields.filter((f) => f.kind === 'date') ?? [];
  const chosen = dates.find((f) => f.key === field) ?? dates[0];
  async function start(event: FormEvent) {
    event.preventDefault();
    if (!type || !chosen) return;
    setBusy(true);
    try {
      await call('POST', '/v1/me/calendar/syncs', {
        space: space.id,
        type: type.id,
        field: chosen.key,
        imports,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      await onDone(type.name);
    } catch (error) {
      toast(failure(error), { refused: true });
      setBusy(false);
    }
  }
  if (!types.length) return <p>{m.sync_none_dated()}</p>;
  return (
    <form className="form linkf cal-add" onSubmit={(e) => void start(e)}>
      <label className="field">
        <span>{m.sync_collection()}</span>
        <select className="finp" value={typeId} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {dates.length > 1 ? (
        <label className="field">
          <span>{m.sync_field()}</span>
          <select
            className="finp"
            value={chosen?.key ?? ''}
            onChange={(e) => setField(e.target.value)}
          >
            {dates.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="check">
        <input type="checkbox" checked={imports} onChange={(e) => setImports(e.target.checked)} />
        <span>
          {m.sync_imports()}
          <small>
            {m.sync_imports_hint()}
            {space.kind === 'shared' ? ` ${m.sync_imports_shared()}` : ''}
          </small>
        </span>
      </label>
      <div className="acts">
        <button className="btn sm pri" type="submit" disabled={busy}>
          {busy ? m.sync_starting() : m.sync_start()}
        </button>
        <button className="btn sm ghost" type="button" onClick={() => void onDone()}>
          {m.cancel()}
        </button>
      </div>
    </form>
  );
}
