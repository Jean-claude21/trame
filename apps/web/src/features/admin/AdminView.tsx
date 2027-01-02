import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { Icon, type IconName } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure } from '@/shared/data/context.tsx';
import { euros } from '@/shared/words/credit.ts';
import { OFFER_NAME, price } from '@/shared/data/plan.ts';

import { OnDevice } from '@/shared/ui/OnDevice.tsx';
import { PageHead } from '@/shared/ui/PageHead.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

import type { Need, Overview, People, Person, Service } from './data.ts';
import { NeedsTab } from './NeedsTab.tsx';

export const ADMIN_TABS = ['overview', 'people', 'needs', 'install'] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];
const TAB: Record<AdminTab, { name: () => string; icon: IconName }> = {
  overview: { name: m.adm_overview, icon: 'i-chart' },
  people: { name: m.adm_people, icon: 'i-users' },
  needs: { name: m.adm_needs, icon: 'i-inbox' },
  install: { name: m.adm_install, icon: 'i-plug' },
};
const SERVICE: Record<Service, () => string> = {
  mail: m.adm_srv_mail,
  assistant: m.adm_srv_assistant,
  voice: m.adm_srv_voice,
  files: m.adm_srv_files,
  calendar: m.adm_srv_calendar,
  identity: m.adm_srv_identity,
  messenger: m.adm_srv_messenger,
  push: m.adm_srv_push,
  store: m.adm_srv_store,
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
const megabytes = (bytes: number) =>
  (bytes / 1e6).toLocaleString(getLocale(), {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  });
const count = (n: number) => n.toLocaleString(getLocale());
const minutes = (seconds: number) => count(Math.ceil(seconds / 60));
/** What the assistant and the voice cost, from millionths of a dollar. */
const cost = (millionths: number) =>
  (millionths / 1e6).toLocaleString(getLocale(), { style: 'currency', currency: 'USD' });
const hasPlus = (p: Person) => Boolean(p.paidUntil && new Date(p.paidUntil) > new Date());
const planOf = (p: Person) =>
  p.role === 'admin' ? m.adm_admin() : hasPlus(p) ? m.plan_plus() : m.plan_free();

export function AdminView({
  tab,
  q,
  overview,
  people,
  needs,
}: Readonly<{ tab: AdminTab; q: string; overview: Overview; people: People; needs: Need[] }>) {
  const links = ADMIN_TABS.map((t) => (
    <Link
      key={t}
      className={t === tab ? 'ni on' : 'ni'}
      to="/admin"
      search={t === 'overview' ? {} : { tab: t }}
      aria-current={t === tab ? 'page' : undefined}
    >
      <Icon name={TAB[t].icon} />
      <span>{TAB[t].name()}</span>
    </Link>
  ));
  const back = (
    <Link className="ni" to="/">
      <Icon name="i-back" />
      <span>{m.adm_back()}</span>
    </Link>
  );
  return (
    <div className="win adm">
      <aside className="side" aria-label={m.nav_admin()}>
        <div className="side-head">
          <Link className="mark" to="/" aria-label={m.brand_home()}>
            <svg aria-hidden="true">
              <use href="#m-trame" />
            </svg>
          </Link>
          {m.nav_admin()}
        </div>
        <div className="side-scroll">
          <nav className="nav">{links}</nav>
        </div>
        <nav className="nav">{back}</nav>
      </aside>
      <div className="frame">
        <div className="cards">
          <main className="panel" id="view" tabIndex={-1}>
            <PageHead title={TAB[tab].name()} />
            <div className="pb">
              <OnDevice>
                {tab === 'overview' ? (
                  <OverviewTab overview={overview} />
                ) : tab === 'people' ? (
                  <PeopleTab q={q} people={people} />
                ) : tab === 'needs' ? (
                  <NeedsTab needs={needs} />
                ) : (
                  <InstallTab overview={overview} />
                )}
              </OnDevice>
            </div>
          </main>
        </div>
      </div>
      <nav className="bnav" aria-label={m.nav_admin()}>
        {links}
        {back}
      </nav>
    </div>
  );
}

function OverviewTab({ overview }: Readonly<{ overview: Overview }>) {
  const { people, spent, serviced, sold, sales } = overview;
  const rows: [string, [string, string][]][] = [
    [
      m.adm_people(),
      [
        [m.adm_total(), count(people.total)],
        [m.adm_fresh(), count(people.fresh)],
        [m.adm_active(), count(people.active)],
        [m.adm_plus_open(), count(people.plus)],
      ],
    ],
    [
      m.adm_spent(),
      [
        [m.adm_today(), cost(spent.today)],
        [m.adm_month(), cost(spent.month)],
        [m.adm_calls(), m.plan_minutes({ n: minutes(spent.callSeconds) })],
      ],
    ],
    [
      m.adm_services_use(),
      [
        [m.adm_services_runs(), count(serviced.runs)],
        [m.adm_services_cost(), euros(serviced.cost)],
        [m.adm_services_counted(), euros(serviced.counted)],
        [m.adm_services_gap(), euros(serviced.counted - serviced.cost)],
      ],
    ],
    [
      m.adm_sold(),
      sold.length
        ? sold.map((s) => [m.adm_sales({ count: s.sales }), price(s.total, s.currency)])
        : [[m.adm_month(), m.adm_none()]],
    ],
  ];
  return (
    <>
      <div className="adm-now">
        {rows.map(([title, values]) => (
          <section key={title}>
            <h2>{title}</h2>
            <dl>
              {values.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="sec-h">
        <h3>{m.adm_last_sales()}</h3>
      </div>
      {sales.length ? (
        <section className="blk">
          {sales.map((s) => (
            <div className="it" key={s.id}>
              <span className="body">
                <b>{s.email ?? m.adm_nobody()}</b>
                <small>
                  {OFFER_NAME[s.offer]()} · {day(s.paidAt)}
                </small>
              </span>
              <span className="end">{price(s.amount, s.currency)}</span>
            </div>
          ))}
        </section>
      ) : (
        <p className="muted">{m.adm_no_sales()}</p>
      )}
    </>
  );
}

function PeopleTab({ q, people }: Readonly<{ q: string; people: People }>) {
  const navigate = useNavigate();
  const [text, setText] = useState(q);
  const [open, setOpen] = useState<string | null>(null);
  const look = (event: FormEvent) => {
    event.preventDefault();
    const wanted = text.trim();
    void navigate({ to: '/admin', search: { tab: 'people', ...(wanted ? { q: wanted } : {}) } });
  };
  return (
    <>
      <form className="adm-find" role="search" onSubmit={look}>
        <input
          className="finp"
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={m.adm_find()}
          aria-label={m.adm_find()}
        />
        <button className="btn" type="submit">
          <Icon name="i-search" />
          {m.nav_search()}
        </button>
      </form>
      <p className="muted adm-n" role="status">
        {people.total > people.people.length
          ? m.adm_first({ shown: people.people.length, total: count(people.total) })
          : m.adm_accounts({ count: people.total })}
      </p>
      {people.people.length ? (
        <section className="blk">
          {people.people.map((p) => (
            <PersonRow
              key={p.id}
              person={p}
              open={open === p.id}
              onOpen={() => setOpen(open === p.id ? null : p.id)}
            />
          ))}
        </section>
      ) : null}
      <p className="muted adm-n">{m.adm_private()}</p>
    </>
  );
}

/** How long after signing up something was first done. */
const late = (n: number | null) =>
  n === null
    ? m.adm_step_not_yet()
    : n < 60
      ? m.adm_step_minutes({ n })
      : n < 1440
        ? m.adm_step_hours({ n: Math.floor(n / 60) })
        : m.adm_step_days({ n: Math.floor(n / 1440) });

function PersonRow({
  person: p,
  open,
  onOpen,
}: Readonly<{ person: Person; open: boolean; onOpen: () => void }>) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const act = async (body: unknown, done: string) => {
    setBusy(true);
    setSaid(null);
    try {
      await call('POST', `/v1/admin/people/${p.id}/plan`, body);
      await router.invalidate();
      setSaid({ text: done });
    } catch (e) {
      setSaid({ text: failure(e), bad: true });
    }
    setSure(false);
    setBusy(false);
  };
  const facts: [string, string][] = [
    [m.adm_since(), day(p.createdAt)],
    [m.adm_seen(), p.signedInAt ? day(p.signedInAt) : m.adm_none()],
    [m.adm_spaces(), count(p.spaces)],
    [m.adm_changes(), count(p.changes)],
    [m.adm_calls(), m.plan_minutes({ n: minutes(p.callSeconds) })],
    [m.adm_extra(), m.plan_minutes({ n: minutes(p.extraSeconds) })],
    [m.adm_services_extra(), euros(p.extraMicro)],
    [m.adm_cost(), cost(p.cost)],
    [m.adm_step_kept(), late(p.steps.kept)],
    [m.adm_step_reminder(), late(p.steps.reminder)],
    [m.adm_step_assistant(), late(p.steps.assistant)],
    ...(p.paidUntil && p.role !== 'admin'
      ? ([[hasPlus(p) ? m.adm_until() : m.adm_ended(), day(p.paidUntil)]] as [string, string][])
      : []),
  ];
  return (
    <div className="adm-p">
      <button className="it" type="button" aria-expanded={open} onClick={onOpen}>
        <span className="body">
          <b>{p.email}</b>
          <small>
            {p.name ? `${p.name} · ` : ''}
            {m.adm_since()} {day(p.createdAt)}
          </small>
        </span>
        <span className="end">
          {planOf(p)}
          <Icon name="i-down" />
        </span>
      </button>
      {open ? (
        <div className="adm-d">
          <dl>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="adm-acts">
            {p.role === 'admin' ? null : (
              <button
                className="btn"
                type="button"
                disabled={busy}
                onClick={() => void act({ act: 'offer', months: 1 }, m.adm_offered_month())}
              >
                {m.adm_offer_month()}
              </button>
            )}
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => void act({ act: 'minutes', minutes: 60 }, m.adm_offered_minutes())}
            >
              {m.adm_offer_minutes()}
            </button>
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => void act({ act: 'services', euros: 3 }, m.adm_offered_services())}
            >
              {m.adm_offer_services()}
            </button>
            {p.role !== 'admin' && hasPlus(p) ? (
              sure ? (
                <>
                  <button
                    className="btn pri danger"
                    type="button"
                    disabled={busy}
                    onClick={() => void act({ act: 'stop' }, m.adm_stopped())}
                  >
                    {m.adm_stop_sure()}
                  </button>
                  <button className="btn ghost" type="button" onClick={() => setSure(false)}>
                    {m.cancel()}
                  </button>
                </>
              ) : (
                <button
                  className="btn ghost danger"
                  type="button"
                  onClick={() => {
                    setSaid(null);
                    setSure(true);
                  }}
                >
                  {m.adm_stop()}
                </button>
              )
            ) : null}
          </div>
          {sure ? <p className="muted">{m.adm_stop_hint()}</p> : null}
          {said ? (
            <p className={said.bad ? 'err' : 'muted'} role={said.bad ? 'alert' : 'status'}>
              {said.text}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function InstallTab({ overview }: Readonly<{ overview: Overview }>) {
  const { copies } = overview;
  return (
    <>
      <section className="blk">
        {overview.services.map(({ id, on }) => (
          <div className="it" key={id}>
            <span className="body">
              <b>{SERVICE[id]()}</b>
            </span>
            <span className={on ? 'state ok' : 'state'}>
              <i />
              {on ? m.adm_on() : m.adm_off()}
            </span>
          </div>
        ))}
      </section>
      <section className="blk">
        <div className="it">
          <span className="body">
            <b>{m.adm_copies()}</b>
            <small className="muted">
              {copies?.last
                ? m.adm_copies_last({
                    when: new Date(copies.last.at).toLocaleString(getLocale(), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                    size: megabytes(copies.last.bytes),
                  })
                : m.adm_copies_none()}
            </small>
          </span>
          <span className={copies && !copies.late ? 'state ok' : 'state'}>
            <i />
            {!copies ? m.adm_copies_off() : copies.late ? m.adm_copies_late() : m.adm_copies_ok()}
          </span>
        </div>
      </section>
      <p className="muted adm-n">
        {overview.version ? m.adm_version({ version: overview.version.slice(0, 7) }) : null}{' '}
        {m.adm_install_hint()}
      </p>
    </>
  );
}
