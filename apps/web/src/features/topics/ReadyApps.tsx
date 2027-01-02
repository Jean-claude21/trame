import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ReadySetup, type Answered, type Ask } from './ReadySetup.tsx';
import { Icon } from '@trame/design';
import { ApiError, call } from '@/shared/data/api.ts';
import type { Change } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

type Kind = 'type' | 'view' | 'skill' | 'routine';
interface ReadyApp {
  id: string;
  name: string;
  line: string;
  starts: string[];
  asks: Ask[];
  makes: { kind: Kind; name: string }[];
}
const MAKES: [Kind, () => string][] = [
  ['type', m.ready_types],
  ['view', m.ready_views],
  ['skill', m.ready_skills],
  ['routine', m.ready_routines],
];

/** Whole apps to add in one gesture (spec 094): what each makes, then sentences to begin with. */
export function ReadyApps() {
  const { space, structure, refresh, toast } = useConsole();
  const [apps, setApps] = useState<ReadyApp[]>([]);
  const navigate = useNavigate();
  const [adding, setAdding] = useState('');
  /** The one whose questions are on screen. */
  const [asked, setAsked] = useState<ReadyApp | null>(null);
  const [last, setAdded] = useState<{ app: ReadyApp; id: string } | null>(null);
  // Undone since, it is to be added again.
  const added = last && structure.apps.some((a) => a.id === last.id) ? last : null;
  useEffect(() => {
    let here = true;
    // Without them, the rest of the page still makes an app.
    void call<{ apps: ReadyApp[] }>('GET', `/v1/ready?locale=${getLocale()}`)
      .then((r) => here && setApps(r.apps))
      .catch(() => null);
    return () => {
      here = false;
    };
  }, []);

  /** The places ticked fill their lists, from the month before last: two whole months to compare. */
  async function fill(change: Change, { fills }: Answered) {
    const made = change.effects.flatMap((e) => (e.kind === 'type.created' && e.id ? [e.id] : []));
    const now = new Date();
    const since = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 2, 1));
    for (const { tool, place, type, fields } of fills)
      try {
        await call('POST', '/v1/me/follows', {
          space: space.id,
          tool,
          place,
          way: 'follow',
          type: made[type],
          fields,
          since: since.toISOString().slice(0, 10),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      } catch (error) {
        toast(m.ready_linked_wrong({ problem: failure(error) }), { refused: true });
      }
  }

  async function add(app: ReadyApp, said?: Answered) {
    setAdding(app.id);
    try {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const change = await call<Change>('POST', `/v1/spaces/${space.id}/ready/${app.id}`, {
        timeZone,
        locale: getLocale(),
        answers: said?.answers,
      });
      await refresh();
      const id = change.effects.find((e) => e.kind === 'app.created')?.id;
      if (change.state === 'applied' && id) {
        toast(m.ready_added({ name: app.name }), { undo: change.id });
        if (said) {
          await fill(change, said);
          await navigate({ to: '/s/$space/app/$app', params: { space: space.id, app: id } });
          return;
        }
        setAdded({ app, id });
      } else toast(m.toast_proposed());
    } catch (error) {
      const plan = error instanceof ApiError && error.code.startsWith('plan_');
      toast(failure(error), { refused: true, plan });
    } finally {
      setAdding('');
    }
  }

  if (asked)
    return (
      <ReadySetup
        name={asked.name}
        asks={asked.asks}
        busy={Boolean(adding)}
        onBack={() => setAsked(null)}
        onDone={(said) => void add(asked, said)}
      />
    );
  if (!apps.length) return null;
  return (
    <section className="ready">
      <div className="sec-h">
        <h3>{m.ready_title()}</h3>
      </div>
      <p className="hint">{m.ready_lead()}</p>
      <ul>
        {apps.map((app) => (
          <li key={app.id} className="blk">
            <div className="ready-h">
              <div>
                <b>{app.name}</b>
                <p>{app.line}</p>
              </div>
              {added?.app.id === app.id ? (
                <Link
                  className="btn sm pri"
                  to="/s/$space/app/$app"
                  params={{ space: space.id, app: added.id }}
                >
                  {m.ready_open()}
                </Link>
              ) : (
                <button
                  className="btn sm"
                  type="button"
                  disabled={Boolean(adding)}
                  onClick={() => (app.asks.length ? setAsked(app) : void add(app))}
                >
                  <Icon name="i-plus" />
                  {m.ready_add()}
                </button>
              )}
            </div>
            {added?.app.id === app.id ? <Begin starts={app.starts} /> : <Makes app={app} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Makes({ app }: Readonly<{ app: ReadyApp }>) {
  return (
    <dl>
      {MAKES.map(([kind, label]) => {
        const names = app.makes.filter((x) => x.kind === kind).map((x) => x.name);
        return names.length ? (
          <div key={kind}>
            <dt>{label()}</dt>
            <dd>{names.join(', ')}</dd>
          </div>
        ) : null;
      })}
    </dl>
  );
}

function Begin({ starts }: Readonly<{ starts: string[] }>) {
  const talk = useTalk();
  const { toast } = useConsole();
  async function say(words: string) {
    if (talk.available) {
      talk.setOpen(true);
      talk.write(words);
      return;
    }
    await navigator.clipboard.writeText(words).catch(() => null);
    toast(m.idea_copied());
  }
  return (
    <div className="ready-go">
      <b>{m.ready_begin()}</b>
      <p className="muted">{talk.available ? m.ready_begin_line() : m.ready_begin_copy()}</p>
      {starts.map((words) => (
        <button key={words} type="button" className="btn" onClick={() => void say(words)}>
          {words}
        </button>
      ))}
    </div>
  );
}
