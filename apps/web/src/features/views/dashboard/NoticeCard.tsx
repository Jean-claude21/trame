import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { noticesOf, type ListSettings, type Notice } from '@trame/contracts';
import { call } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { sourceName } from '@/shared/data/sources.ts';
import type { Entry, Operation, Type } from '@/shared/data/shapes.ts';
import { Mark, wornByName } from '@/shared/words/looks.tsx';
import { formatAmount, formatNumber, longDay } from '@/shared/words/format.ts';
import { iso } from '@/shared/words/time.ts';
import * as m from '@/paraglide/messages.js';

/** Keeps an answer, with what it writes, in one change that « Undo » takes back whole. */
export type Answer = (key: string | null, ops: Operation[], said: string) => void;

/** The entries of a list that the tool filling it knows; asked only where it changes something. */
function useKnown(type: string, on: boolean) {
  const [known, setKnown] = useState<{ tool: string; entries: string[] } | null>(null);
  useEffect(() => {
    if (!on) return;
    let here = true;
    call<{ known: typeof known }>('GET', `/v1/me/origins?type=${type}`).then(
      (r) => here && setKnown(r.known),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [type, on]);
  return known;
}

export const sumText = (n: { amount: number; currency?: string | undefined }) =>
  n.currency
    ? formatAmount({ amount: n.amount.toFixed(2), currency: n.currency })
    : formatNumber(n.amount);
export const everyText = (every: number) =>
  every === 1 ? m.every_month() : every === 12 ? m.every_year() : m.every_months({ count: every });

/** What is worth a look (spec 139): each in one sentence, with its answers. */
export function NoticeCard({
  list,
  type,
  types,
  entries,
  onAnswer,
}: Readonly<{
  list: ListSettings;
  type: Type;
  types: Type[];
  entries: Entry[];
  /** Absent for who cannot change this dashboard: they read it. */
  onAnswer?: Answer | undefined;
}>) {
  const { structure } = useConsole();
  const navigate = useNavigate();
  const known = useKnown(type.id, Boolean(list.alone));
  const back = types.find((t) => t.id === list.planned?.type);
  const of = (id: string) => entries.filter((e) => e.typeId === id);
  const notices = noticesOf(list, type.fields, of(type.id), iso(new Date()), {
    planned: back && { fields: back.fields, entries: of(back.id) },
    known: known && new Set(known.entries),
  });
  if (!notices.length) return <p className="dash-sum">{m.notice_none()}</p>;

  const amount = (n: Notice) =>
    n.currency ? { amount: n.amount.toFixed(2), currency: n.currency } : n.amount;
  const open = (id: string) =>
    void navigate({
      to: '.',
      search: (p: Record<string, unknown>) => ({ ...p, e: id, add: undefined }),
    });
  const planned = list.planned;

  const said = (n: Notice) => {
    const [sum, day] = [sumText(n), longDay(n.day)];
    if (n.kind === 'twice')
      return [m.notice_twice({ sum, name: n.name, day }), m.notice_twice_ask()] as const;
    if (n.kind === 'more')
      return [
        m.notice_more({ name: n.name, sum, was: sumText({ ...n, amount: n.was ?? 0 }) }),
        m.notice_more_next({ day }),
      ] as const;
    if (n.kind === 'again')
      return [
        m.notice_again({ name: n.name, sum, every: everyText(n.every ?? 1).toLowerCase() }),
        m.notice_again_ask({ list: back?.name ?? '' }),
      ] as const;
    if (n.kind === 'owed') {
      const each = { name: n.name, sum: sumText({ ...n, amount: Math.abs(n.amount) }) };
      return [
        n.amount > 0 ? m.owed_to_you(each) : m.owed_by_you(each),
        m.owed_count({ count: n.ids.length }),
      ] as const;
    }
    return [
      m.notice_alone({ name: n.name, sum, day }),
      `${m.notice_alone_since({ tool: sourceName(known?.tool ?? ''), count: n.since ?? 0 })} ${list.alone?.ask ?? ''}`,
    ] as const;
  };
  type Act = [string, () => void];
  const answers = (n: Notice): Act[] => {
    if (!onAnswer) return [];
    const keep = (ops: Operation[], words: string) => () => onAnswer(n.key, ops, words);
    if (n.kind === 'twice')
      return [
        [m.notice_twice_both(), keep([], m.notice_kept())],
        [m.notice_see(), () => open(n.ids.at(-1)!)],
      ];
    if (n.kind === 'more' && planned)
      return [
        [m.notice_more_do(), keep([{ op: 'entry.update', entry: n.held!, values: { [planned.amount]: amount(n) } }], m.notice_more_done({ name: n.name }))], // prettier-ignore
        [m.notice_more_knew(), keep([], m.notice_kept())],
      ];
    if (n.kind === 'again' && planned)
      return [
        [m.notice_again_do(), keep([{ op: 'entry.create', type: planned.type, values: { title: n.name, [planned.amount]: amount(n), [planned.date]: n.day, ...(planned.every ? { [planned.every]: n.every } : {}) } }], m.notice_again_done({ name: n.name }))], // prettier-ignore
        [m.notice_no(), keep([], m.notice_kept())],
      ];
    if (n.kind === 'alone' && list.alone)
      return [
        [m.notice_yes(), keep([{ op: 'entry.update', entry: n.ids[0]!, values: { [list.alone.field]: list.alone.value } }], m.notice_alone_done({ value: list.alone.value }))], // prettier-ignore
        [m.notice_no(), keep([], m.notice_kept())],
      ];
    if (n.kind === 'owed' && n.settled)
      return [
        [m.owed_do(), () => onAnswer(null, n.ids.map((entry) => ({ op: 'entry.update', entry, values: { [n.settled!]: iso(new Date()) } })), m.owed_done())], // prettier-ignore
      ];
    return [];
  };

  return (
    <ul className="odds">
      {notices.map((n) => {
        const [what, then] = said(n);
        return (
          <li key={n.key}>
            <Mark worn={wornByName(n.name, structure)} />
            <p>
              <b>{what}</b> {then}
            </p>
            <div className="acts">
              {answers(n).map(([label, act], i) => (
                <button
                  key={label}
                  type="button"
                  className={`btn sm${i ? ' ghost' : ''}`}
                  aria-label={`${label} : ${n.name}`}
                  onClick={act}
                >
                  {label}
                </button>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
