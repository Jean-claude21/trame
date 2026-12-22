import { entryName } from '@trame/contracts';
import { zipSync, strToU8, type Zippable } from 'fflate';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { listPeople } from '@trame/spaces';
import { driveDisconnect, fileContent, type Originals } from '@trame/files';
import {
  entryMarkdown,
  safeName,
  skillMarkdown,
  TEXTS,
  uniqueNames,
  type Field,
  type Locale,
} from './domain.ts';

/** Originals put in one export, at most: beyond, the files are listed but not copied. */
const ORIGINALS_BUDGET = 250 * 1024 * 1024;

/** The words that confirm a deletion, as the console asks for them. */
export const DELETE_WORDS = ['SUPPRIMER', 'DELETE'] as const;

interface SpaceRow {
  id: string;
  name: string;
}

/**
 * Everything the person can read, as one `.zip` of Markdown (spec 011): a folder per space, a
 * sheet per entry by app and collection, the history and the originals Trame can read.
 */
export async function exportArchive(
  db: Database,
  originals: Originals,
  account: Account,
  now = new Date(),
): Promise<{ bytes: Uint8Array; name: string }> {
  const locale: Locale = account.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[locale];
  const day = now.toISOString().slice(0, 10);
  const tree: Zippable = {};
  let budget = ORIGINALS_BUDGET;

  const spaces = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<SpaceRow>(
          `select s.id, s.name from spaces s join members m on m.space_id = s.id
           where m.account_id = $1 order by s.kind desc, s.name`,
          [account.id],
        )
      ).rows,
  );
  const spaceFolder = uniqueNames();
  const folders: string[] = [];

  for (const space of spaces) {
    const root = spaceFolder(safeName(space.name, 'Trame'));
    folders.push(root);
    const data = await withAccount(db, account.id, async (c) => {
      const q = <T extends object>(sql: string) => c.query<T>(sql, [space.id]).then((r) => r.rows);
      return {
        apps: await q<{ id: string; name: string; description: string; hue: number | null }>(
          'select id, name, description, hue from apps where space_id = $1 order by position, created_at, id',
        ),
        types: await q<{
          id: string;
          appId: string | null;
          name: string;
          aliases: string[];
          description: string;
          fields: Field[];
          templates: unknown;
        }>(
          `select id, app_id as "appId", name, aliases, description, fields, templates
           from types where space_id = $1 order by created_at, id`,
        ),
        views: await q<{ id: string }>(
          `select id, app_id as "appId", type_id as "typeId", name, kind, filter, tables, mode, pinned
           from views where space_id = $1 order by position, created_at, id`,
        ),
        skills: await q<{ id: string; name: string; description: string; body: string }>(
          'select id, name, description, body from skills where space_id = $1 order by lower(name)',
        ),
        entries: await q<{
          id: string;
          typeId: string;
          values: Record<string, unknown>;
          provenance: Record<string, unknown>;
          createdAt: Date;
          updatedAt: Date;
        }>(
          `select id, type_id as "typeId", values, provenance, created_at as "createdAt",
             updated_at as "updatedAt"
           from entries where space_id = $1 and deleted_at is null order by created_at, id`,
        ),
        files: await q<{ id: string; name: string; mime: string; size: string }>(
          'select id, name, mime, size from files where space_id = $1 and forgotten_at is null order by created_at, id',
        ),
        routines: await q<{
          when: unknown;
          what: unknown;
          where: string;
          timeZone: string;
          paused: boolean;
        }>(
          `select schedule as "when", action as "what", channel as "where", time_zone as "timeZone",
             paused
           from routines where space_id = $1 order by created_at, id`,
        ),
        changes: await q<{
          createdAt: Date;
          actor: string;
          access: string | null;
          via: string;
          state: keyof (typeof TEXTS)['fr']['states'];
          said: string;
          ops: { op: string; values?: Record<string, unknown>; name?: string }[];
        }>(
          `select created_at as "createdAt", actor, access, via, state, said, ops
           from changes where space_id = $1 order by created_at desc, id limit 5000`,
        ),
      };
    });

    // Originals first: entries link to them by their place in the export.
    const fileName = uniqueNames();
    const filePlace = new Map<string, string>();
    const missing: string[] = [];
    for (const file of data.files) {
      const name = fileName(safeName(file.name, 'file'));
      const size = Number(file.size);
      if (size > budget) {
        missing.push(name);
        continue;
      }
      try {
        const content = await fileContent(db, originals, account, space.id, file.id);
        tree[`${root}/${t.files}/${name}`] = [content.bytes, { level: 0 }];
        budget -= content.bytes.length;
        filePlace.set(file.id, `${t.files}/${name}`);
      } catch {
        missing.push(name);
      }
    }
    if (missing.length)
      tree[`${root}/${t.files}/_${t.missing}.md`] = strToU8(
        `# ${t.missing}\n\n${missing.map((n) => `- ${n}`).join('\n')}\n`,
      );

    const people = new Map((await listPeople(db, space.id)).map((p) => [p.id, p.name]));
    const titles = new Map(data.entries.map((e) => [e.id, entryName(e.values)]));
    const appName = new Map(data.apps.map((a) => [a.id, a.name]));
    const typeById = new Map(data.types.map((ty) => [ty.id, ty]));
    const names = new Map<string, (n: string) => string>();
    for (const entry of data.entries) {
      const type = typeById.get(entry.typeId);
      const app = type?.appId ? (appName.get(type.appId) ?? null) : null;
      // A collection on its own is a folder at the top; one in an app, a folder in the app's.
      const collection = safeName(type?.name ?? '', t.untitled);
      const dir = app ? `${safeName(app, t.untitled)}/${collection}` : collection;
      const depth = dir.split('/').length;
      const back = '../'.repeat(depth);
      if (!names.has(dir)) names.set(dir, uniqueNames());
      // Without a title, the date tells sheets apart.
      const label =
        typeof entry.values.title === 'string'
          ? entry.values.title
          : `${entry.createdAt.toISOString().slice(0, 10)} ${titles.get(entry.id) ?? ''}`;
      const file = names.get(dir)!(`${safeName(label, t.untitled)}.md`);
      tree[`${root}/${dir}/${file}`] = strToU8(
        entryMarkdown(
          {
            ...entry,
            createdAt: entry.createdAt.toISOString(),
            updatedAt: entry.updatedAt.toISOString(),
          },
          type ?? null,
          app,
          {
            bool: (v) => (v ? t.yes : t.no),
            entryTitle: (id) => titles.get(id),
            personName: (id) => people.get(id),
            filePath: (id) => {
              const place = filePlace.get(id);
              return place ? `${back}${place}` : undefined;
            },
          },
          locale,
        ),
      );
    }

    const history = data.changes.map((ch) => {
      const what = ch.ops
        .map((op) => {
          const title = op.values?.title ?? op.values?.text ?? op.name;
          return typeof title === 'string' && title ? `${op.op} « ${title} »` : op.op;
        })
        .join(', ');
      const who = ch.actor || t.deleted;
      const said = ch.said ? ` — « ${ch.said} »` : '';
      return `- ${ch.createdAt.toISOString().slice(0, 16).replace('T', ' ')} · ${who}${
        ch.access ? ` (${ch.access})` : ''
      } · ${ch.via} · ${t.states[ch.state]} · ${what}${said}`;
    });
    if (data.routines.length)
      tree[`${root}/${t.routines}.md`] = strToU8(
        `# ${t.routines}\n\n${data.routines.map((r) => `- ${JSON.stringify(r)}`).join('\n')}\n`,
      );
    tree[`${root}/${t.history}.md`] = strToU8(`# ${t.history}\n\n${history.join('\n')}\n`);

    // Each skill as the SKILL.md any assistant reads (spec 024).
    const skillName = uniqueNames();
    for (const skill of data.skills)
      tree[`${root}/${t.skills}/${skillName(`${safeName(skill.name, t.untitled)}.SKILL.md`)}`] =
        strToU8(skillMarkdown(skill));

    // Everything as kept, with nothing lost to a reading (spec 027): ids, fields, raw values.
    tree[`${root}/trame.json`] = strToU8(
      JSON.stringify(
        {
          format: 'trame-export',
          version: 1,
          exportedAt: now.toISOString(),
          space: { id: space.id, name: space.name },
          apps: data.apps,
          collections: data.types,
          views: data.views,
          skills: data.skills,
          routines: data.routines,
          entries: data.entries,
          files: data.files.map((f) => ({
            ...f,
            size: Number(f.size),
            place: filePlace.get(f.id) ?? null,
          })),
        },
        null,
        2,
      ),
    );
  }

  tree['README.md'] = strToU8(t.readme(day, folders));
  return { bytes: zipSync(tree, { level: 6 }), name: `trame-export-${day}.zip` };
}

/**
 * Deletes the account (spec 011), once the person wrote the word. Spaces where they are alone go
 * with it; elsewhere they leave, and their name leaves the history. Refused while they are the
 * last owner of a space others share: it would be left without anyone to run it.
 */
export async function deleteAccount(
  db: Database,
  originals: Originals,
  account: Account,
  confirm: string,
): Promise<{ removedSpaces: number; leftSpaces: number }> {
  if (!(DELETE_WORDS as readonly string[]).includes(confirm.trim()))
    throw new AppError('confirm_mismatch', 400);

  const check = async (c: Parameters<Parameters<typeof withSystem>[1]>[0]) => {
    const rows = (
      await c.query<{ id: string; name: string; role: string; members: number; owners: number }>(
        `select s.id, s.name, m.role,
           (select count(*)::int from members x where x.space_id = s.id) as members,
           (select count(*)::int from members x where x.space_id = s.id and x.role = 'owner') as owners
         from members m join spaces s on s.id = m.space_id where m.account_id = $1`,
        [account.id],
      )
    ).rows;
    const blocked = rows.filter((r) => r.members > 1 && r.role === 'owner' && r.owners === 1);
    if (blocked.length)
      throw new AppError('account_last_owner', 409, { spaces: blocked.map((r) => r.name) });
    return rows;
  };
  // Checked before anything is undone, then again inside the deletion.
  await withSystem(db, check);
  await driveDisconnect(db, originals, account);

  const { refs, removed, left } = await withSystem(db, async (c) => {
    const rows = await check(c);
    const alone = rows.filter((r) => r.members === 1).map((r) => r.id);
    const refs = (
      await c.query<{ ref: string }>(
        "select ref from files where space_id = any($1::uuid[]) and store = 'local'",
        [alone],
      )
    ).rows.map((r) => r.ref);
    await c.query('delete from spaces where id = any($1::uuid[])', [alone]);
    await c.query('delete from members where account_id = $1', [account.id]);
    // The history of the spaces that stay keeps what was done, not who the person was.
    await c.query("update changes set actor = '' where account_id = $1", [account.id]);
    await c.query('delete from uploads where account_id = $1', [account.id]);
    // The person's own journal lines go too (privacy page: « tant que ton compte existe »).
    await c.query("select set_config('trame.erasing', $1, true)", [account.id]);
    await c.query('delete from journal where account_id = $1', [account.id]);
    await c.query("select set_config('trame.erasing', '', true)");
    await recordJournal(c, {
      // No name, no address: only that an account was deleted, and when.
      accountId: null,
      actor: 'trame',
      kind: 'account.deleted',
      subject: account.id,
      data: { removedSpaces: alone.length, leftSpaces: rows.length - alone.length },
    });
    await c.query('delete from accounts where id = $1', [account.id]);
    return { refs, removed: alone.length, left: rows.length - alone.length };
  });

  if (originals.kind === 'local' && originals.local.remove)
    for (const ref of refs) await originals.local.remove(ref).catch(() => undefined);
  return { removedSpaces: removed, leftSpaces: left };
}
