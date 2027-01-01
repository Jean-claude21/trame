import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  PLATFORM_MIGRATIONS,
  runMigrations,
  withAccount,
  withSystem,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, signUp, type Account } from '@trame/accounts';
import { listSpaces, SPACES_MIGRATIONS } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS } from '@trame/structure';
import { TOOLS_MIGRATIONS } from '@trame/tools';
import { DAY_MIGRATIONS, myDay } from '@trame/day';
import { ENTRIES_MIGRATIONS } from '@trame/entries';
import { FILES_MIGRATIONS } from '@trame/files';
import { PLANS_MIGRATIONS } from '@trame/plans';
import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { UNDERSTANDING_MIGRATIONS } from '@trame/understanding';
import {
  addIdea,
  answerIdea,
  answerTouched,
  IDEAS_MIGRATIONS,
  listIdeas,
  sameIdea,
  seekIdeas,
  touched,
  type IdeasDeps,
} from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const idea = (title: string) => ({
  title,
  why: 'Tu gagnes une heure.',
  proof: '3 factures en retard',
  act: 'Créer une fiche « Relancer Léa » pour demain.',
  source: 'Factures',
});

describe('the same idea (spec 083)', () => {
  const said = (title: string, proof: string) => ({ title, proof });
  const refused = said(
    'Confirmer le prix du devis cuisine',
    'Message de Claire Morin du 22 décembre : elle attend ta confirmation du prix de 2 400 € avant le 28 décembre.',
  );
  it('E7: said otherwise it is the same; another fact is another idea', () => {
    const again = said(
      'Répondre à Claire pour garder le devis',
      'Claire Morin demande, le 22 décembre, de confirmer le prix de 2400 € avant le 28 décembre.',
    );
    expect(sameIdea(refused, again)).toBe(true);
    // Three months later, the same words may be about something new.
    expect(sameIdea(refused, again, false)).toBe(false);
    expect(
      sameIdea(
        refused,
        said(
          'Comparer l’assurance avant sa reconduction',
          'Message du 24 décembre : reconduction le 31 décembre à 480 €, résiliation avant le 30 décembre.',
        ),
      ),
    ).toBe(false);
  });
});

describe.skipIf(!adminUrl)('ideas (spec 083)', () => {
  let test: TestDatabase;
  let db: Database;
  let ada: Account;
  let ben: Account;
  let space = '';
  let hands: ReturnType<typeof idea>[] = [];
  const looked: Parameters<IdeasDeps['look']>[0][] = [];
  const worked: Parameters<IdeasDeps['work']>[0][] = [];
  const answers: string[] = [];
  let deps: IdeasDeps;
  const seek = () =>
    seekIdeas(deps, { accountId: ada.id, spaceId: space, timeZone: 'Europe/Paris' });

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
      IDEAS_MIGRATIONS,
    ]);
    const password = 'un-mot-de-passe-long';
    const join = async (email: string) =>
      (
        await signUp(db, { email, password, confirm: password, terms: true, locale: 'fr' }, {
          mailer: { send: async () => {} },
          publicUrl: 'https://t.test',
        } as never)
      ).account;
    ada = await join('ada@example.com');
    ben = await join('ben@example.com');
    space = (await listSpaces(db, ada))[0]!.id;
    deps = {
      db,
      zoneOf: async () => 'Europe/Paris',
      look: async (ask) => {
        looked.push(ask);
        for (const one of hands)
          answers.push(await ask.own.run(one).catch((e: { code: string }) => e.code));
      },
      work: async (ask) => (worked.push(ask), { text: 'Fiche créée.' }),
    };
  }, 40_000);
  beforeEach(async () => {
    await withSystem(db, (c) => c.query('delete from ideas'));
    hands = [];
    for (const list of [looked, worked, answers]) list.length = 0;
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('E6: three at most, each with its proof and what a yes does; nothing found, nothing said', async () => {
    expect(await seek()).toBeNull();
    hands = ['A', 'B', 'C', 'D'].map(idea);
    const said = await seek();
    expect(answers.at(-1)).toMatch(/Enough/);
    expect(said?.pieces).toHaveLength(3);
    expect(said?.pieces[0]!.text).toMatch(/3 factures en retard[\s\S]*Relancer Léa/);
    expect(said?.pieces[0]!.answers.map((a) => touched(a.data)?.answer)).toEqual([
      'yes',
      'later',
      'no',
    ]);
    for (const a of said!.pieces.flatMap((p) => p.answers))
      expect(Buffer.byteLength(a.data)).toBeLessThanOrEqual(64);
    // Six wait at most: then it does not even look.
    hands = ['E', 'F', 'G'].map(idea);
    await seek();
    looked.length = 0;
    expect(await seek()).toBeNull();
    expect(looked).toHaveLength(0);
  });

  it('a long source is cut, never a reason to lose the idea; what is too long elsewhere is said', async () => {
    const kept = await addIdea(db, ada, space, { ...idea('Longue'), source: 'x'.repeat(200) });
    expect(kept.source).toHaveLength(80);
    await expect(
      addIdea(db, ada, space, { ...idea('Trop'), act: 'x'.repeat(601) }),
    ).rejects.toMatchObject({ details: { path: 'act', why: expect.stringContaining('600') } });
  });

  it('E7: a refused idea never comes back, one put off does after a week, a yes counts once', async () => {
    const no = await addIdea(db, ada, space, idea('Relancer les clients'));
    await answerIdea(db, ada, no.id, 'no');
    await expect(addIdea(db, ada, space, idea('  relancer LES clients ! '))).rejects.toMatchObject({
      code: 'idea_refused',
    });
    hands = [idea('Relancer les clients')];
    expect(await seek()).toBeNull();
    expect(looked[0]!.text).toMatch(/They said no[^\n]*Relancer les clients/);

    hands = [];
    const later = await addIdea(db, ada, space, idea('Plus tard'));
    await answerIdea(db, ada, later.id, 'later');
    expect(await listIdeas(db, ada)).toEqual([]);
    expect(await seek()).toBeNull();
    await withSystem(db, (c) =>
      c.query(`update ideas set asked_at = asked_at - interval '7 days 1 minute' where id = $1`, [
        later.id,
      ]),
    );
    expect((await seek())?.pieces).toHaveLength(1);

    const both = await Promise.allSettled([
      answerIdea(db, ada, later.id, 'yes'),
      answerIdea(db, ada, later.id, 'yes'),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('E8: touched in the messenger, a yes does what was shown, once; a no does nothing', async () => {
    const one = await addIdea(db, ada, space, idea('Un'));
    const yes = await answerTouched(deps, ada.id, `idea:${one.id}:yes`);
    expect(yes?.say).toMatch(/Un/);
    expect(await yes!.follow!()).toBe('Fiche créée.');
    expect(worked[0]).toMatchObject({ spaceId: space, timeZone: 'Europe/Paris' });
    expect(worked[0]!.text).toContain(one.act);
    const again = await answerTouched(deps, ada.id, `idea:${one.id}:yes`);
    expect(again?.follow).toBeUndefined();
    const two = await addIdea(db, ada, space, idea('Deux'));
    expect((await answerTouched(deps, ada.id, `idea:${two.id}:no`))?.follow).toBeUndefined();
    expect(worked).toHaveLength(1);
    expect(await answerTouched(deps, ada.id, 'something else')).toBeNull();
  });

  it('G1 G2 G3: an aim when none is followed, one at a time, and none after a no', async () => {
    const aim = (title: string) => ({
      ...idea(title),
      aim: { title, target: 2400, now: 300, unit: '€', on: '2099-06-01', step: 'Virer 50 €' },
    });
    // Nothing says whether they follow one: none is asked for, none is taken.
    hands = [aim('Épargner 2 400 €')];
    expect(await seek()).toBeNull();
    expect(looked.at(-1)!.text).not.toMatch(/follow no aim/);
    let followed = 0;
    deps.aims = async () => followed;
    hands = [aim('Épargner 2 400 €'), aim('Courir 10 km')];
    expect((await seek())?.pieces).toHaveLength(1);
    expect(looked.at(-1)!.text).toMatch(/follow no aim/);
    expect(answers.at(-1)).toMatch(/one aim at a time/);
    const [kept] = await listIdeas(db, ada);
    expect(kept).toMatchObject({
      title: 'Épargner 2 400 €',
      act: 'Ajouter « Épargner 2 400 € » à ce que tu vises. À atteindre : 2 400 €. Aujourd’hui : 300 €. Pour le 1er juin 2099. Premier pas, dès aujourd’hui : Virer 50 €',
    });
    await answerIdea(db, ada, kept!.id, 'no');
    hands = [aim('Lire douze livres')];
    expect(await seek()).toBeNull();
    // A month later it may look again; not when one is followed by then.
    await withSystem(
      db,
      (c) =>
      c.query(`update ideas set asked_at = now() - interval '31 days', answered_at = asked_at - interval '31 days'`), // prettier-ignore
    );
    followed = 1;
    expect(await seek()).toBeNull();
    followed = 0;
    expect((await seek())?.pieces).toHaveLength(1);
    // G4: a yes makes it, whole, and nobody is asked again.
    const [next] = await listIdeas(db, ada);
    await answerIdea(db, ada, next!.id, 'yes', 'Europe/Paris');
    const day = await myDay({ db }, ada, { today: '2027-01-15', timeZone: 'Europe/Paris' });
    expect(day.aims).toMatchObject([
      { title: 'Lire douze livres', on: '2099-06-01', progress: { now: 300, target: 2400, unit: '€' }, next: { title: 'Virer 50 €' } }, // prettier-ignore
    ]);
    expect(worked).toHaveLength(0);
    // G5: where they may only read, nothing is made, and it still waits for their word.
    const other = await addIdea(db, ada, space, aim('Apprendre le portugais'));
    const role = (to: string) =>
      withSystem(db, (c) => c.query('update members set role = $1 where space_id = $2', [to, space])); // prettier-ignore
    await role('read');
    await expect(answerIdea(db, ada, other.id, 'yes')).rejects.toMatchObject({ code: 'forbidden' });
    await role('owner');
    expect((await listIdeas(db, ada)).map((i) => i.id)).toContain(other.id);
    delete deps.aims;
  });

  it('belongs to one person: another neither sees, answers nor adds', async () => {
    const mine = await addIdea(db, ada, space, idea('À moi'));
    expect(await listIdeas(db, ben, true)).toEqual([]);
    const seen = await withAccount(db, ben.id, (c) => c.query('select id from ideas'));
    expect(seen.rows).toHaveLength(0);
    await expect(answerIdea(db, ben, mine.id, 'yes')).rejects.toMatchObject({
      code: 'idea_answered',
    });
    await expect(addIdea(db, ben, space, idea('Chez Ada'))).rejects.toBeTruthy();
    await expect(answerIdea(db, ada, randomUUID(), 'yes')).rejects.toBeTruthy();
  });
});
