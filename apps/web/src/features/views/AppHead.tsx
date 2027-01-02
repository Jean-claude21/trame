import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { canPropose, canShape, type Type, type View } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { HolderLink, type Holder } from '@/shared/words/holders.tsx';
import { KIND_ICON } from '@/shared/words/kinds.ts';
import { TopicLook } from './TopicLook.tsx';
import { TypeOptions } from '@/shared/ui/TypeOptions.tsx';
import { ShareButton } from '@/features/shares/index.ts';
import * as m from '@/paraglide/messages.js';

/** Where a view puts its own tools, at the end of the tabs (spec 120). */
export const VIEW_TOOLS = 'view-tools';

/**
 * The top of a topic (spec 117): its name and its one main action, then its views. Everything else
 * that can be done to it waits behind « ⋯ », in words, on a computer as on a phone.
 */
export function AppHead({
  holder,
  types,
  tabs,
  tab,
  view,
  picked,
  onPicked,
  filter,
  picking,
  addTo,
  counts,
  say,
}: Readonly<{
  /** Where the topic stands, in one sentence. */
  say?: ReactNode;
  /** How many entries each list holds. */
  counts: Record<string, number>;
  holder: Holder;
  /** The lists on screen, out of those the holder has. */
  types: Type[];
  tabs: View[];
  tab: View;
  /** The open tab as it is kept: without an id, it is not saved. */
  view: View;
  /** The one list chosen among several. */
  picked: string | undefined;
  onPicked: (type: string | undefined) => void;
  /** Absent where nothing can be filtered. */
  filter: { open: boolean; toggle: () => void } | undefined;
  /** Choosing several entries, on a phone. */
  picking: { on: boolean; set: (on: boolean) => void } | undefined;
  /** The list « Ajouter » writes in. */
  addTo: string | undefined;
}>) {
  const { space, structure } = useConsole();
  const [more, setMore] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  // When the tabs overflow, the chosen one is scrolled into sight.
  useEffect(() => {
    tabsRef.current
      ?.querySelector('.vt.on')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab.id]);
  // Each list already has its own tab: a second row of the same names would say nothing more.
  // What only details another list is read there (spec 140).
  const details = (t: Type) => t.fields.some((f) => f.kind === 'link' && f.parts);
  const tabbed = holder.types
    .filter((t) => !details(t))
    .every((t) => tabs.some((v) => v.filter.types?.length === 1 && v.filter.types[0] === t.id));
  const lists = (place: string) =>
    holder.types.length > 1 ? (
      <select
        className={`finp sm only-pick ${place}`}
        aria-label={m.only_label()}
        value={picked ?? ''}
        onChange={(e) => onPicked(e.target.value || undefined)}
      >
        <option value="">{m.only_all({ count: holder.types.length })}</option>
        <TypeOptions structure={structure} types={holder.types} />
      </select>
    ) : null;
  const filterButton = (place: string) =>
    filter ? (
      <button
        className={`btn sm ghost ${place}${filter.open ? ' open' : ''}`}
        type="button"
        aria-label={m.filter()}
        aria-expanded={filter.open}
        title={m.filter()}
        onClick={filter.toggle}
      >
        <Icon name="i-filter" />
        <span className="hm-l">{m.filter()}</span>
      </button>
    ) : null;
  return (
    <div className="apph">
      <div className="apt">
        <TopicLook holder={holder} />
        <div>
          <h1>{holder.name}</h1>
          {say}
          {holder.types.length > 1 && !holder.whole && !tabbed ? (
            <p className="lists" role="group" aria-label={m.only_label()}>
              <button type="button" aria-pressed={!picked} onClick={() => onPicked(undefined)}>
                {m.topic_lists({ count: holder.types.length })}
              </button>
              {holder.types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={picked === t.id}
                  onClick={() => onPicked(picked === t.id ? undefined : t.id)}
                >
                  {t.name} <span className="num">{counts[t.id] ?? 0}</span>
                </button>
              ))}
            </p>
          ) : null}
        </div>
      </div>
      <div className="sp" />
      {filterButton('dk-only')}
      <button
        ref={moreRef}
        className="iconbtn soft"
        type="button"
        aria-haspopup="true"
        aria-expanded={more}
        aria-label={m.more_tools()}
        title={m.more_tools()}
        onClick={() => setMore(!more)}
        onKeyDown={(e) => e.key === 'Escape' && setMore(false)}
      >
        <Icon name="i-more" />
      </button>
      {more ? <div className="drop-catch" onClick={() => setMore(false)} /> : null}
      <div
        className={`apph-more${more ? ' on' : ''}`}
        // Each tool closes it; picking in the list of lists does too, once picked.
        onClick={(e) => (e.target as HTMLElement).closest('a,button') && setMore(false)}
        onChange={() => setMore(false)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          setMore(false);
          moreRef.current?.focus();
        }}
      >
        {view.id && canShape(space) ? (
          <Link
            className="btn sm ghost"
            to="."
            search={(p: Record<string, unknown>) => ({
              ...p,
              add: `view:${view.id}`,
              e: undefined,
            })}
          >
            <Icon name="i-pen" />
            {m.view_edit({ name: view.name })}
          </Link>
        ) : null}
        {types.length && canPropose(space.role) && !space.shared ? (
          <Link
            className="btn sm ghost"
            to="."
            search={(p: Record<string, unknown>) => ({ ...p, add: 'view', e: undefined })}
          >
            <Icon name="i-plus" />
            {m.view_new()}
          </Link>
        ) : null}
        {lists(tabbed ? '' : 'ph-only')}
        {filterButton('ph-only')}
        {space.role === 'owner' && (view.id || !holder.whole) ? (
          <ShareButton holder={holder} view={view} />
        ) : null}
        {holder.whole || space.shared ? null : (
          <HolderLink className="btn sm ghost" space={space.id} holder={holder} structure>
            <Icon name="i-layers" />
            {m.structure()}
          </HolderLink>
        )}
        {space.shared ? null : (
          <Link
            className="btn sm ghost"
            to="."
            search={(p: Record<string, unknown>) => ({
              ...p,
              add: holder.whole ? 'export' : `export:${holder.id}`,
              e: undefined,
            })}
          >
            <Icon name="i-file" />
            {m.table_export()}
          </Link>
        )}
        {picking ? (
          <button
            className="btn sm ghost ph-only"
            type="button"
            aria-pressed={picking.on}
            onClick={() => picking.set(!picking.on)}
          >
            <Icon name="i-check" />
            {picking.on ? m.pick_end() : m.pick_several()}
          </button>
        ) : null}
      </div>
      {addTo ? (
        <Link
          className="btn pri"
          to="."
          search={(p: Record<string, unknown>) => ({ ...p, add: addTo, e: undefined })}
          aria-label={m.add()}
        >
          <Icon name="i-plus" />
          <span className="hm-l">{m.add()}</span>
        </Link>
      ) : null}
      <div className="vrow">
        <div className="vts" ref={tabsRef} role="tablist" aria-label={m.views_label()}>
          {tabs.map((v) => (
            <Link
              key={v.id || 'table'}
              role="tab"
              aria-selected={v === tab}
              className={`vt${v === tab ? ' on' : ''}`}
              to="."
              search={(p: Record<string, unknown>) => ({
                ...p,
                v: v.id || undefined,
                add: undefined,
                set: undefined,
              })}
            >
              <Icon name={KIND_ICON[v.kind]} />
              {v.name}
            </Link>
          ))}
        </div>
        {holder.whole ? lists('dk-only') : null}
        <div id={VIEW_TOOLS} className="vtools" />
      </div>
    </div>
  );
}
