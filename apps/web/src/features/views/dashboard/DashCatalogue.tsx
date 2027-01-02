import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  cardsOf,
  cardType,
  OWN_BLOCKS,
  type Block,
  type CardKind,
  type Names,
  type OwnCard,
} from '@trame/contracts';
import { Icon } from '@trame/design';
import type { Entry, Type, View } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { CardBody } from './DashCard.tsx';
import { cardName, OWN_NAME } from './dashText.ts';
import { KIND_NAME } from '@/shared/words/kinds.ts';
import { useModal } from '@/shared/ui/modal.ts';
import { iso } from '@/shared/words/time.ts';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import * as m from '@/paraglide/messages.js';

type Kind = CardKind | 'view';
const KINDS: Kind[] = ['figure', 'chart', 'list', 'view'];
const KIND: Record<Kind, () => string> = {
  figure: m.dash_kind_figure,
  chart: m.dash_kind_chart,
  list: m.dash_kind_list,
  view: m.dash_kind_view,
};
/** Drawn at once: beyond, one narrows by collection or by word. */
const MOST = 24;

/** The same card, whatever its name and its width. */
const sameAs = (a: Block) => JSON.stringify({ ...a, size: undefined, name: undefined });

/**
 * Every card these collections make possible, drawn with the person's own data (spec 088), beside the
 * views already saved: chosen by eye, added in one touch, the window staying open.
 */
export function DashCatalogue({
  types,
  entries,
  names,
  views,
  blocks,
  onAdd,
  onNewChart,
  onClose,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  names: Names;
  views: View[];
  blocks: Block[];
  onAdd: (block: Block) => void;
  onNewChart: (() => void) | null;
  onClose: () => void;
}>) {
  const { structure } = useConsole();
  const box = useRef<HTMLDivElement>(null);
  useModal(box, onClose, 'input');
  const [words, setWords] = useState('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [of, setOf] = useState('');
  const there = new Set(blocks.map(sameAs));
  const cards = useMemo(() => {
    const today = iso(new Date());
    return types
      .flatMap((type) => cardsOf(type, entries, today).map((s) => ({ ...s, type })))
      .sort((a, b) => b.worth - a.worth);
  }, [types, entries]);
  const say = (text: string) => text.toLowerCase().includes(words.trim().toLowerCase());
  const drawn = cards.filter(
    ({ card, type, kind: k }) =>
      (!kind || kind === k) &&
      (!of || of === type.id) &&
      say(`${cardName(card, type)} ${type.name}`),
  );
  const named: { block: Block; name: string; note: string }[] =
    (kind && kind !== 'view') || of
      ? []
      : [
          ...views.map((v) => ({
            block: { view: v.id, size: 'm' } as Block,
            name: v.name,
            note: KIND_NAME[v.kind](),
          })),
          ...OWN_BLOCKS.map((show) => ({
            block: { show, size: 'l' } as Block,
            name: OWN_NAME[show](),
            note: '',
          })),
        ].filter((x) => say(x.name));
  const add = (block: Block, name: string) =>
    there.has(sameAs(block)) ? (
      <span className="dash-there">
        <Icon name="i-check" />
        {m.dash_on_page()}
      </span>
    ) : (
      <button
        type="button"
        className="btn sm"
        aria-label={`${m.add()} : ${name}`}
        onClick={() => onAdd(block)}
      >
        <Icon name="i-plus" />
        {m.add()}
      </button>
    );
  return createPortal(
    <>
      <div className="scrim on" onClick={onClose} />
      <div
        className="modal on dash-cat"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dash-cat-title"
        ref={box}
      >
        <div className="dash-cat-h">
          <h3 id="dash-cat-title">{m.dash_add_card()}</h3>
          <button className="iconbtn" type="button" aria-label={m.close()} onClick={onClose}>
            <Icon name="i-x" />
          </button>
        </div>
        <div className="dash-cat-f">
          <input
            className="finp"
            value={words}
            placeholder={m.dash_search()}
            aria-label={m.dash_search()}
            onChange={(e) => setWords(e.target.value)}
          />
          {types.length > 1 ? (
            <select
              className="finp"
              value={of}
              aria-label={m.chart_type()}
              onChange={(e) => setOf(e.target.value)}
            >
              <option value="">{m.only_all({ count: types.length })}</option>
              <TypeOptions structure={structure} types={types} />
            </select>
          ) : null}
          <div className="seg" role="group" aria-label={m.dash_kinds()}>
            {(['', ...KINDS] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={kind === k ? 'on' : ''}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k ? KIND[k]() : m.dash_all()}
              </button>
            ))}
          </div>
        </div>
        <div className="dash-cat-b">
          {drawn.length + named.length ? null : <div className="empty">{m.dash_none_found()}</div>}
          <div className="dash-cat-g">
            {drawn.slice(0, MOST).map(({ card, type }) => (
              <article key={sameAs(card)} className="blk">
                <div className="blk-h">
                  <h2>{cardName(card, type)}</h2>
                  <span className="sp" />
                  {types.length > 1 ? <span className="n">{type.name}</span> : null}
                </div>
                {/* Only to be seen here: its marks are not to be touched. */}
                <div className="dash-cat-p" inert>
                  <CardBody
                    card={card as OwnCard}
                    type={types.find((t) => t.id === cardType(card))!}
                    types={types}
                    entries={entries}
                    names={names}
                    period={undefined}
                  />
                </div>
                <div className="dash-cat-a">{add(card, cardName(card, type))}</div>
              </article>
            ))}
          </div>
          {named.length ? (
            <ul className="dash-cat-v">
              {named.map(({ block, name, note }) => (
                <li key={sameAs(block)}>
                  <b>{name}</b>
                  <small className="muted">{note}</small>
                  {add(block, name)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {onNewChart ? (
          <button type="button" className="btn sm ghost" onClick={onNewChart}>
            <Icon name="i-chart" />
            {m.dash_new_chart()}
          </button>
        ) : null}
      </div>
    </>,
    document.body,
  );
}
