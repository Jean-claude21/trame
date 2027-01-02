import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import type { Follow } from '@/features/follows/index.ts';
import { sourceName } from '@/shared/data/sources.ts';
import { formatMoney } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';
import { Moves } from './Moves.tsx';
import type { Place } from './places.ts';

/** Asked again after this; before, going from page to page asks the tool nothing. */
const FRESH = 10 * 60_000;
const read = new Map<string, { at: number; places: Promise<Place[]> }>();
function placesOf(tool: string): Promise<Place[]> {
  const known = read.get(tool);
  if (known && Date.now() - known.at < FRESH) return known.places;
  const places = call<{ places: Place[] }>('GET', `/v1/me/sources/${tool}/places`).then(
    (r) => r.places,
  );
  read.set(tool, { at: Date.now(), places });
  places.catch(() => read.delete(tool));
  return places;
}
/** An agreement given or taken back: what was read before no longer counts. */
export const forgetPlaces = (tool: string) => void read.delete(tool);

/** Over a topic: the places of a tool that fills one of its lists, and the latest of one (spec 134). */
export function TopicPlaces({ types }: Readonly<{ types: string[] }>) {
  const { revision } = useConsole();
  const [tools, setTools] = useState<string[]>([]);
  const among = types.join();
  useEffect(() => {
    let here = true;
    call<{ follows: Follow[] }>('GET', '/v1/me/follows').then(
      ({ follows }) => {
        const mine = follows.filter((f) => f.ownPage && among.split(',').includes(f.typeId));
        if (here) setTools([...new Set(mine.map((f) => f.tool))]);
      },
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [among, revision]);
  return tools.map((tool) => <Places key={tool} tool={tool} />);
}

function Places({ tool }: Readonly<{ tool: string }>) {
  const { space } = useConsole();
  const [places, setPlaces] = useState<Place[] | null>();
  const [seen, setSeen] = useState('');
  useEffect(() => {
    let here = true;
    placesOf(tool).then(
      (p) => here && setPlaces(p),
      () => here && setPlaces(null),
    );
    return () => {
      here = false;
    };
  }, [tool]);
  const place = places?.find((p) => p.id === seen);
  return (
    <section className="tplaces" aria-label={sourceName(tool)} aria-busy={places === undefined}>
      <div className="tplaces-row">
        {places?.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-expanded={p.id === seen}
            onClick={() => setSeen(p.id === seen ? '' : p.id)}
          >
            <span>{p.name}</span>
            <b>
              {p.figure
                ? formatMoney({ amount: String(p.figure.value), currency: p.figure.unit })
                : m.source_no_figure()}
            </b>
          </button>
        ))}
        {places === undefined ? (
          <p className="muted" role="status">
            {m.source_reading()}
          </p>
        ) : null}
        <Link to="/s/$space/source/$tool" params={{ space: space.id, tool }}>
          <Icon name={BRANDS[tool]?.icon ?? 'i-plug'} />
          {places === null ? m.source_silent({ name: sourceName(tool) }) : sourceName(tool)}
          <Icon name="i-chev" />
        </Link>
      </div>
      {place ? <Moves key={place.id} tool={tool} place={place} few /> : null}
    </section>
  );
}
