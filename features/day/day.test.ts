import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  dayLists,
  figureOf,
  freeMinutes,
  readDay,
  type DayEntry,
  type DayField,
  type DayType,
} from '@trame/contracts';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import { createDatabase, PLATFORM_MIGRATIONS, runMigrations, type Database } from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { FILES_MIGRATIONS } from '@trame/files';
import { ENTRIES_MIGRATIONS, listEntries, submitChange, undoChange } from '@trame/entries';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { answerMeaning, UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { heldHands, movedTo, setAt } from './domain.ts';
import { answerThing, DAY_MIGRATIONS, dayHands, myDay, startDay, type DayDeps } from './index.ts';

const TODAY = '2027-01-15';
const field = (key: string, kind: string, more: Partial<DayField> = {}): DayField => ({
  key,
  label: key,
  kind,
  ...more,
});
const title = field('title', 'text');
const euros = (n: number) => ({ amount: String(n), currency: 'EUR' });

describe('the reading of a day (spec 106)', () => {
  const aims: DayType = { id: 'g', spaceId: 's', name: 'Aims', roles: ['aimed'], fields: [title, field('by', 'date', { deadline: true })] }; // prettier-ignore
  const doable: DayType = { id: 't', spaceId: 's', name: 'To do', fields: [title, field('by', 'date', { deadline: true }), field('done', 'checkbox'), field('aim', 'link', { target: 'g' }), field('who', 'person')] }; // prettier-ignore
  const thing = (id: string, values: Record<string, unknown>): DayEntry => ({ id, typeId: 't', values: { title: id, ...values } }); // prettier-ignore
  const read = (entries: DayEntry[], more = {}) =>
    readDay({ types: [aims, doable], entries, me: 'me', today: TODAY, free: null, ...more });

  it('G3: three at most, each with its reason, always in the same order', () => {
    const entries = [
      thing('far', { by: '2027-03-01' }),
      thing('loose', {}),
      thing('late', { by: '2027-01-12' }),
      thing('now', { by: '2027-01-15' }),
      thing('old', { by: '2026-10-01' }),
      thing('soon', { by: '2027-01-17' }),
      thing('step', { aim: 'run' }),
      { id: 'run', typeId: 'g', values: { title: 'Run', by: '2027-02-01' } },
    ];
    const day = read(entries);
    expect(day.priorities.map((t) => [t.id, t.reasons.map((r) => r.code)])).toEqual([
      ['now', ['today']],
      ['late', ['late']],
      ['soon', ['soon']],
    ]);
    expect(read([...entries].reverse())).toEqual(day);
    expect(day.later.map((t) => t.id)).toEqual(['old', 'far']);
    expect(day.someday.map((t) => t.id)).toEqual(['loose', 'step']);
    // Little time: fewer.
    expect(read(entries, { free: 45 }).priorities.map((t) => t.id)).toEqual(['now']);
    // A quiet day: the next step of a aim.
    expect(read([entries[6]!, entries[7]!, entries[1]!]).priorities.map((t) => t.id)).toEqual(['step']); // prettier-ignore
  });

  it('G4, G8: what is another’s is not mine; put off three times is said', () => {
    const mine = thing('mine', { by: TODAY, who: 'me' });
    const day = read([mine, thing('theirs', { by: TODAY, who: 'you' })], { pushed: new Map([['mine', 3]]) }); // prettier-ignore
    expect(day.priorities.map((t) => [t.id, t.reasons.map((r) => r.code)])).toEqual([['mine', ['today', 'pushed']]]); // prettier-ignore
  });

  it('G5, G6: progress is a figure or things done, and never a guess', () => {
    const aim = { id: 'run', typeId: 'g', values: { title: 'Run' } };
    expect(read([aim]).aims[0]).toMatchObject({ progress: null, next: null });
    expect(
      read([aim, thing('a', { aim: 'run', done: true }), thing('b', { aim: 'run' })]).aims[0],
    ).toMatchObject({ progress: { by: 'done', now: 1, target: 2, share: 0.5 }, next: { id: 'b' } });
    const up = [field('now', 'money', { currency: 'EUR', toward: { field: 'aim' } }), field('aim', 'money', { currency: 'EUR' })]; // prettier-ignore
    expect(figureOf(up, { now: euros(300), aim: euros(1200) })).toMatchObject({ share: 0.25, reached: false, currency: 'EUR' }); // prettier-ignore
    expect(figureOf(up, { now: euros(300) })).toBeNull();
    const down = [field('now', 'number', { toward: { field: 'aim', down: true } }), field('aim', 'number')]; // prettier-ignore
    expect(figureOf(down, { now: 80, aim: 75 })).toMatchObject({ share: null, reached: false });
    expect(figureOf(down, { now: 74, aim: 75 })).toMatchObject({ share: null, reached: true });
    expect(figureOf(down, { aim: 75 })).toBeNull();
  });

  it('G2: a aim through what stands between; a box beside an amount is no task', () => {
    const between: DayType = { id: 'p', spaceId: 's', name: 'Plan', fields: [title, field('aim', 'link', { target: 'g' })] }; // prettier-ignore
    const steps: DayType = { ...doable, fields: [title, field('done', 'checkbox'), field('in', 'link', { target: 'p' })] }; // prettier-ignore
    const day = readDay({
      types: [aims, between, steps],
      entries: [
        { id: 'run', typeId: 'g', values: { title: 'Run' } },
        { id: 'plan', typeId: 'p', values: { title: 'Plan', aim: 'run' } },
        thing('a', { in: 'plan' }),
      ],
      me: 'me',
      today: TODAY,
      free: null,
    });
    expect(day.priorities[0]).toMatchObject({ id: 'a', aim: { id: 'run', title: 'Run' } });
    const is = (fields: DayField[], roles?: string[], sure = false) => {
      const { doable, aimed } = dayLists([
        { id: 'x', spaceId: 's', name: 'x', fields, roles, sure },
      ]);
      return doable.size ? 'doable' : aimed.size ? 'aim' : null;
    };
    const spent = [title, field('sum', 'money'), field('on', 'date'), field('back', 'checkbox')];
    expect([is(spent), is(spent, ['measured']), is(spent, ['measured', 'done'])]).toEqual([null, null, 'doable']); // prettier-ignore
    const due = field('by', 'date', { deadline: true });
    // Requests sent, places to see, something reached over time; the person's word comes first.
    expect(is([title, due, field('ok', 'checkbox')], ['aimed', 'done', 'dated'])).toBe('doable');
    expect(is([title, due], ['aimed', 'kept'])).toBeNull();
    expect(is([title, due], ['aimed'])).toBe('aim');
    expect(is([title], ['aimed'])).toBeNull();
    expect(is([title], ['aimed', 'kept'], true)).toBe('aim');
    expect(is([title, field('now', 'number', { toward: { field: 'aim' } }), field('ok', 'checkbox')])).toBe('aim'); // prettier-ignore
  });

  it('the time left, another day, and who can do it', () => {
    expect(freeMinutes([{ from: 600, to: 660 }, { from: 630, to: 720 }], 540)).toBe(60 + 540); // prettier-ignore
    expect(movedTo('2027-01-15T09:30', '2027-01-16')).toBe('2027-01-16T09:30');
    expect(movedTo('2027-01-15/2027-01-17', '2027-01-20')).toBe('2027-01-20/2027-01-22');
    expect(movedTo(undefined, '2027-01-20')).toBe('2027-01-20');
    expect(setAt(undefined, TODAY, '12:00')).toBe('2027-01-15T12:00');
    expect(setAt('2027-01-12T09:00/2027-01-12T10:00', TODAY, '12:00')).toBe('2027-01-15T12:00');
    expect(setAt('2027-01-12/2027-01-14', TODAY, '12:00')).toBe('2027-01-15T12:00/2027-01-17');
    const told = { things: [{ thing: 'T1', who: 'trame', by: 'Send a mail', how: 'écrire à Léa' }, { thing: 'T2', who: 'trame', by: 'Call someone', how: 'appeler' }] }; // prettier-ignore
    expect(heldHands(told, ['a', 'b', 'c'], ['Send a mail'])).toEqual([
      { id: 'a', who: 'trame', how: 'écrire à Léa' },
      { id: 'b', who: 'you', how: '' },
      { id: 'c', who: 'you', how: '' },
    ]);
  });
});

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
describe.skipIf(!adminUrl)('the day on a real database (spec 106)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let bob: Account;
  let space: string;
  const ask = { today: TODAY, now: '09:00', timeZone: 'Europe/Paris' };
  const password = 'un-mot-de-passe-long';
  const join = async (email: string) =>
    (
      await signUp(db, { email, password, confirm: password, terms: true, locale: 'fr' }, {
        mailer: { send: async () => {} },
        publicUrl: 'https://t.test',
      } as never)
    ).account;

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      FILES_MIGRATIONS,
      TOOLS_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      PLANS_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
      DAY_MIGRATIONS,
    ]);
    ada = await join('ada@example.com');
    bob = await join('bob@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('G9: one sentence makes the aim, the lists and the first step; undone whole', async () => {
    const deps: DayDeps = {
      db,
      read: async () => ({ title: 'Courir 10 km', on: '2027-04-01', target: 10, now: 2, unit: 'km', step: 'Courir 15 minutes' }), // prettier-ignore
    };
    expect((await myDay(deps, ada, ask)).lists).toEqual({ doable: false, aimed: false });
    const before = (await readStructure(db, ada, space)).types.length;
    const begin = { space, words: 'Je veux courir 10 km en avril', today: TODAY };
    const first = await startDay(deps, ada, begin);
    await undoChange(db, ada, space, first.change.id);
    expect((await readStructure(db, ada, space)).types).toHaveLength(before);
    await startDay(deps, ada, begin);
    const day = await myDay(deps, ada, ask);
    expect(day.aims).toMatchObject([
      { title: 'Courir 10 km', on: '2027-04-01', progress: { now: 2, target: 10, share: 0.2, unit: 'km' }, next: { title: 'Courir 15 minutes' } }, // prettier-ignore
    ]);
    expect(day.priorities).toMatchObject([{ title: 'Courir 15 minutes', reasons: [{ code: 'today' }, { code: 'aim' }] }]); // prettier-ignore
    // A second aim uses the same lists; without an AI, their own words are the aim.
    await startDay({ db }, ada, { ...begin, words: 'Lire plus' });
    expect((await readStructure(db, ada, space)).types).toHaveLength(before + 2);
    expect((await myDay(deps, ada, ask)).aims.map((g) => g.title)).toEqual(['Courir 10 km', 'Lire plus']); // prettier-ignore
  });

  it('G9: a list of theirs that holds no figure learns to, and nothing said is lost', async () => {
    const own = (await listSpaces(db, bob))[0]!.id;
    const id = randomUUID();
    await submitChange(db, bob, own, {
      ops: [{ op: 'type.create', id, type: { name: 'Caps', fields: [{ key: 'title', label: 'Cap', kind: 'text' }, { key: 'target', label: 'Pourquoi', kind: 'text' }] } }], // prettier-ignore
    });
    await answerMeaning(db, bob, own, id, { answer: 'mine', phrase: 'Ce que je vise', roles: ['aimed'] }); // prettier-ignore
    const read = async () => ({ title: 'Épargner 1200 €', target: 1200, now: 300, unit: '€', step: 'Virer 50 €' }); // prettier-ignore
    await startDay({ db, read }, bob, { space: own, words: 'x', today: TODAY });
    expect((await myDay({ db }, bob, ask)).aims).toMatchObject([
      {
        typeId: id,
        progress: { now: 300, target: 1200, share: 0.25 },
        next: { title: 'Virer 50 €' },
      },
    ]);
  });

  it('G1, G8: done and another day are written in the entry, undone, and counted from history', async () => {
    const thing = async () => (await myDay({ db }, ada, ask)).priorities[0];
    const { id, typeId } = (await thing())!;
    const values = async () =>
      (await listEntries(db, ada, space, { type: typeId })).find((e) => e.id === id)!.values;
    const done = await answerThing(db, ada, id, { answer: 'done' });
    expect((await values()).done).toBe(true);
    expect(await thing()).toBeUndefined();
    await undoChange(db, ada, space, done.id);
    for (const on of ['2027-01-16', '2027-01-17', '2027-01-18'])
      await answerThing(db, ada, id, { answer: 'later', on });
    expect((await values()).by).toBe('2027-01-18T00:00');
    expect(await thing()).toMatchObject({ pushed: 3, reasons: [{ code: 'soon' }, { code: 'aim' }, { code: 'pushed', times: 3 }] }); // prettier-ignore
    // Brought back to today is not put off.
    await answerThing(db, ada, id, { answer: 'later', on: TODAY });
    expect((await thing())!.pushed).toBe(3);
  });

  it('G4: nobody reads nor answers in a space that is not theirs', async () => {
    const { id } = (await myDay({ db }, ada, ask)).priorities[0]!;
    expect(await myDay({ db }, bob, ask)).toMatchObject({ aims: [{ title: 'Épargner 1200 €' }] });
    await expect(answerThing(db, bob, id, { answer: 'done' })).rejects.toMatchObject({ code: 'not_found' }); // prettier-ignore
  });

  it('G7, G15: who can do it is asked once, held against what there is, and never to show the page', async () => {
    let asked = 0;
    const deps: DayDeps = {
      db,
      read: async () => {
        asked++;
        return {
          things: [{ thing: 'T1', who: 'both', by: 'Chercher', how: 'préparer un parcours' }],
        };
      },
      abilities: async () => [{ name: 'Chercher', does: 'cherche sur le web' }],
    };
    expect((await myDay(deps, ada, ask)).priorities[0]!.who).toBeNull();
    expect(asked).toBe(0);
    await dayHands(deps, ada, ask);
    expect((await dayHands(deps, ada, ask))[0]).toMatchObject({ who: 'both' });
    expect(asked).toBe(1);
    expect((await myDay(deps, ada, ask)).priorities[0]).toMatchObject({ who: 'both', how: 'préparer un parcours' }); // prettier-ignore
    expect((await dayHands({ db }, ada, ask))[0]!.who).toBe('you');
  });

  it('the calendar counts the time left, and hides nothing when it fails', async () => {
    const at = (from: string, to: string) => ({ title: 'Cours', start: `${TODAY}T${from}:00+01:00`, end: `${TODAY}T${to}:00+01:00`, allDay: false }); // prettier-ignore
    const day = await myDay({ db, events: async () => [at('10:00', '20:30')] }, ada, ask);
    expect(day).toMatchObject({ free: 90, events: [{ title: 'Cours', at: '10:00', to: '20:30' }] });
    const broken = await myDay({ db, events: async () => { throw new Error('closed'); } }, ada, ask); // prettier-ignore
    expect([broken.free, broken.priorities.length]).toEqual([null, 1]);
  });

  it('H3, H4, H6: a free span offers what has no hour; one press writes it, in its own look', async () => {
    const at = (title: string, from: string, to: string) => ({ title, place: '12 rue des Lilas', start: `${TODAY}T${from}:00+01:00`, end: `${TODAY}T${to}:00+01:00`, allDay: false }); // prettier-ignore
    const deps = {
      db,
      events: async () => [at('Dentiste', '10:30', '11:30'), at('Cours', '14:00', '20:30')],
    };
    const before = await myDay(deps, ada, { ...ask, now: '10:45' });
    const { id, spaceId } = before.priorities[0]!;
    expect(before.gaps).toMatchObject([{ from: '11:30', to: '14:00', idea: { id, at: '12:00' } }]);
    expect(before.events[0]).toMatchObject({ place: '12 rue des Lilas', look: { icon: 'pulse' } });
    const change = await answerThing(db, ada, id, { answer: 'at', on: TODAY, at: '12:00' });
    const after = await myDay(deps, ada, { ...ask, now: '10:45' });
    expect(after.priorities[0]).toMatchObject({ id, at: '12:00', days: 0 });
    expect(after.gaps).toMatchObject([{ from: '13:00', to: '14:00', idea: null }]);
    await undoChange(db, ada, spaceId, change.id);
    expect((await myDay(deps, ada, ask)).priorities[0]!.at).toBeNull();
    expect((await myDay({ db }, ada, ask)).gaps).toEqual([]);
    await expect(answerThing(db, bob, id, { answer: 'at', on: TODAY, at: '12:00' })).rejects.toMatchObject({ code: 'not_found' }); // prettier-ignore
  });

  it('H5: a list whose date holds no hour is never offered one, and refuses it', async () => {
    const own = (await listSpaces(db, bob))[0]!.id;
    const [type, entry] = [randomUUID(), randomUUID()];
    await submitChange(db, bob, own, {
      ops: [
        { op: 'type.create', id: type, type: { name: 'Corvées', fields: [{ key: 'title', label: 'Quoi', kind: 'text' }, { key: 'by', label: 'Pour le', kind: 'date', deadline: true }, { key: 'ok', label: 'Fait', kind: 'checkbox' }] } }, // prettier-ignore
        { op: 'entry.create', id: entry, type, values: { title: 'Vitres', by: TODAY } },
      ],
    });
    const day = await myDay({ db, events: async () => [] }, bob, ask);
    expect(day.priorities.find((t) => t.id === entry)).toMatchObject({ timed: false });
    expect(day.gaps.some((g) => g.idea?.id === entry)).toBe(false);
    await expect(answerThing(db, bob, entry, { answer: 'at', on: TODAY, at: '12:00' })).rejects.toMatchObject({ code: 'day_no_hour' }); // prettier-ignore
  });
});
