import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/console/api.ts';
import { failure, useConsole } from '@/console/context.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

interface Choices {
  region: string;
  regions: string[];
  choices: { id: string; name: string }[];
}
/** Shown before one writes: beyond, the name finds it faster. */
const SHOWN = 24;
/** Where the person most likely is, as their browser says it. */
const homeRegion = () =>
  navigator.languages.map((l) => new Intl.Locale(l).region).find(Boolean) ?? 'FR';

/** Picks what to open, then leaves for its own page, where the person agrees. */
export function Opening({ tool, onCancel }: Readonly<{ tool: string; onCancel?: () => void }>) {
  const { space } = useConsole();
  const [region, setRegion] = useState(homeRegion);
  const [found, setFound] = useState<Choices | null>(null);
  const [words, setWords] = useState('');
  const [going, setGoing] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    setFound(null);
    call<Choices>('GET', `/v1/me/sources/${tool}/choices?region=${region}`).then(
      (r) => here && setFound(r),
      (error: unknown) => here && setWrong(failure(error)),
    );
    return () => {
      here = false;
    };
  }, [tool, region]);
  async function open(choice: string) {
    setGoing(choice);
    setWrong(null);
    try {
      const { address } = await call<{ address: string }>('POST', `/v1/me/sources/${tool}/open`, {
        choice,
        space: space.id,
      });
      window.location.assign(address);
    } catch (error) {
      setGoing('');
      setWrong(failure(error));
    }
  }
  const named = new Intl.DisplayNames([getLocale()], { type: 'region' });
  const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matching = found?.choices.filter((c) => fold(c.name).includes(fold(words.trim()))) ?? [];
  return (
    <section className="source-open" aria-label={m.source_pick()}>
      <div className="source-find">
        <label className="field">
          <span>{m.source_pick()}</span>
          <input
            className="finp"
            type="search"
            value={words}
            placeholder={m.source_search()}
            onChange={(e) => setWords(e.target.value)}
          />
        </label>
        <label className="field">
          <span>{m.source_region()}</span>
          <select
            className="finp"
            value={found?.region ?? region}
            onChange={(e) => setRegion(e.target.value)}
          >
            {(found?.regions ?? [region])
              .map((r) => ({ id: r, name: named.of(r) ?? r }))
              .sort((a, b) => a.name.localeCompare(b.name, getLocale()))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      {wrong ? (
        <p className="err" role="alert">
          {wrong}
        </p>
      ) : null}
      {found ? (
        <ul className="source-choices">
          {matching.slice(0, SHOWN).map((c) => (
            <li key={c.id}>
              <button type="button" disabled={going !== ''} onClick={() => void open(c.id)}>
                <span>{c.name}</span>
                {going === c.id ? <small>{m.source_going()}</small> : <Icon name="i-chev" />}
              </button>
            </li>
          ))}
        </ul>
      ) : wrong ? null : (
        <p className="muted" role="status">
          {m.source_reading()}
        </p>
      )}
      {found && !matching.length ? <p className="muted">{m.source_none()}</p> : null}
      {matching.length > SHOWN ? (
        <p className="muted">{m.source_more({ count: matching.length - SHOWN })}</p>
      ) : null}
      {onCancel ? (
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {m.cancel()}
        </button>
      ) : null}
    </section>
  );
}
