import type { Change, FileItem, Structure } from '@/shared/data/shapes.ts';
import type { RoutineWhat } from '@/shared/data/routineShapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { euros } from '@/shared/words/credit.ts';
import { actionTitle, fieldWords } from './house.ts';
import { opName } from '@/features/views/index.ts';
import { inputLines, toolName, useTools, type Tool } from '@/shared/data/tools.ts';
import * as m from '@/paraglide/messages.js';

type ServiceWhat = Extract<RoutineWhat, { kind: 'bring' | 'act' }>;
export const isService = (what: RoutineWhat): what is ServiceWhat =>
  what.kind === 'bring' || what.kind === 'act';

const TOKEN = /\{file:([0-9a-f-]{36}):(content|name|type)\}/g;
/** What is sent, each file said by its name and once. */
function readable(input: unknown, files: FileItem[]): unknown {
  if (typeof input === 'string')
    return input.replace(TOKEN, (_, id: string, part: string) =>
      part === 'type' ? '' : (files.find((f) => f.id === id)?.name ?? m.file_missing_name()),
    );
  if (Array.isArray(input)) {
    const all = input.map((v) => readable(v, files));
    return all.every((v) => typeof v === 'string') ? all.join(', ') : all;
  }
  if (input && typeof input === 'object') {
    const all = Object.entries(input).map(([k, v]) => [k, readable(v, files)] as const);
    // A file sent as « its bytes, its name, its type » is read as its name alone.
    if (Object.values(input).some((v) => typeof v === 'string' && /^\{file:.*:content\}$/.test(v)))
      return all.find(([, v]) => v)?.[1];
    return Object.fromEntries(all);
  }
  return input;
}

/** What a service is asked, word for word: read before saying yes, and any time after. */
export function ServiceWork({
  what,
  open = false,
}: Readonly<{ what: ServiceWhat; open?: boolean }>) {
  const { structure, files } = useConsole();
  const tools = useTools();
  const tool = tools?.tools.find((t) => t.id === what.tool);
  return (
    <details className="tw" open={open}>
      <summary>{m.work_see()}</summary>
      <dl>
        <div>
          <dt>{m.setup_service()}</dt>
          <dd>{serviceSaid(what, tool)}</dd>
        </div>
        {inputLines(readable(what.input, files) as Record<string, unknown>).map(
          ({ key, value }) => (
            <div key={key}>
              <dt>{fieldWords(tool, what.action, key)?.name() ?? key}</dt>
              <dd>{value}</dd>
            </div>
          ),
        )}
        <Then what={what} structure={structure} />
        {what.monthly ? (
          <div>
            <dt>{m.cost_limit()}</dt>
            <dd>{euros(what.monthly * 1e6)}</dd>
          </div>
        ) : null}
      </dl>
    </details>
  );
}

const serviceSaid = (what: ServiceWhat, tool: Tool | undefined) =>
  `${tool ? toolName(tool) : m.work_a_service()} · ${actionTitle(
    tool,
    tool?.actions.find((a) => a.name === what.action) ?? { name: what.action, title: what.action },
  )}`;

/** Where it goes, or what changes after. */
function Then({ what, structure }: Readonly<{ what: ServiceWhat; structure: Structure }>) {
  if (what.kind === 'act') {
    if (!what.after) return null;
    const label = (key: string) =>
      structure.types.flatMap((t) => t.fields).find((f) => f.key === key)?.label ?? key;
    const said = Object.entries(what.after.values)
      .map(([k, v]) => `${label(k)} : ${typeof v === 'string' ? v : JSON.stringify(v)}`)
      .join(', ');
    return (
      <div>
        <dt>{m.setup_after()}</dt>
        <dd>{said}</dd>
      </div>
    );
  }
  const type = structure.types.find((t) => t.id === what.type);
  const label = (key: string) => type?.fields.find((f) => f.key === key)?.label ?? key;
  return (
    <>
      <div>
        <dt>{m.setup_where()}</dt>
        <dd>
          {type?.name ?? m.setup_notes()}
          {' · '}
          {Object.entries(what.map)
            .map(([key, path]) => `${label(key)} ← ${path}`)
            .join(', ')}
        </dd>
      </div>
      {what.follow?.length ? (
        <div>
          <dt>{m.setup_follow()}</dt>
          <dd>{what.follow.map(label).join(', ')}</dd>
        </div>
      ) : null}
      {what.tell ? (
        <div>
          <dt>{m.setup_tell()}</dt>
          <dd>
            {[
              label(what.tell.field),
              opName(
                type?.fields.find((f) => f.key === what.tell?.field)?.kind ?? 'text',
                what.tell.op,
              ),
              [what.tell.value ?? ''].flat().join(', '),
            ].join(' ')}
          </dd>
        </div>
      ) : null}
    </>
  );
}

/** What a proposal would have services do by themselves. */
export function ServicesAsked({ change }: Readonly<{ change: Change }>) {
  const asked = change.ops.flatMap((op) =>
    op.op === 'routine.create' && isService(op.routine.what)
      ? [op.routine.what]
      : op.op === 'routine.update' && op.values.what && isService(op.values.what)
        ? [op.values.what]
        : [],
  );
  return asked.map((what, i) => <ServiceWork key={i} what={what} open={what.kind === 'act'} />);
}
