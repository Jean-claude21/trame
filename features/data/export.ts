import { zipSync, strToU8, type Zippable } from 'fflate';
import { AppError, withAccount, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { entriesNow } from '@trame/entries';
import { listPeople } from '@trame/spaces';
import { fileContent, type Originals } from '@trame/files';
import { entrySheets, listTables, skillSheets, type SkillRow } from './sheets.ts';
import {
  safeName,
  TEXTS,
  uniqueNames,
  WHOLE,
  type ExportChoice,
  type Field,
  type Locale,
} from './domain.ts';

/** Originals put in one export, at most: beyond, the files are listed but not copied. */
const ORIGINALS_BUDGET = 250 * 1024 * 1024;

interface SpaceRow {
  id: string;
  name: string;
}

/**
 * What the person can read, as one `.zip` (spec 011): a folder per space, a sheet per entry by app
 * and collection, the history and the originals Trame can read. They may ask for some lists only,
 * each in Markdown, as a table, or both (spec 128).
 */
export async function exportArchive(
  db: Database,
  originals: Originals,
  account: Account,
  choice: ExportChoice = WHOLE,
  now = new Date(),
): Promise<{ bytes: Uint8Array; name: string }> {
  const locale: Locale = account.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[locale];
  const day = now.toISOString().slice(0, 10);
  const tree: Zippable = {};
  let budget = ORIGINALS_BUDGET;

  const all = await withAccount(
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
  const spaces = choice.space ? all.filter((s) => s.id === choice.space) : all;
  if (!spaces.length && choice.space) throw new AppError('not_found', 404);
  const wanted = (typeId: string, kind: 'md' | 'csv') => {
    const format = choice.lists ? choice.lists.get(typeId) : choice.format;
    return format === kind || format === 'both';
  };
  const spaceFolder = uniqueNames();
  const folders: string[] = [];

  for (const space of spaces) {
    const root = spaceFolder(safeName(space.name, 'Trame'));
    folders.push(root);
    const data = await withAccount(db, account.id, async (c) => {
      const q = <T extends object>(sql: string) => c.query<T>(sql, [space.id]).then((r) => r.rows);
      return {
        apps: await q<{
          id: string;
          name: string;
          description: string;
          hue: number | null;
          icon: string | null;
        }>(
          'select id, name, description, hue, icon from apps where space_id = $1 order by position, created_at, id',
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
        skills: await q<SkillRow>(
          'select id, name, description, body, category from skills where space_id = $1 order by lower(name)',
        ),
        habits: await q<{ text: string }>(
          'select text from habits where space_id = $1 order by created_at, id',
        ),
        looks: await q<{ key: string; icons: string[]; hue: number | null }>(
          'select key, icons, hue from looks where space_id = $1 and own order by key',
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
          where: string | string[];
          timeZone: string;
          paused: boolean;
        }>(
          `select schedule as "when", action as "what", coalesce(to_jsonb(channels), to_jsonb(channel)) as "where",
             time_zone as "timeZone",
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

    const asked = (typeId: string) => wanted(typeId, 'md') || wanted(typeId, 'csv');
    // With their totals and formulas, as the screen shows them; `trame.json` keeps them as stored.
    const ids = data.entries.filter((e) => asked(e.typeId)).map((e) => e.id);
    const shown = new Map(
      (await entriesNow(db, account, space.id, ids)).map((e) => [e.id, e.values]),
    );
    const held = {
      ...data,
      entries: data.entries.map((e) => ({ ...e, values: shown.get(e.id) ?? e.values })),
    };
    // Some lists only: the files their entries hold, and no other.
    const text = choice.rest
      ? ''
      : JSON.stringify(held.entries.filter((e) => asked(e.typeId)).map((e) => e.values));
    const files = choice.rest ? data.files : data.files.filter((f) => text.includes(f.id));

    // Originals first: entries link to them by their place in the export.
    const fileName = uniqueNames();
    const filePlace = new Map<string, string>();
    const missing: string[] = [];
    for (const file of files) {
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
    const sheets = entrySheets(
      held,
      people,
      locale,
      (id, depth) => {
        const place = filePlace.get(id);
        return place ? `${'../'.repeat(depth)}${place}` : undefined;
      },
      (typeId) => wanted(typeId, 'md'),
    );
    const fileNames = new Map(data.files.map((f) => [f.id, f.name]));
    const tables = listTables(
      held,
      people,
      locale,
      (id) => filePlace.get(id)?.split('/').pop() ?? fileNames.get(id),
      (typeId) => wanted(typeId, 'csv'),
    );
    for (const sheet of [...sheets, ...tables])
      tree[[root, ...sheet.path, sheet.name].join('/')] = strToU8(sheet.text);
    if (!choice.rest) continue;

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

    for (const sheet of skillSheets(data.skills, locale))
      tree[[root, ...sheet.path, sheet.name].join('/')] = strToU8(sheet.text);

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
          habits: data.habits.map((h) => h.text),
          looks: data.looks,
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

  const name = `trame-export-${day}.zip`;
  const readme = strToU8(t.readme(day, folders));
  // Some lists only: what was asked, and the page of words when they hold nothing yet.
  if (!choice.rest)
    return {
      bytes: zipSync(Object.keys(tree).length ? tree : { 'README.md': readme }, { level: 6 }),
      name,
    };

  // What Trame says of their mail (spec 095); the messages themselves stay in their mailboxes.
  const mail = choice.space
    ? []
    : await withAccount(
        db,
        account.id,
        async (c) =>
          (
            await c.query<Record<string, unknown>>(
              `select m.sent_at as date, m.sender as "from", m.sender_name as name, m.subject, m.kind, m.summary,
             m.draft, m.state, m.entry_id as entry, t.name as mailbox
           from mail_items m join tools t on t.id = m.tool_id where m.account_id = $1 order by m.sent_at`,
              [account.id],
            )
          ).rows,
      );
  if (mail.length) tree['mail.json'] = strToU8(JSON.stringify(mail, null, 2));

  tree['README.md'] = readme;
  return { bytes: zipSync(tree, { level: 6 }), name };
}
