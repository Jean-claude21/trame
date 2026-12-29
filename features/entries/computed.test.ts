import { ROUTINES_MIGRATIONS } from '@trame/routines';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createTestDatabase, type TestDatabase } from '@trame/testing';
import {
  createDatabase,
  createLogger,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  type Database,
} from '@trame/platform';
import { ACCOUNTS_MIGRATIONS, accountsRoutes } from '@trame/accounts';
import { SPACES_MIGRATIONS, spacesRoutes } from '@trame/spaces';
import { STRUCTURE_MIGRATIONS, structureRoutes } from '@trame/structure';
import { ENTRIES_MIGRATIONS, entriesRoutes } from './index.ts';

const adminUrl = process.env.TRAME_TEST_DATABASE_URL;
const PUBLIC = 'https://console.test';
const PASSWORD = 'un-mot-de-passe-long';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe.skipIf(!adminUrl)(
  'computed fields: rollups, formulas, links pointing here (spec 029)',
  () => {
    let test: TestDatabase;
    let db: Database;
    let app: Hono;
    let cookie = '';
    let space = '';
    let groups = '';
    let lines = '';

    const call = (method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { 'content-type': 'application/json', origin: PUBLIC, cookie },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const json = async (r: Response) => (await r.json()) as Json;
    const change = async (ops: unknown[]) =>
      json(await call('POST', `/v1/spaces/${space}/changes`, { ops }));

    beforeAll(async () => {
      test = await createTestDatabase(adminUrl!);
      db = createDatabase(test.url);
      await runMigrations(db, [
        PLATFORM_MIGRATIONS,
        ACCOUNTS_MIGRATIONS,
        SPACES_MIGRATIONS,
        STRUCTURE_MIGRATIONS,
        ENTRIES_MIGRATIONS,
        ROUTINES_MIGRATIONS,
      ]);
      app = new Hono();
      app.route(
        '/',
        accountsRoutes({
          db,
          mailer: { send: async () => {} },
          admins: [],
          publicUrl: PUBLIC,
          log: createLogger('error'),
        }),
      );
      app.route('/', spacesRoutes({ db, mailer: { send: async () => {} }, publicUrl: PUBLIC }));
      app.route('/', structureRoutes({ db }));
      app.route('/', entriesRoutes({ db }));
      app.onError((error, c) => {
        const { status, body } = toErrorBody(error);
        return c.json(body, status as 400);
      });
      const r = await call('POST', '/auth/sign-up', {
        email: 'ada@example.com',
        password: PASSWORD,
        confirm: PASSWORD,
        terms: true,
        locale: 'fr',
      });
      cookie = `trame_session=${/trame_session=([^;]+)/.exec(r.headers.get('set-cookie')!)![1]}`;
      space = ((await json(await call('GET', '/v1/spaces'))).spaces as Json[])[0]!.id;
      const g = await change([
        {
          op: 'type.create',
          type: {
            name: 'Groupes',
            fields: [
              { key: 'title', label: 'Titre', kind: 'text' },
              { key: 'cap', label: 'Plafond', kind: 'money' },
            ],
          },
        },
      ]);
      groups = g.effects[0].id;
      const l = await change([
        {
          op: 'type.create',
          type: {
            name: 'Lignes',
            fields: [
              { key: 'title', label: 'Titre', kind: 'text' },
              { key: 'amount', label: 'Montant', kind: 'money' },
              { key: 'day', label: 'Jour', kind: 'date' },
              { key: 'group', label: 'Groupe', kind: 'link', target: groups },
              {
                key: 'cap',
                label: 'Plafond du groupe',
                kind: 'rollup',
                from: { link: 'group' },
                op: 'max',
                of: 'cap',
              },
              {
                key: 'share',
                label: 'Part',
                kind: 'formula',
                expr: 'amount / cap',
                decimals: 2,
                style: 'percent',
              },
            ],
          },
        },
      ]);
      expect(l.state).toBe('applied');
      lines = l.effects[0].id;
      const up = await change([
        {
          op: 'type.update',
          type: groups,
          values: {
            name: 'Groupes',
            fields: [
              { key: 'title', label: 'Titre', kind: 'text' },
              { key: 'cap', label: 'Plafond', kind: 'money' },
              {
                key: 'total',
                label: 'Total',
                kind: 'rollup',
                from: { type: lines, link: 'group' },
                op: 'sum',
                of: 'amount',
                signed: true,
              },
              {
                key: 'n',
                label: 'Lignes',
                kind: 'rollup',
                from: { type: lines, link: 'group' },
                op: 'count',
              },
              {
                key: 'last',
                label: 'Dernière',
                kind: 'rollup',
                from: { type: lines, link: 'group' },
                op: 'max',
                of: 'day',
                display: 'relative',
              },
              { key: 'left', label: 'Reste', kind: 'formula', expr: 'cap - total' },
            ],
          },
        },
      ]);
      expect(up.state).toBe('applied');
    });

    afterAll(async () => {
      await db?.end();
      await test?.drop();
    });

    const entry = async (id: string) =>
      json(await call('GET', `/v1/spaces/${space}/entries/${id}`));

    it('sums, counts and finds the latest of the lines pointing to a group, exactly (C1, C2, C3)', async () => {
      const group = (
        await change([{ op: 'entry.create', type: groups, values: { title: 'A', cap: '100.00' } }])
      ).effects[0].id;
      const ids: string[] = [];
      for (const [amount, day] of [
        ['10.10', '2026-12-01'],
        ['20.20', '2026-12-09'],
        ['0.03', '2026-11-30'],
      ]) {
        const made = await change([
          { op: 'entry.create', type: lines, values: { title: amount, amount, day, group } },
        ]);
        ids.push(made.effects[0].id);
      }
      let read = await entry(group);
      expect(read.entry.values).toMatchObject({
        total: { amount: '30.33', currency: 'EUR' },
        n: 3,
        last: '2026-12-09',
        left: { amount: '69.67', currency: 'EUR' },
      });
      expect(read.entry.provenance.total).toEqual({ how: 'computed' });
      // C1: the lines pointing here.
      expect(read.linkedHere).toEqual([
        {
          typeId: lines,
          field: 'group',
          entries: expect.arrayContaining([expect.objectContaining({ id: ids[0] })]),
          total: 3,
        },
      ]);
      expect(read.linkedHere[0].entries).toHaveLength(3);
      // C3: the line reads its group's cap through its own link, and a formula over it.
      const line = await entry(ids[0]!);
      expect(line.entry.values).toMatchObject({
        cap: { amount: '100.00', currency: 'EUR' },
        share: 0.101,
      });
      // C2: a deletion and its undo move the sum.
      const gone = await change([{ op: 'entry.delete', entry: ids[1] }]);
      read = await entry(group);
      expect(read.entry.values.total).toEqual({ amount: '10.13', currency: 'EUR' });
      expect((await call('POST', `/v1/spaces/${space}/changes/${gone.id}/undo`)).status).toBe(200);
      read = await entry(group);
      expect(read.entry.values.total).toEqual({ amount: '30.33', currency: 'EUR' });
      // The list gives the same values.
      const list = (await json(await call('GET', `/v1/spaces/${space}/entries?type=${groups}`)))
        .entries as Json[];
      expect(list.find((e) => e.id === group)!.values.n).toBe(3);
    });

    it('reads only the linked entries that meet the conditions (spec 041, C5, C6)', async () => {
      const step = [
        { key: 'title', label: 'Titre', kind: 'text' },
        { key: 'cost', label: 'Coût', kind: 'money' },
        { key: 'ok', label: 'Fait', kind: 'checkbox' },
      ];
      const parent = (
        await change([
          {
            op: 'type.create',
            type: { name: 'Pères', fields: [{ key: 'title', label: 'Titre', kind: 'text' }] },
          },
        ])
      ).effects[0].id;
      const child = (
        await change([
          {
            op: 'type.create',
            type: {
              name: 'Pas',
              fields: [...step, { key: 'of', label: 'De', kind: 'link', target: parent }],
            },
          },
        ])
      ).effects[0].id;
      const from = { type: child, link: 'of' };
      const where = { match: 'all', rules: [{ field: 'ok', op: 'checked' }] };
      const shape = (more: Json[]) => ({
        ops: [
          {
            op: 'type.update',
            type: parent,
            values: { fields: [{ key: 'title', label: 'Titre', kind: 'text' }, ...more] },
          },
        ],
      });
      const read = { label: 'X', kind: 'rollup', from };
      for (const bad of [
        { key: 'x', ...read, op: 'share' },
        {
          key: 'x',
          ...read,
          op: 'count',
          where: { match: 'all', rules: [{ field: 'no', op: 'checked' }] },
        },
        {
          key: 'x',
          ...read,
          op: 'count',
          where: { match: 'all', rules: [{ field: 'of.title', op: 'filled' }] },
        },
      ]) {
        const r = await call('POST', `/v1/spaces/${space}/changes`, shape([bad]));
        expect(r.status).toBe(400);
        expect(JSON.stringify(await json(r))).toContain('rollup_where');
      }
      await change(
        shape([
          { key: 'done', label: 'Faits', kind: 'rollup', from, op: 'count', where },
          { key: 'spent', label: 'Payé', kind: 'rollup', from, op: 'sum', of: 'cost', where },
          { key: 'part', label: 'Avancement', kind: 'rollup', from, op: 'share', where },
        ]).ops,
      );
      const top = (await change([{ op: 'entry.create', type: parent, values: { title: 'P' } }]))
        .effects[0].id;
      expect((await entry(top)).entry.values).toMatchObject({ done: 0 });
      expect((await entry(top)).entry.values.part).toBeUndefined();
      const made = await change(
        [
          ['10.10', true],
          ['0.03', true],
          ['5.00', false],
          ['7.00', undefined],
        ].map(([cost, ok], i) => ({
          op: 'entry.create',
          type: child,
          values: { title: `S${i}`, cost, of: top, ...(ok === undefined ? {} : { ok }) },
        })),
      );
      expect((await entry(top)).entry.values).toMatchObject({
        done: 2,
        spent: { amount: '10.13', currency: 'EUR' },
        part: 50,
      });
      // A tick moves the share, its undo moves it back.
      const tick = await change([
        { op: 'entry.update', entry: made.effects[2].id, values: { ok: true } },
      ]);
      expect((await entry(top)).entry.values).toMatchObject({ done: 3, part: 75 });
      await call('POST', `/v1/spaces/${space}/changes/${tick.id}/undo`);
      expect((await entry(top)).entry.values).toMatchObject({ done: 2, part: 50 });
      // The field the condition reads is removed: no value, never a false count.
      await call('POST', `/v1/spaces/${space}/changes`, {
        ops: [
          {
            op: 'type.update',
            type: child,
            values: {
              fields: [step[0], step[1], { key: 'of', label: 'De', kind: 'link', target: parent }],
            },
          },
        ],
      });
      const after = (await entry(top)).entry.values;
      expect(after.done).toBeUndefined();
      expect(after.part).toBeUndefined();
    });

    it('gives an empty group a zero sum and no latest date', async () => {
      const group = (await change([{ op: 'entry.create', type: groups, values: { title: 'B' } }]))
        .effects[0].id;
      const read = await entry(group);
      expect(read.entry.values.total).toEqual({ amount: '0.00', currency: 'EUR' });
      expect(read.entry.values.n).toBe(0);
      expect(read.entry.values.last).toBeUndefined();
      expect(read.entry.values.left).toBeUndefined();
      expect(read.linkedHere).toEqual([]);
    });

    it('refuses to write a computed value (C6)', async () => {
      const r = await call('POST', `/v1/spaces/${space}/changes`, {
        ops: [{ op: 'entry.create', type: groups, values: { title: 'C', total: '5.00' } }],
      });
      expect(r.status).toBe(400);
      expect((await json(r)).error.code).toBe('value_computed');
    });

    it('refuses a broken formula, a loop and a rollup without its link, naming the field (C5)', async () => {
      for (const [field, code] of [
        [{ key: 'bad', label: 'X', kind: 'formula', expr: 'cap *' }, 'field_formula_syntax'],
        [
          { key: 'bad', label: 'X', kind: 'formula', expr: 'nothing + 1' },
          'field_formula_unknown_field',
        ],
        [
          {
            key: 'bad',
            label: 'X',
            kind: 'rollup',
            from: { type: lines, link: 'title' },
            op: 'count',
          },
          'field_rollup_link',
        ],
        [
          {
            key: 'bad',
            label: 'X',
            kind: 'rollup',
            from: { type: lines, link: 'group' },
            op: 'sum',
            of: 'title',
          },
          'field_rollup_of',
        ],
      ] as const) {
        const r = await call('POST', `/v1/spaces/${space}/changes`, {
          ops: [
            {
              op: 'type.update',
              type: groups,
              values: {
                name: 'Groupes',
                fields: [{ key: 'title', label: 'Titre', kind: 'text' }, field],
              },
            },
          ],
        });
        expect(r.status, code).toBe(400);
        const body = await json(r);
        expect(body.error.code).toBe(code);
        expect(body.error.details?.key ?? body.error.key).toBe('bad');
      }
    });
  },
);
