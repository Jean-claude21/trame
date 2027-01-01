import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SKILLS_MIGRATIONS } from '@trame/skills';
import { baseSkills } from '@trame/contracts';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { listRoutines, ROUTINES_MIGRATIONS } from '@trame/routines';
import { readStructure, STRUCTURE_MIGRATIONS } from '@trame/structure';
import { ENTRIES_MIGRATIONS, listEntries, submitChange, undoChange } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { localFiles } from '@trame/adapter-local-files';
import { DEVICES_MIGRATIONS } from '@trame/devices';
import { ACCESS_MIGRATIONS } from '@trame/access';
import { CONNECTOR_MIGRATIONS } from './index.ts';
import { callTool } from './tools.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const later = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

describe.skipIf(!adminUrl)('filing: one yes, reminders, what is missing (spec 069)', () => {
  let test: TestDatabase;
  let db: Database;
  let dir: string;
  let ada: Account;
  let space = '';
  let notes = '';

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await callTool(
      { db, originals: { kind: 'local', local: localFiles(dir) }, publicUrl: 'https://t.test' },
      { id: ada.id, email: ada.email, client: 'Claude', access: 'edit' },
      name,
      { space, ...args },
    );
    return { text: r.content.map((c) => c.text).join('\n'), error: Boolean(r.isError) };
  };
  const changeOf = (text: string) => /change ([0-9a-f-]{36})/.exec(text)![1]!;
  const note = async (words: string) => {
    const wrote = await call('remember', { note: words });
    return { ...wrote, id: /entry\.created ([0-9a-f-]{36})/.exec(wrote.text)![1]! };
  };
  const place = (id: string, name: string) => [
    {
      op: 'entry.move',
      entry: id,
      type: name,
      values: { Nom: 'Chaudière révisée', Prochaine: later(365) },
    },
    {
      op: 'routine.create',
      routine: {
        when: { kind: 'deadline', type: name, field: 'next', days: [30, 7], hour: 9 },
        what: { kind: 'remind', text: 'À prévoir' },
      },
    },
    {
      op: 'type.create',
      type: {
        name,
        fields: [
          { key: 'name', label: 'Nom', kind: 'text' },
          { key: 'next', label: 'Prochaine', kind: 'date' },
        ],
      },
    },
  ];

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      SPACES_MIGRATIONS,
      STRUCTURE_MIGRATIONS,
      SKILLS_MIGRATIONS,
      FILES_MIGRATIONS,
      ENTRIES_MIGRATIONS,
      ROUTINES_MIGRATIONS,
      ACCESS_MIGRATIONS,
      DEVICES_MIGRATIONS,
      CONNECTOR_MIGRATIONS,
      UNDERSTANDING_MIGRATIONS,
    ]);
    dir = await mkdtemp(join(tmpdir(), 'trame-filing-'));
    const joined = await signUp(
      db,
      {
        email: 'ada@example.com',
        password: 'un-mot-de-passe-long',
        confirm: 'un-mot-de-passe-long',
        terms: true,
        locale: 'fr',
      },
      { mailer: { send: async () => {} }, publicUrl: 'https://t.test' } as never,
    );
    ada = joined.account;
    // Every space starts with its collection for quick notes.
    const mine = (await listSpaces(db, ada))[0]!;
    space = mine.id;
    notes = mine.captureTypeId!;
  }, 40_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('F1: one yes makes the place, files the note and plans its reminder; one undo takes all back', async () => {
    const kept = await note('La chaudière a été révisée, prochaine dans un an');
    // The tool says what to do next, to an assistant that never read the instructions.
    expect(kept.text).toContain('It is a note.');
    // The id comes back with a wrong character, as an AI sometimes copies it: still the same note.
    const nearly = kept.id.replace(/.$/, (last) => (last === '0' ? '1' : '0'));
    const asked = await call('shape', { ops: place(nearly, 'Entretiens') });
    expect(asked.text).toMatch(/^Proposed/);
    expect((await readStructure(db, ada, space)).types).toHaveLength(1);

    const change = changeOf(asked.text);
    expect((await call('decide', { change, answer: 'accept' })).text).toContain('applied');
    const type = (await readStructure(db, ada, space)).types.find((t) => t.name === 'Entretiens')!;
    const [filed] = await listEntries(db, ada, space, { type: type.id });
    expect(filed).toMatchObject({
      id: kept.id,
      values: { title: 'Chaudière révisée', next: later(365) },
    });
    const [routine] = await listRoutines(db, ada, space);
    expect(routine).toMatchObject({ when: { kind: 'deadline', type: type.id }, where: 'email' });

    await undoChange(db, ada, space, change);
    expect((await readStructure(db, ada, space)).types.map((t) => t.name)).toEqual(['Notes']);
    expect(await listRoutines(db, ada, space)).toHaveLength(0);
    expect(await listEntries(db, ada, space, { type: notes })).toHaveLength(1);
  });

  it('F2: refused, nothing is made and the note is still there', async () => {
    const [kept] = await listEntries(db, ada, space, { type: notes });
    const asked = await call('shape', { ops: place(kept!.id, 'Autres') });
    await call('decide', { change: changeOf(asked.text), answer: 'refuse' });
    expect((await readStructure(db, ada, space)).types).toHaveLength(1);
    expect(await listEntries(db, ada, space, { type: notes })).toHaveLength(1);
    // Entries alone never wait for a yes through shape.
    const alone = await call('shape', { ops: [place(kept!.id, 'Notes')[0]] });
    expect(alone.text).toContain('go through remember');
  });

  it('F3, F4, F5: dates without a reminder, links a total counts on, where a reminder goes', async () => {
    const whole = await call('shape', {
      ops: [
        {
          op: 'type.create',
          type: {
            name: 'Bacs',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text' },
              {
                key: 'total',
                label: 'Contenu',
                kind: 'rollup',
                from: { type: 'Pièces', link: 'in' },
                op: 'sum',
                of: 'n',
              },
            ],
          },
        },
        {
          op: 'type.create',
          type: {
            name: 'Pièces',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text' },
              { key: 'n', label: 'Nombre', kind: 'number' },
              { key: 'in', label: 'Bac', kind: 'link', to: 'Bacs' },
              { key: 'end', label: 'Fin', kind: 'date' },
            ],
          },
        },
      ],
    });
    await call('decide', { change: changeOf(whole.text), answer: 'accept' });
    await call('remember', {
      ops: [{ op: 'entry.create', type: 'Bacs', values: { Nom: 'Bleu' } }],
    });

    const one = await call('remember', {
      ops: [
        { op: 'entry.create', type: 'Pièces', values: { Nom: 'Vis', Nombre: 4, Fin: later(90) } },
      ],
    });
    expect(one.text).toContain('says no Bac: Contenu in Bacs leave it out');
    expect(one.text).toContain('Bleu (');
    expect(one.text).toContain('Nothing reminds of Fin (Pièces');

    const type = (await readStructure(db, ada, space)).types.find((t) => t.name === 'Pièces')!;
    const planned = await call('schedule', {
      when: { kind: 'deadline', type: type.id, field: 'end', days: [7], hour: 9 },
      what: { kind: 'remind', text: 'Fin proche' },
    });
    expect(planned.error).toBe(false);
    await withSystem(db, (c) =>
      c.query(
        "insert into devices (account_id, endpoint, p256dh, auth, label) values ($1, 'https://push.test/1', 'k', 'a', 'Téléphone')",
        [ada.id],
      ),
    ).catch(() => undefined);
    const bin = (
      await listEntries(db, ada, space, {
        type: (await readStructure(db, ada, space)).types.find((t) => t.name === 'Bacs')!.id,
      })
    )[0]!;
    const two = await call('remember', {
      ops: [
        {
          op: 'entry.create',
          type: 'Pièces',
          values: { Nom: 'Clou', Bac: bin.id, Fin: later(90) },
        },
      ],
    });
    // The routine watches the collection and the link is given: nothing is left to say.
    expect(two.text).not.toContain('Nothing reminds');
    expect(two.text).not.toContain('says no');
    // A past date asks for nothing.
    const past = await call('remember', {
      ops: [
        { op: 'entry.create', type: 'Pièces', values: { Nom: 'X', Bac: bin.id, Fin: later(-3) } },
      ],
    });
    expect(past.text).not.toContain('Nothing reminds');
  });

  it('F6: skills to read from the start; the space’s own takes the place of its namesake', async () => {
    const listed = await call('skill');
    for (const s of baseSkills('fr')) expect(listed.text).toContain(`- ${s.name}:`);
    expect(baseSkills('fr')).toHaveLength(11);
    expect(baseSkills('en').map((s) => s.key)).toEqual(baseSkills('fr').map((s) => s.key));
    expect((await call('skill', { skill: 'remind' })).text).toContain('6 mois puis 2 mois avant');
    await submitChange(db, ada, space, {
      ops: [
        { op: 'skill.create', skill: { name: 'Ranger', description: '', body: 'À ma façon.' } },
      ],
    });
    expect((await call('skill', { skill: 'ranger' })).text).toContain('À ma façon.');
    expect(baseSkills('fr', [{ name: 'ranger' }])).toHaveLength(10);
    expect((await listSpaces(db, ada))[0]!.id).toBe(space);
  });

  it('F12: new entries of one list link by title; words and dates are never forgotten', async () => {
    const shelf = (entries: Record<string, unknown>[]) => [
      {
        op: 'type.create',
        type: { name: 'Lots', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
      },
      {
        op: 'type.create',
        type: {
          name: 'Baux',
          fields: [
            { key: 'title', label: 'Nom', kind: 'text' },
            { key: 'lot', label: 'Lot', kind: 'link', to: 'Lots' },
            { key: 'end', label: 'Fin', kind: 'date' },
          ],
        },
      },
      ...entries,
    ];
    // The one that points is said first: the list is put in order.
    const entries = [
      { op: 'entry.create', type: 'Baux', values: { Nom: 'Awa', Lot: 'studio' } },
      { op: 'entry.create', type: 'Lots', values: { Nom: 'Studio' } },
    ];
    const lost = await call('shape', { ops: shelf(entries) });
    expect(lost.error).toBe(true);
    expect(lost.text).toContain('Nothing was proposed: what this list files would be lost');
    // Saying it is held is not enough: the entry that holds it is named, and looked for.
    const claimed = await call('shape', { ops: shelf(entries), kept: true });
    expect(claimed.text).toContain('Nothing was proposed');
    const kept = (await note('Awa loue le studio')).id;
    const late = [{ op: 'entry.create', type: 'Baux', values: { Nom: 'Awa', Fin: later(200) } }];
    const silent = await call('shape', { ops: shelf(late), kept });
    expect(silent.text).toContain('Fin is a date to come and this list plans no reminder');

    const asked = await call('shape', { ops: shelf(entries), kept });
    expect(asked.text).toMatch(/^Proposed/);
    await call('decide', { change: changeOf(asked.text), answer: 'accept' });
    const types = (await readStructure(db, ada, space)).types;
    const list = (name: string) =>
      listEntries(db, ada, space, { type: types.find((t) => t.name === name)!.id });
    const [[lease], [lot]] = await Promise.all([list('Baux'), list('Lots')]);
    expect(lease!.values.lot).toBe(lot!.id);
  });

  it('F14: a structure that forgets the note just kept is given back; what has its place never waits', async () => {
    const kept = await note('Trois ruches au fond du jardin');
    const bare = [
      {
        op: 'type.create',
        type: { name: 'Ruches', fields: [{ key: 'title', label: 'Nom', kind: 'text' }] },
      },
    ];
    const forgot = await call('shape', { ops: bare });
    expect(forgot.error).toBe(true);
    expect(forgot.text).toContain(kept.id);
    const other = await call('shape', { ops: bare, unrelated: kept.id });
    expect(other.text).toMatch(/^Proposed/);
    expect(other.text).toContain('It files nothing yet');
    const mixed = await call('shape', {
      ops: [
        ...bare,
        { op: 'entry.move', entry: kept.id, type: 'Ruches', values: { Nom: 'Fond du jardin' } },
        { op: 'entry.create', type: 'Notes', values: { title: 'Miel' } },
      ],
    });
    expect(mixed.text).toContain('go in a collection that exists');
  });

  it('F15: a link said by its name, a move to where it is, a moment before its only date', async () => {
    const wrote = await call('remember', {
      ops: [
        {
          op: 'entry.create',
          type: 'Pièces',
          values: { Nom: 'Rail', Bac: 'bleu', Fin: later(40) },
        },
      ],
    });
    expect(wrote.text).toMatch(/^Applied/);
    const id = /entry\.created ([0-9a-f-]{36})/.exec(wrote.text)![1]!;
    const types = (await readStructure(db, ada, space)).types;
    const [parts, bins] = ['Pièces', 'Bacs'].map((n) => types.find((t) => t.name === n)!);
    const [bin] = await listEntries(db, ada, space, { type: bins!.id });
    const rail = async () =>
      (await listEntries(db, ada, space, { type: parts!.id })).find((e) => e.id === id)!;
    expect((await rail()).values.in).toBe(bin!.id);
    const stays = await call('remember', {
      ops: [{ op: 'entry.move', entry: id, type: 'Pièces', values: { Nom: 'Rail long' } }],
    });
    expect(stays.text).toContain('entry.updated');
    // A name that is nobody's is still refused, never guessed.
    const nobody = await call('remember', {
      ops: [{ op: 'entry.create', type: 'Pièces', values: { Nom: 'X', Bac: 'inconnu' } }],
    });
    expect(nobody.error).toBe(true);
    const planned = await call('schedule', {
      when: {
        kind: 'moments',
        entry: id,
        type: parts!.id,
        moments: [{ before: 7, unit: 'day', time: '09:00' }],
      },
      what: { kind: 'remind', text: 'Rail' },
    });
    expect(planned.text).toContain(`The next time it speaks: ${later(33)} 09:00`);
  });

  it('F16: the note that is also one of the new entries becomes it, and the others link to it', async () => {
    const kept = await note('Deux barques, dont une à repeindre');
    const boats = await call('shape', {
      ops: [
        {
          op: 'type.create',
          type: {
            name: 'Barques',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text', unique: true },
              { key: 'color', label: 'Couleur', kind: 'text' },
            ],
          },
        },
        {
          op: 'type.create',
          type: {
            name: 'Travaux',
            fields: [
              { key: 'title', label: 'Nom', kind: 'text' },
              { key: 'boat', label: 'Barque', kind: 'link', to: 'Barques' },
            ],
          },
        },
        { op: 'entry.create', type: 'Barques', values: { Nom: 'Alma', Couleur: 'bleue' } },
        { op: 'entry.create', type: 'Travaux', values: { Nom: 'Repeindre', Barque: 'Alma' } },
        // Its beginning is right, the rest is not: only one entry of the space it can be.
        {
          op: 'entry.move',
          entry: `${kept.id.slice(0, 8)}-0000-4000-8000-000000000000`,
          type: 'Barques',
          values: { Nom: 'Alma', Couleur: '' },
        },
      ],
    });
    expect(boats.text).toMatch(/^Proposed/);
    expect(
      (await call('decide', { change: changeOf(boats.text), answer: 'accept' })).text,
    ).toContain('applied');
    const types = (await readStructure(db, ada, space)).types;
    const list = (name: string) =>
      listEntries(db, ada, space, { type: types.find((t) => t.name === name)!.id });
    expect(await list('Barques')).toMatchObject([
      { id: kept.id, values: { title: 'Alma', color: 'bleue' } },
    ]);
    expect((await list('Travaux'))[0]!.values.boat).toBe(kept.id);
  });
});
