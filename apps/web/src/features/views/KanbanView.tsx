import { useState, type DragEvent, type ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { stageOf, type Names, type TableSettings } from '@trame/contracts';
import {
  canAddIn,
  canPropose,
  isLocked,
  type Entry,
  type Field,
  type Type,
} from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { CardFields, Cover, useCover } from '@/features/fields/index.ts';
import { titleOf } from '@/shared/words/format.ts';
import { cardFields, omit } from '@/shared/words/table.ts';
import { Mark, wornByType } from '@/shared/words/looks.tsx';
import * as m from '@/paraglide/messages.js';

type Choice = Extract<Field, { kind: 'choice' }>;
const DRAGGED = 'text/x-trame-card';

/** One collection in columns, one per stage; entries outside the options come first. */
function Board({
  type,
  stage,
  entries,
  settings,
  names,
}: Readonly<{
  type: Type;
  stage: Choice;
  entries: Entry[];
  settings: TableSettings | undefined;
  names: Names;
}>) {
  const { space, submit } = useConsole();
  const navigate = useNavigate();
  const [over, setOver] = useState<string | null>(null);
  const writes = canPropose(space.role) && !isLocked(stage);
  const none = entries.filter((e) => !stage.options.includes(e.values[stage.key] as string));
  const fields = cardFields('kanban', type, settings);
  const cover = useCover();
  const columns = [
    ...(none.length ? [{ key: '', label: m.stage_none(), list: none }] : []),
    ...stage.options.map((o) => ({
      key: o,
      label: o,
      list: entries.filter((e) => e.values[stage.key] === o),
    })),
  ];
  /** A card dropped in a column takes that stage: one field, one Change. */
  async function drop(event: DragEvent, to: string) {
    event.preventDefault();
    setOver(null);
    const entry = entries.find((e) => e.id === event.dataTransfer.getData(DRAGGED));
    if (!entry || (entry.values[stage.key] ?? '') === to) return;
    await submit(
      { ops: [{ op: 'entry.update', entry: entry.id, values: { [stage.key]: to || null } }] },
      m.card_moved({ title: titleOf(entry), stage: to || m.stage_none() }),
    );
  }
  return (
    <div className="kb">
      {columns.map((col) => (
        <div
          className={`kcol${over === col.key ? ' over' : ''}`}
          key={col.key || '-'}
          onDragOver={(e) => {
            if (!writes || !e.dataTransfer.types.includes(DRAGGED)) return;
            e.preventDefault();
            setOver(col.key);
          }}
          onDragLeave={(e) =>
            e.currentTarget.contains(e.relatedTarget as Node | null) || setOver(null)
          }
          onDrop={(e) => void drop(e, col.key)}
        >
          <h4>
            {col.label}
            <span>{col.list.length}</span>
          </h4>
          {col.list.map((entry) => (
            <button
              className="kc"
              data-entry={entry.id}
              type="button"
              key={entry.id}
              draggable={writes}
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAGGED, entry.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() =>
                void navigate({
                  to: '.',
                  search: (p: Record<string, unknown>) => ({ ...p, e: entry.id, add: undefined }),
                })
              }
            >
              {settings?.cover ? (
                <Cover picture={cover(type.fields, entry, settings.cover)} />
              ) : null}
              <b>{titleOf(entry)}</b>
              <CardFields fields={fields} entry={entry} names={names} bare={!settings?.columns} />
            </button>
          ))}
          {col.key && canAddIn(space, type.id) ? (
            <Link
              className="kadd"
              to="."
              search={(p: Record<string, unknown>) => ({
                ...p,
                add: type.id,
                at: `${stage.key}=${col.key}`,
                e: undefined,
              })}
            >
              <Icon name="i-plus" />
              {m.add()}
            </Link>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * Columns by stage (spec 034): each collection with a single choice has its board, under its name
 * when there are several, and follows the choice picked here.
 */
export function KanbanView({
  types,
  entries,
  tables,
  names,
  tools,
  onSettings,
}: Readonly<{
  types: Type[];
  entries: Entry[];
  tables: Record<string, TableSettings>;
  names: Names;
  tools: (type: Type) => ReactNode;
  onSettings: (type: string, next: TableSettings) => void;
}>) {
  const { structure } = useConsole();
  const boards = types.flatMap((type) => {
    const stage = stageOf(type.fields, tables[type.id]?.stage) as Choice | null;
    return stage ? [{ type, stage }] : [];
  });
  return (
    <>
      {boards.map(({ type, stage }) => {
        const mine = entries.filter((e) => e.typeId === type.id);
        const choices = type.fields.filter((f) => f.kind === 'choice' && !f.multiple);
        return (
          <section key={type.id} className="type-block">
            {boards.length > 1 ? (
              <div className="sec-h">
                <Mark worn={wornByType(structure, type)} size="small" />
                <h3>{type.name}</h3>
              </div>
            ) : null}
            {types.length > 1 ? tools(type) : null}
            {choices.length > 1 ? (
              <label className="kby">
                {m.stages_by()}
                <select
                  className="finp sm"
                  value={stage.key}
                  onChange={(e) =>
                    onSettings(type.id, {
                      ...omit(tables[type.id] ?? {}, 'stage'),
                      stage: e.target.value,
                    })
                  }
                >
                  {choices.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Board
              type={type}
              stage={stage}
              entries={mine}
              settings={tables[type.id]}
              names={names}
            />
            <p className="kfoot">{m.entries_count({ count: mine.length })}</p>
          </section>
        );
      })}
    </>
  );
}
