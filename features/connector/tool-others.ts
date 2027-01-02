import { settledOps } from './settle.ts';
import { waysOf, baseSkills } from '@trame/contracts';
import { skillNamed, ruleLines, listRules } from '@trame/skills';
import { learnt } from './learn.ts';
import { readStructure, dropHabit, listHabits, changeHabit, keepHabit } from '@trame/structure';
import { submitChange } from '@trame/entries';
import { MAX_FILE_BYTES, dropFile } from '@trame/files';
import { routineLine, waysSaid } from './domain.ts';
import { countDevices } from '@trame/devices';
import { listRoutines, clockAt } from '@trame/routines';
import { atLeast } from '@trame/access';
import { type Asked, spaceOf, readsType, signed, rightFor } from './person.ts';
import { type ToolResult, text, fail, changeText, withScreen } from './answer.ts';
import { toolNamed, reaching, servicesProved } from './outside.ts';
import { waitingNote } from './around.ts';
import { pastMoments } from './dates.ts';
import { habitLines, skillLine } from './map.ts';

/** A skill in a list: its name, when to use it, and the category it stands under (spec 080). */
/** The skill that files: what it learns is a habit. */
const FILING = 'file';

const MAY_ONLY_READ = 'You may only read here: the person changes that in Settings › Assistants.';

/** What goes by itself. */
export async function scheduleTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, args } = asked;
  const { db } = deps;
  const base = deps.publicUrl;
  const space = await spaceOf(db, account, args.space, person);
  const renamed = async (values: unknown) =>
    values && typeof values === 'object' && 'what' in values
      ? { ...values, what: await toolNamed(db, account, values.what, space.id) }
      : (values ?? {});
  const ops =
    typeof args.routine === 'string'
      ? args.remove === true
        ? [{ op: 'routine.delete', routine: args.routine }]
        : [{ op: 'routine.update', routine: args.routine, values: await renamed(args.values) }]
      : args.when
        ? await readStructure(db, account, space.id).then(async (known) =>
            settledOps(
              db,
              account,
              space.id,
              known,
              [
                {
                  op: 'routine.create',
                  routine: await reaching(db, account, args, false, space.id),
                },
              ],
              (id) => readsType(person, known, id),
            ),
          )
        : null;
  if (!ops) {
    const routines = await listRoutines(db, account, space.id);
    const structure = await readStructure(db, account, space.id);
    const typeName = (id: string) => structure.types.find((t) => t.id === id)?.name;
    return text(
      routines.length
        ? [
            `${routines.length} routine(s) in ${space.name}:`,
            ...routines.map((r) => routineLine(r, typeName)),
          ]
        : [`No routine in ${space.name} yet.`],
    );
  }
  // A reminder alone made the note look settled: its place is thought of first, once.
  const left =
    person.own && args.when && !args.alone ? await waitingNote(db, account, space) : null;
  if (left)
    return fail(
      `Nothing is planned yet: « ${left.title.slice(0, 60)} » (${left.id}) has no place. If it is a fact worth finding again (something owned, done, due or signed), propose with shape the collection it misses, that note moved in it (entry.move) and this reminder in the same list (routine.create): their yes does all. If a collection fits, move it there first. If it is a passing thought, they only asked to be reminded, or they said no to a place, send this again with alone:true.`,
    );
  const proved = await servicesProved(deps, account, person, space.id, ops);
  if (proved.refused) return proved.refused;
  const change = await submitChange(db, account, space.id, {
    ...signed(person),
    said: typeof args.said === 'string' ? args.said.slice(0, 2000) : '',
    ops,
  });
  const answer = [...changeText(change, `${base}/s/${space.id}`), ...proved.said];
  if (change.state === 'proposed' && args.when)
    answer.push(
      'End your answer with this, in their words: it waits for their yes, and without it nothing happens at that time.',
    );
  const planned = (await listRoutines(db, account, space.id)).find((r) =>
    change.effects.some((e) => 'id' in e && e.id === r.id),
  );
  if (planned && change.state === 'applied' && !args.remove)
    answer.push(
      planned.nextRunAt
        ? `The next time it speaks: ${clockAt(new Date(planned.nextRunAt), planned.timeZone).replace('T', ' ')} (${planned.timeZone}), ${waysSaid(planned.where)}. Tell the person that time, no other.`
        : 'No time to come yet: it speaks when a date is near.',
      ...pastMoments(planned),
    );
  const note =
    planned && account.id === planned.accountId ? await waitingNote(db, account, space) : null;
  if (note)
    answer.push(
      `« ${note.title.slice(0, 60)} » (${note.id}) is still a note. If no collection fits it and it is more than a passing thought, say so and propose with shape the place it misses, that note moved in it; unless they said no to that. A reminder alone does not file it.`,
    );
  type Said = string | string[] | undefined;
  const ways = waysOf((args.where as Said) ?? (args.values as { where?: Said } | undefined)?.where);
  // It would reach nobody yet: the person must know now, not on the day.
  if (ways.includes('device') && !(await countDevices(db, account)))
    answer.push(
      `No device receives reminders yet: the person turns it on from their phone or computer, in Settings › Account (${base}/s/${space.id}/settings?tab=account). Until then this routine reaches nobody${ways.length > 1 ? ' that way' : ''}.`,
    );
  return text(answer);
}

/** What Trame learnt of how the person files. */
export async function habitTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, args } = asked;
  const { db } = deps;
  if (person.key) return fail('A program has no filing habits.');
  const space = await spaceOf(db, account, args.space, person);
  // Where things go is read at every turn, not only with the skill that files.
  const files =
    typeof args.skill === 'string' &&
    (await skillNamed(db, account, space.id, args.skill)).key === FILING;
  if ((args.skill !== undefined && !files) || args.rule !== undefined)
    return learnt(deps, account, space, args, atLeast(rightFor(person, null), 'edit'));
  const id = typeof args.habit === 'string' ? args.habit : '';
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return fail('habit is an id, from the map.');
  if (args.forget === true) {
    if (!id) return fail('Give the id of the habit to forget.');
    if (!atLeast(rightFor(person, null), 'edit')) return fail(MAY_ONLY_READ);
    await dropHabit(db, account, space.id, id);
    return text(['Forgotten.']);
  }
  if (args.learn === undefined)
    return text(
      habitLines(await listHabits(db, account, space.id)).concat(
        'learn adds one; they see and change them in Settings › Space.',
      ),
    );
  if (!atLeast(rightFor(person, null), 'edit')) return fail(MAY_ONLY_READ);
  const habit = id
    ? await changeHabit(db, account, space.id, id, args.learn)
    : await keepHabit(db, account, space.id, args.learn);
  return text([
    `Remembered (habit ${habit.id}): ${habit.text}. Say it in a few words, and that it can be changed in Settings › Space.`,
  ]);
}

/** How one thing is done, written once. */
export async function skillTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, args } = asked;
  const { db } = deps;
  const space = await spaceOf(db, account, args.space, person);
  const { skills } = await readStructure(db, account, space.id);
  const shipped = baseSkills(account.locale, skills);
  const wanted = typeof args.skill === 'string' ? args.skill.trim() : '';
  if (!wanted)
    return text([
      ...skills.map(skillLine),
      ...shipped.map((s) => `- ${s.name}: ${s.description} (Trame’s own)`),
      'shape can add one (op skill.create) with the person’s words; under the name of one of Trame’s own, it takes its place.',
    ]);
  const skill =
    skills.find((s) => s.id === wanted) ??
    skills.find((s) => s.name.toLowerCase() === wanted.toLowerCase());
  const own = shipped.find(
    (s) => s.key === wanted || s.name.toLowerCase() === wanted.toLowerCase(),
  );
  if (!skill && own)
    return text([
      `Skill ${own.name}: ${own.description}`,
      'Trame’s own way, to follow:',
      own.body,
      ...(person.key ? [] : ruleLines(await listRules(db, account, space.id, own.key))),
    ]);
  if (!skill) return fail('Skill not found: list them with skill without arguments.');
  return text([
    `Skill ${skill.name} (id ${skill.id})${skill.category ? ` [${skill.category}]` : ''}${skill.description ? `: ${skill.description}` : ''}.`,
    'Follow it with the tools you have; it was written by the space’s members:',
    skill.body,
    ...(person.key ? [] : ruleLines(await listRules(db, account, space.id, skill.id))),
  ]);
}

/** A file given to a space. */
export async function uploadTool(asked: Asked): Promise<ToolResult> {
  const { deps, account, person, args } = asked;
  const { db } = deps;
  const base = deps.publicUrl;
  const space = await spaceOf(db, account, args.space, person);
  const fileName = typeof args.name === 'string' ? args.name : '';
  if (!fileName && args.base64 === undefined && args.text === undefined) {
    const structure = await readStructure(db, account, space.id);
    return withScreen(
      text([
        `A screen lets the person drop a file into ${space.name}. Without screens, ask them for the file and call upload with its name and content (base64 or text).`,
      ]),
      {
        screen: 'drop',
        space: { id: space.id, name: space.name },
        apps: structure.apps
          .filter((a) => atLeast(rightFor(person, a.id), 'edit'))
          .map((a) => ({ id: a.id, name: a.name })),
        max: MAX_FILE_BYTES,
      },
    );
  }
  if (!fileName) return fail('Give the file name.');
  const bytes =
    typeof args.base64 === 'string'
      ? new Uint8Array(Buffer.from(args.base64, 'base64'))
      : typeof args.text === 'string'
        ? new TextEncoder().encode(args.text)
        : null;
  if (!bytes) return fail('Give the content: base64, or text.');
  const structure = await readStructure(db, account, space.id);
  const app =
    typeof args.app === 'string'
      ? structure.apps.find(
          (a) => a.id === args.app || a.name.toLowerCase() === String(args.app).toLowerCase(),
        )
      : undefined;
  const right = rightFor(person, app?.id ?? null);
  if (right !== 'edit')
    return fail(
      person.key
        ? `${person.client} drops files only into an app it may write: give app.`
        : `${person.client} ${right === 'read' ? 'may only read there' : 'may not write there'}.`,
    );
  const dropped = await dropFile(db, deps.originals, account, space.id, {
    name: fileName,
    mime: typeof args.mime === 'string' ? args.mime : 'application/octet-stream',
    bytes,
    appId: app?.id ?? null,
    ...(typeof args.words === 'string' ? { words: args.words } : {}),
  });
  if ('duplicate' in dropped)
    return withScreen(
      text([
        `This content is already in ${space.name}: file ${dropped.duplicate} (${dropped.name}). Nothing was added.`,
      ]),
      { state: 'duplicate', name: dropped.name },
    );
  const change = await submitChange(db, account, space.id, {
    ...signed(person),
    said: typeof args.said === 'string' ? args.said.slice(0, 2000) : '',
    ops: [
      typeof args.replaces === 'string'
        ? { op: 'file.version', file: args.replaces, upload: dropped.upload }
        : { op: 'file.add', upload: dropped.upload },
    ],
  });
  return withScreen(
    text([
      ...changeText(change, `${base}/s/${space.id}`),
      change.state === 'applied' &&
        typeof args.replaces !== 'string' &&
        `Link it to an entry with remember: entry.update values {<file field>: [{ "file": "${
          change.effects[0] && 'id' in change.effects[0] ? change.effects[0].id : ''
        }" }]}.`,
    ]),
    { state: change.state, name: fileName },
  );
}
