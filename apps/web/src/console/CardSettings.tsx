import type { ListSettings, OwnCard } from '@trame/contracts';
import { dateOf } from '@trame/contracts';
import type { Structure, Type } from './api.ts';
import { ChartFields } from './ChartFields.tsx';
import { cardName, ORDER_NAME } from './dashText.ts';
import * as m from '@/paraglide/messages.js';

/** What a card of a dashboard shows, set where it stands (spec 088): its name, its chart or its list. */
export function CardSettings({
  card,
  type,
  structure,
  onChange,
}: Readonly<{
  card: OwnCard;
  type: Type;
  structure: Structure;
  onChange: (next: OwnCard) => void;
}>) {
  const unnamed = { ...card };
  delete unnamed.name;
  return (
    <div className="dash-set form">
      <label className="field">
        <span>{m.dash_name()}</span>
        <input
          className="finp"
          maxLength={60}
          value={card.name ?? ''}
          placeholder={cardName(unnamed, type)}
          onChange={(e) => onChange(e.target.value ? { ...card, name: e.target.value } : unnamed)}
        />
      </label>
      {'chart' in card ? (
        <ChartFields
          chart={card.chart}
          types={[type]}
          structure={structure}
          onChange={(chart) => onChange({ ...card, chart })}
        />
      ) : (
        <ListFields list={card.list} type={type} onChange={(list) => onChange({ ...card, list })} />
      )}
    </div>
  );
}

function ListFields({
  list,
  type,
  onChange,
}: Readonly<{ list: ListSettings; type: Type; onChange: (list: ListSettings) => void }>) {
  const { columns } = list;
  return (
    <>
      {dateOf(type.fields) ? (
        <div className="seg" role="group" aria-label={m.tool_sort()}>
          {(['latest', 'coming'] as const).map((order) => (
            <button
              key={order}
              type="button"
              className={list.order === order ? 'on' : ''}
              aria-pressed={list.order === order}
              onClick={() => onChange({ ...list, order })}
            >
              {ORDER_NAME[order]()}
            </button>
          ))}
        </div>
      ) : null}
      <fieldset className="choice">
        <legend>{m.shown_fields()}</legend>
        <span className="checks">
          {type.fields
            .filter((f) => f.key !== 'title')
            .map((f) => (
              <label className="check" key={f.key}>
                <input
                  type="checkbox"
                  checked={Boolean(columns?.includes(f.key))}
                  onChange={(e) =>
                    onChange({
                      ...list,
                      columns: e.target.checked
                        ? [...(columns ?? []), f.key].slice(0, 12)
                        : (columns ?? []).filter((k) => k !== f.key),
                    })
                  }
                />
                {f.label}
              </label>
            ))}
        </span>
      </fieldset>
    </>
  );
}
