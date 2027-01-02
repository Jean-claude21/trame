import { AppError } from '@trame/platform';
import { drawnChange, drawnLines } from './drawn.ts';
import { settledOps } from './settle.ts';
import { wholeOps } from './whole.ts';
import { can } from '@trame/spaces';
import { readStructure } from '@trame/structure';
import { entriesNow, submitChange, listChanges, acceptChange, refuseChange } from '@trame/entries';
import { WRITE_OPS, STRUCTURE_OPS, WITH_STRUCTURE } from './domain-tools.ts';
import { lenientOps } from './lenient.ts';
import { withExamples, topicGap } from './topics.ts';
import { type Asked, spaceOf, readsType, writeRight, signed, toCheck } from './person.ts';
import { type ToolResult, fail, opName, withScreen, text, changeText, opLabel } from './answer.ts';
import { proposalGap, freshNote, impactLines, notesTogether, leftOpen } from './around.ts';
import { reaching, servicesProved } from './outside.ts';

/** Writes entries or structure: `remember` and `shape` are one path. */
export async function writeTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, name, args } = asked;
  const { db } = deps;
  const base = deps.publicUrl;
  const space = await spaceOf(db, account, args.space, person);
  const said = Array.isArray(args.ops) ? (args.ops as { op?: unknown }[]) : [];
  const known = said.length ? await readStructure(db, account, space.id) : null;
  const put = known ? lenientOps(known.types, said) : [...said];
  const whole = name === 'shape' && known ? wholeOps(known, withExamples(put)) : put;
  const ops = (
    known
      ? await settledOps(db, account, space.id, known, whole, (id) => readsType(person, known, id))
      : whole
  ) as { op?: unknown }[];
  if (name === 'remember' && typeof args.note === 'string' && args.note.trim()) {
    const capture = await readStructure(db, account, space.id).then((st) =>
      st.types.find((t) => t.id === space.captureTypeId),
    );
    if (!capture)
      return fail(
        'No collection receives quick notes in this space: the person chooses one in Settings › Space, or write the entry in a collection with ops.',
      );
    const textField =
      capture.fields.find((f) => f.kind === 'text' && f.long) ??
      capture.fields.find((f) => f.key === 'title')!;
    ops.push({
      op: 'entry.create',
      type: capture.id,
      values: { [textField.key]: args.note.trim() },
    } as never);
  }
  if (!ops.length) return fail('Nothing to write: give ops (or a note).');
  const allowed = name === 'remember' ? WRITE_OPS : [...STRUCTURE_OPS, ...WITH_STRUCTURE];
  const wrong =
    ops.find((o) => !allowed.includes(String(o?.op))) ??
    // Entries alone need no yes: they are written at once.
    (name === 'shape' && ops.every((o) => WITH_STRUCTURE.includes(String(o?.op)))
      ? ops[0]
      : undefined);
  if (wrong)
    return fail(
      `${String(wrong?.op)} is not a ${name} operation: ${
        name === 'remember'
          ? 'structure goes through shape'
          : 'entries alone go through remember, a routine alone through schedule'
      }.`,
    );
  // Confirming is a person checking what was read or deduced: a program never does, nor an
  // assistant whose writes are to verify.
  if ((person.key || person.verify) && ops.some((o) => o?.op === 'entry.confirm'))
    return fail(`${person.client} may not confirm values: the person checks them in Trame.`);
  if (name === 'remember') {
    const structure = await readStructure(db, account, space.id);
    const right = await writeRight(
      db,
      account,
      person,
      structure,
      ops as Record<string, unknown>[],
    );
    if (right !== 'edit')
      return fail(
        `${person.client} ${right === 'read' ? 'may only read there' : 'may not write there'}. The person can change this in Settings › Access.`,
      );
  }
  const gap =
    name === 'shape' &&
    proposalGap(
      ops as Record<string, unknown>[],
      args,
      typeof args.kept === 'string' && /^[0-9a-f-]{36}$/.test(args.kept)
        ? (await entriesNow(db, account, space.id, [args.kept])).length > 0
        : false,
      await freshNote(db, account, space, person.own),
      person.own,
    );
  const plain = name === 'shape' && known && topicGap(ops as Record<string, unknown>[], known, args.large === true); // prettier-ignore
  // Said together: one at a time, the assistant gave up before the last one (spec 125).
  if (gap || plain) return fail([gap, plain].filter(Boolean).join('\n'));
  if (name === 'shape')
    for (const op of ops as Record<string, unknown>[])
      if (op.op === 'routine.create') op.routine = await reaching(db, account, op.routine, true);
  const proved = await servicesProved(deps, account, person, space.id, ops);
  if (proved.refused) return proved.refused;
  const change = await submitChange(
    db,
    account,
    space.id,
    {
      ...signed(person),
      said: typeof args.said === 'string' ? args.said.slice(0, 2000) : '',
      // Every structure change waits for a person's OK (D-012).
      propose: name === 'shape',
      ops: person.verify ? ops.map((o) => toCheck(o, person.client)) : ops,
    },
    { unit: person.unit },
  ).catch((error: unknown) => {
    // The list was put in order: what is refused is told by its name, not by a place.
    if (name !== 'shape' || !(error instanceof AppError)) throw error;
    const { op, path } = error.details ?? {};
    const deep = /^ops\.(\d+)(?:\.(.*))?$/.exec(String(path));
    const at = typeof op === 'number' ? op : deep ? Number(deep[1]) : undefined;
    if (at === undefined) throw error;
    throw new AppError(error.code, error.status, {
      ...error.details,
      op: opName(ops[at]),
      ...(deep ? { path: deep[2] ?? '' } : {}),
    });
  });
  // What it would make, drawn from the Change itself: never from what the assistant believes.
  const drawn = name === 'shape' && known ? drawnChange(known, change.ops) : null;
  if (name === 'shape')
    return withScreen(
      text([
        ...changeText(change, `${base}/s/${space.id}`),
        ...(drawn
          ? ['What it makes, to show the person before they decide:', ...drawnLines(drawn)]
          : []),
        ...(drawn &&
        change.state === 'proposed' &&
        !change.ops.some((op) => op.op.startsWith('entry.'))
          ? [
              'It files nothing yet. If what the person just gave (words, a document) should go there, refuse this one now (decide), keep their words with remember {note}, and propose it again whole: the structure, that note moved in it, and the reminders of its dates.',
            ]
          : []),
      ]),
      {
        screen: 'show',
        kind: 'structure',
        state: change.state,
        change: change.id,
        space: space.id,
        link: `${base}/s/${space.id}`,
        canDecide: can(space.role, 'apply') && !person.key,
        ...(drawn ? { drawn } : {}),
      },
    );
  return withScreen(
    text([
      ...changeText(change, `${base}/s/${space.id}`),
      ...(await impactLines(db, account, space, person, change)),
      ...(await notesTogether(db, account, space, person, change)),
      ...(await leftOpen(db, account, space, person, change)),
      // Said where the correction is made: told only at the start, it was announced and not done.
      !person.key &&
        person.via !== 'routine' &&
        change.ops.some((op) => op.op === 'entry.update' || op.op === 'entry.move') &&
        'If their words correct how you filed it, or say how they always want it, call habit {learn} now, before you answer.',
    ]),
    {
      state: change.state,
      ids: change.effects.flatMap((e) => (e.kind === 'entry.created' ? [e.id] : [])),
    },
  );
}

/** What waits for the person’s yes. */
export async function decideTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, args } = asked;
  const { db } = deps;
  const space = await spaceOf(db, account, args.space, person);
  if (typeof args.change !== 'string') {
    const waiting = await listChanges(db, account, space.id, { state: 'proposed', limit: 50 });
    return withScreen(
      text([
        `${waiting.length} change(s) waiting in ${space.name}:`,
        ...waiting.map(
          (w) =>
            `- change ${w.id} by ${w.access ?? (w.actor || 'deleted account')}: ${w.ops
              .map((o) => o.op)
              .join(', ')}${w.said ? ` — “${w.said}”` : ''}`,
        ),
      ]),
      {
        screen: 'decide',
        space: { id: space.id, name: space.name },
        canDecide: person.access === 'edit' && (space.role === 'edit' || space.role === 'owner'),
        changes: waiting.map((w) => ({
          id: w.id,
          who: w.access ?? (w.actor || ''),
          said: w.said,
          ops: w.ops.map((o) => ({ op: o.op, label: opLabel(o as Record<string, unknown>) })),
        })),
      },
    );
  }
  if (args.answer !== 'accept' && args.answer !== 'refuse')
    return fail('answer is accept or refuse, and only with the person’s own words.');
  const done =
    args.answer === 'accept'
      ? await acceptChange(db, account, space.id, args.change)
      : await refuseChange(db, account, space.id, args.change);
  return withScreen(
    text([
      `Change ${done.id}: ${done.state}.`,
      ...(await impactLines(db, account, space, person, done)),
    ]),
    { state: done.state },
  );
}
