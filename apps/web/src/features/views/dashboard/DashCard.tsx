import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  cardType,
  comingOn,
  dateOf,
  happenedOn,
  listOf,
  retarget,
  shownFields,
  type Names,
  type OwnCard,
  type Period,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import type { Entry, Operation, Type } from '@/shared/data/shapes.ts';
import { CardFields } from '@/features/fields/index.ts';
import { ChartView } from '@/features/views/ChartView.tsx';
import { useConsole } from '@/shared/data/context.tsx';
import { cardName } from './dashText.ts';
import { BackCard } from './BackCard.tsx';
import { Leaf } from './Leaf.tsx';
import { NoticeCard, type Answer } from './NoticeCard.tsx';
import { formatWhen, spokenDay, titleOf } from '@/shared/words/format.ts';
import { openProps } from '@/shared/ui/press.ts';
import { iso } from '@/shared/words/time.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';

/** The most rows of a list on a dashboard: the rest is a view away. */
const ROWS = 6;

interface CardData {
  types: Type[];
  entries: Entry[];
  names: Names;
  period: Period | undefined;
}

/** What is to come is drawn on the thread, outside any box; so is what is worth a look. */
const coming = (card: OwnCard) => 'list' in card && card.list.order === 'coming';
const bare = (card: OwnCard) => 'list' in card && card.list.order !== 'latest';

/**
 * A card with its own settings (spec 088): its name, the collection it reads, changed right here, and
 * its chart or its list.
 */
export function DashCard({
  card,
  onChange,
  hue,
  editing = false,
  onAnswer,
  onWrite,
  children,
  ...data
}: CardData &
  Readonly<{
    card: OwnCard;
    /** Set when this person may change the dashboard. */
    onChange?: ((next: OwnCard) => void) | undefined;
    /** The colour of its list, when the card wears it. */
    hue?: number | undefined;
    /** Being arranged: a card that has its own name then says its list too. */
    editing?: boolean;
    /** Set when this person may answer from the card. */
    onAnswer?: Answer | undefined;
    onWrite?: ((ops: Operation[], said: string) => void) | undefined;
    children?: ReactNode;
  }>) {
  const { structure } = useConsole();
  const { types } = data;
  const type = types.find((t) => t.id === cardType(card));
  if (!type) return null;
  const name = cardName(card, type);
  return (
    <div
      className={`blk dash-c${bare(card) ? ' ahead' : hue === undefined ? '' : ' tint'}${'chart' in card && !card.chart.split ? ' one' : ''}`}
      style={hue === undefined ? undefined : ({ '--hue': hue } as CSSProperties)}
    >
      <div className="blk-h">
        <h2 title={name}>{name}</h2>
        <span className="sp" />
        {types.length < 2 || (card.name && !editing) ? null : onChange ? (
          <select
            className="dash-of"
            aria-label={m.dash_collection({ name })}
            value={type.id}
            onChange={(e) =>
              onChange(
                retarget(
                  card,
                  type,
                  types.find((t) => t.id === e.target.value)!,
                ),
              )
            }
          >
            <TypeOptions structure={structure} types={types} />
          </select>
        ) : (
          <span className="n">{type.name}</span>
        )}
      </div>
      {children}
      {'list' in card && card.list.order === 'notice' ? (
        <NoticeCard
          list={card.list}
          type={type}
          types={types}
          entries={data.entries}
          onAnswer={onAnswer}
        />
      ) : 'list' in card && card.list.totals ? (
        <BackCard list={card.list} type={type} entries={data.entries} onWrite={onWrite} />
      ) : (
        <CardBody card={card} type={type} {...data} />
      )}
    </div>
  );
}

export function CardBody({
  card,
  type,
  entries,
  names,
  period,
}: CardData & Readonly<{ card: OwnCard; type: Type }>) {
  if ('chart' in card)
    return (
      <ChartView
        chart={card.chart}
        type={type}
        entries={entries}
        names={names}
        name={cardName(card, type)}
        viewId=""
        period={period}
      />
    );
  return <ListCard card={card} type={type} entries={entries} names={names} period={period} />;
}

/** What a row says beside its name when nobody chose: how much, and at what stage. */
const firstShown = (type: Type) =>
  [
    type.fields.find((f) => f.kind === 'money' || f.kind === 'number'),
    type.fields.find((f) => f.kind === 'choice'),
  ].filter((f) => f !== undefined);

/** When it comes: said in words on the thread; what comes back stands on a calendar's leaf. */
const Day = ({ on, leaf }: Readonly<{ on: string; leaf: string | undefined }>) =>
  leaf ? <Leaf on={on} /> : <small className="num">{spokenDay(on)}</small>;

type ListCardProps = Omit<CardData, 'types'> & {
  card: Extract<OwnCard, { list: unknown }>;
  type: Type;
};

function ListCard({ card, type, entries, names, period }: Readonly<ListCardProps>) {
  const navigate = useNavigate();
  const mine = entries.filter((e) => e.typeId === type.id);
  const rows = listOf(card.list, type.fields, mine, iso(new Date()), period);
  const today = iso(new Date());
  const date = (card.list.order === 'coming' ? dateOf : happenedOn)(type.fields);
  const shown = shownFields(type.fields, card.list.columns, firstShown(type)).filter(
    (f) => f.key !== date?.key && f.key !== card.list.every,
  );
  if (!rows.length)
    return (
      <div className="empty">
        {card.list.order === 'coming' ? m.overview_nothing_ahead() : m.dash_nothing_to_draw()}
      </div>
    );
  const go = (e: Entry) =>
    void navigate({
      to: '.',
      search: (p: Record<string, unknown>) => ({ ...p, e: e.id, add: undefined }),
    });
  return (
    <>
      {coming(card) ? (
        <ol className={card.list.every ? 'leaves' : `ahead-l${card.size === 'l' ? ' wide' : ''}`}>
          {rows.slice(0, card.size === 'l' ? 4 : ROWS).map((e) => (
            <li key={e.id}>
              <button type="button" data-entry={e.id} onClick={() => go(e)}>
                <Day on={comingOn(card.list, type.fields, e, today) ?? ''} leaf={card.list.every} />
                <b>{titleOf(e)}</b>
                <CardFields
                  fields={shown}
                  entry={e}
                  names={names}
                  bare={Boolean(card.list.every)}
                />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      {(coming(card) ? [] : rows.slice(0, ROWS)).map((e) => (
        <div className="it click" key={e.id} {...openProps(() => go(e))}>
          <span className="body">
            <b>{titleOf(e)}</b>
            <CardFields fields={shown} entry={e} names={names} />
          </span>
          {date && e.values[date.key] ? (
            <span className="end num">{formatWhen(String(e.values[date.key]))}</span>
          ) : null}
        </div>
      ))}
      {rows.length > ROWS ? (
        <button
          type="button"
          className="dash-more"
          onClick={() =>
            void navigate({
              to: '.',
              search: (p: Record<string, unknown>) => ({ ...p, v: undefined, t: type.id }),
            })
          }
        >
          {m.home_pinned_all({ count: rows.length })}
          <Icon name="i-chev" />
        </button>
      ) : null}
    </>
  );
}
