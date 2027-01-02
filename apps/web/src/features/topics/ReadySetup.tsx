import { useEffect, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { call } from '@/shared/data/api.ts';
import { useSources, sourceName } from '@/shared/data/sources.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Mark, wornByName } from '@/shared/words/looks.tsx';
import { formatAmount } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/** The ones offered; a list can hold any other, set in its structure. */
const CURRENCIES = 'EUR USD GBP CHF CAD XOF XAF MAD TND NGN GHS KES ZAR JPY BRL INR'.split(' ');

type Asked = { key: string; label: string; hint?: string };
export type Ask =
  | (Asked & { kind: 'amount'; value: number; currency: string })
  | (Asked & { kind: 'options'; value: string[] })
  | (Asked & { kind: 'names' })
  | (Asked & {
      kind: 'source';
      tool: string;
      part?: string;
      type: number;
      fields?: Record<string, string>;
    });
type SourceAsk = Extract<Ask, { kind: 'source' }>;
/** A place that will fill a list of the topic, once it is made. */
export interface Filled {
  tool: string;
  place: string;
  /** The rank of the list among those made. */
  type: number;
  /** Which of its fields takes each detail. */
  fields?: Record<string, string> | undefined;
}
export interface Answered {
  answers: Record<string, { value: number; currency: string } | string[]>;
  fills: Filled[];
}

/** What a ready topic asks before it is made (spec 138): every answer is there already. */
export function ReadySetup({
  name,
  asks,
  busy,
  onBack,
  onDone,
}: Readonly<{
  name: string;
  asks: Ask[];
  busy: boolean;
  onBack: () => void;
  onDone: (said: Answered) => void;
}>) {
  const [answers, setAnswers] = useState<Answered['answers']>(() => {
    const first: Answered['answers'] = {};
    for (const a of asks)
      if (a.kind === 'amount') first[a.key] = { value: a.value, currency: a.currency };
      else if (a.kind === 'options') first[a.key] = a.value;
    return first;
  });
  const [fills, setFills] = useState<Filled[]>([]);
  const short = asks.some((a) => a.kind === 'options' && (answers[a.key] as string[]).length < 2);
  function done(e: FormEvent) {
    e.preventDefault();
    if (!short) onDone({ answers, fills });
  }
  return (
    <form className="ready-ask" onSubmit={done}>
      <div>
        <h2 tabIndex={-1} ref={(h) => h?.focus()}>
          {name}
        </h2>
        <p className="lede">{m.ready_ask_line()}</p>
      </div>
      {asks.map((a) =>
        a.kind === 'amount' ? (
          <Amount
            key={a.key}
            ask={a}
            said={answers[a.key] as { value: number; currency: string }}
            onSay={(v) => setAnswers({ ...answers, [a.key]: v })}
          />
        ) : a.kind === 'options' ? (
          <Options
            key={a.key}
            ask={a}
            said={answers[a.key] as string[]}
            onSay={(v) => setAnswers({ ...answers, [a.key]: v })}
          />
        ) : a.kind === 'names' ? (
          <Names key={a.key} ask={a} onSay={(v) => setAnswers({ ...answers, [a.key]: v })} />
        ) : (
          <Places key={a.key} ask={a} fills={fills} onSay={setFills} />
        ),
      )}
      <div className="acts">
        <button className="btn pri" type="submit" disabled={busy || short}>
          {m.ready_ready()}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onBack}>
          {m.ready_back()}
        </button>
      </div>
    </form>
  );
}

function Amount({
  ask,
  said,
  onSay,
}: Readonly<{
  ask: Ask;
  said: { value: number; currency: string };
  onSay: (said: { value: number; currency: string }) => void;
}>) {
  return (
    <fieldset>
      <legend>{ask.label}</legend>
      <div className="ready-sum">
        <input
          className="finp"
          type="number"
          min="1"
          step="any"
          required
          inputMode="decimal"
          aria-label={ask.label}
          value={said.value || ''}
          onChange={(e) => onSay({ ...said, value: Number(e.target.value) })}
        />
        <select
          className="finp"
          aria-label={m.ready_currency()}
          value={said.currency}
          onChange={(e) => onSay({ ...said, currency: e.target.value })}
        >
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {ask.hint ? <p className="muted">{ask.hint}</p> : null}
    </fieldset>
  );
}

function Options({
  ask,
  said,
  onSay,
}: Readonly<{
  ask: Extract<Ask, { kind: 'options' }>;
  said: string[];
  onSay: (said: string[]) => void;
}>) {
  const { structure } = useConsole();
  return (
    <fieldset>
      <legend>{ask.label}</legend>
      <div className="ready-pick">
        {ask.value.map((option) => {
          const on = said.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() =>
                onSay(ask.value.filter((o) => (o === option ? !on : said.includes(o))))
              }
            >
              <Mark size="small" worn={wornByName(option, { ...structure, apps: [] })} />
              {option}
            </button>
          );
        })}
      </div>
      <p className="muted" role="status">
        {said.length < 2 ? m.ready_keep_one() : ask.hint}
      </p>
    </fieldset>
  );
}

/** Alone, or with someone who is named. */
function Names({ ask, onSay }: Readonly<{ ask: Ask; onSay: (said: string[]) => void }>) {
  const [shared, setShared] = useState(false);
  const [name, setName] = useState('');
  const say = (on: boolean, who: string) => {
    setShared(on);
    setName(who);
    onSay(on && who.trim() ? [who.trim()] : []);
  };
  return (
    <fieldset>
      <legend>{ask.label}</legend>
      <div className="ready-acc">
        {[false, true].map((on) => (
          <label key={String(on)}>
            <input
              type="radio"
              name={ask.key}
              checked={shared === on}
              onChange={() => say(on, name)}
            />
            <span>{on ? m.ready_with() : m.ready_alone()}</span>
          </label>
        ))}
      </div>
      {shared ? (
        <input
          className="finp"
          autoFocus
          maxLength={60}
          aria-label={m.share_name()}
          placeholder={m.share_name()}
          value={name}
          onChange={(e) => say(true, e.target.value)}
        />
      ) : null}
      {ask.hint ? <p className="muted">{ask.hint}</p> : null}
    </fieldset>
  );
}

interface Place {
  id: string;
  name: string;
  figure?: { value: number; unit: string };
  parts?: { id: string; name: string }[];
}
/** The places of a tool already open; without it, one line says it can wait. */
function Places({
  ask,
  fills,
  onSay,
}: Readonly<{ ask: SourceAsk; fills: Filled[]; onSay: (fills: Filled[]) => void }>) {
  const { space } = useConsole();
  const open = useSources()?.find((s) => s.id === ask.tool);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const ready = Boolean(open?.opened.length);
  useEffect(() => {
    if (!ready) return;
    let here = true;
    call<{ places: Place[] }>('GET', `/v1/me/sources/${ask.tool}/places`).then(
      (r) => here && setPlaces(r.places),
      () => here && setPlaces([]),
    );
    return () => {
      here = false;
    };
  }, [ready, ask.tool]);
  // Where this tool does not exist, nothing is asked about it.
  if (!open) return null;
  const partOf = (p: Place) =>
    (ask.part && p.parts?.find((x) => x.id.endsWith(`:${ask.part}`))?.id) || p.id;
  return (
    <fieldset>
      <legend>{ask.label}</legend>
      {!ready || places?.length === 0 ? (
        <p className="muted">
          {m.ready_accounts_none()}{' '}
          <Link to="/s/$space/source/$tool" params={{ space: space.id, tool: ask.tool }}>
            {sourceName(ask.tool)}
          </Link>
        </p>
      ) : (
        <>
          <div className="ready-acc" aria-busy={!places}>
            {places?.map((p) => {
              const place = partOf(p);
              return (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={fills.some((f) => f.place === place)}
                    onChange={(e) =>
                      onSay(
                        e.target.checked
                          ? [
                              ...fills,
                              { tool: ask.tool, place, type: ask.type, fields: ask.fields },
                            ]
                          : fills.filter((f) => f.place !== place),
                      )
                    }
                  />
                  <span>
                    {p.name}
                    {p.figure ? (
                      <small className="num">
                        {formatAmount({
                          amount: p.figure.value.toFixed(2),
                          currency: p.figure.unit,
                        })}
                      </small>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
          {ask.hint ? <p className="muted">{ask.hint}</p> : null}
        </>
      )}
    </fieldset>
  );
}
