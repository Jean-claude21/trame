import { withSystem, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { requireRole } from '@trame/spaces';
import { readEntry, submitChange } from '@trame/entries';
import { dropFile, fileContent } from '@trame/files';
import { clockAt } from '@trame/routines';
import {
  Settings,
  Sending,
  MAX_SENT,
  Written,
  Compose,
  writingFor,
  words,
  WRITE_TOOL,
} from './domain.ts';
import { TEXTS } from './texts.ts';
import {
  type MailDeps,
  type Item,
  itemOf,
  settingsOf,
  boxOf,
  ask,
  sent,
  open,
  answering,
} from './application.ts';
import { propose } from './sorting.ts';
import { openMail } from './reading.ts';

/** Put away or back, tied to an entry, or its sender silenced. */
export async function patchMail(
  deps: MailDeps,
  account: Account,
  id: string,
  said: Record<string, unknown>,
): Promise<Item> {
  const { db } = deps;
  const item = await itemOf(deps, account, id);
  if (said.state === 'open' || said.state === 'done')
    await withSystem(db, (c) =>
      c.query('update mail_items set state = $2, opened_at = now() where id = $1', [
        id,
        said.state,
      ]),
    );
  if (said.never === true) {
    const { rule } = await settingsOf(db, account);
    const line = TEXTS[account.locale].never(item.from || item.name);
    if (!rule.includes(line))
      await setMail(deps, account, { rule: `${rule}\n${line}`.trim().slice(-2000) });
    await withSystem(db, (c) =>
      c.query(`update mail_items set state = 'done' where account_id = $1 and sender = $2`, [
        account.id,
        item.from,
      ]),
    );
  }
  if (said.entry === null || typeof said.entry === 'string') {
    if (said.entry) await readEntry(db, account, item.spaceId, said.entry);
    await withSystem(db, (c) =>
      c.query(
        `update mail_items set entry_id = $2, maybe = '{}',
           change_id = case when entry_id is distinct from $2 then null else change_id end
         where id = $1`,
        [id, said.entry],
      ),
    );
    await propose(deps, account, id);
  }
  return itemOf(deps, account, id);
}

export async function setMail(deps: MailDeps, account: Account, input: unknown) {
  const parsed = Settings.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_input', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const { rule, box } = parsed.data;
  if (box) await boxOf(deps, account, box);
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into mail_settings (account_id, rule, box) values ($1, coalesce($2, ''), $3)
       on conflict (account_id) do update set rule = coalesce($2, mail_settings.rule),
         box = case when $4 then $3 else mail_settings.box end`,
      [account.id, rule ?? null, box ?? null, box !== undefined],
    ),
  );
  return settingsOf(deps.db, account);
}

/** Puts a file of a message among the files of the space. */
export async function keepFile(deps: MailDeps, account: Account, id: string, n: number) {
  const item = await itemOf(deps, account, id);
  const { tool, way } = await boxOf(deps, account, item.box);
  if (!way.file) throw new AppError('mail_file_elsewhere', 409);
  const file = JSON.parse(
    await ask(deps, account, item.spaceId, tool, way.file(item.messageId, n)),
  ) as { name: string; type: string; content: string };
  const dropped = await dropFile(deps.db, deps.originals, account, item.spaceId, {
    name: file.name,
    mime: file.type,
    bytes: new Uint8Array(Buffer.from(file.content, 'base64')),
  });
  if ('duplicate' in dropped) return { file: dropped.duplicate, name: file.name, known: true };
  const change = await submitChange(deps.db, account, item.spaceId, {
    via: 'console',
    said: item.subject.slice(0, 200),
    ops: [{ op: 'file.add', upload: dropped.upload }],
  });
  const added = change.effects.find((e) => e.kind === 'file.added');
  return { file: added?.id ?? null, name: file.name, known: false };
}

/** Sends a message from the mailbox named, now or at a time; its files are read as it leaves. */
export async function sendMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  input: unknown,
): Promise<unknown> {
  const parsed = Sending.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_mail', 400, { path: parsed.error.issues[0]?.path.join('.') });
  const ofScreen = parsed.data.key && `${account.id} ${parsed.data.key}`;
  if (!ofScreen) return leave(deps, account, spaceId, parsed.data);
  const same = sent.get(ofScreen);
  if (same) return same;
  const leaving = leave(deps, account, spaceId, parsed.data);
  sent.set(ofScreen, leaving);
  setTimeout(() => sent.delete(ofScreen), 10 * 60_000).unref();
  // Refused, nothing left: the same screen may try again.
  leaving.catch(() => sent.delete(ofScreen));
  return leaving;
}

async function leave(deps: MailDeps, account: Account, spaceId: string, said: Sending) {
  const { db } = deps;
  await requireRole(db, account.id, spaceId, 'apply');
  const { tool, way } = await boxOf(deps, account, said.box);
  if (!open({ tool })) throw new AppError('mailbox_closed', 409, { box: tool.name });
  const item = said.item ? await itemOf(deps, account, said.item) : null;
  // An answer belongs to the mailbox that received: another one does not hold the conversation.
  if (item && item.box !== said.box) throw new AppError('invalid_mail', 400, { path: 'box' });
  if (!item && !said.to.length) throw new AppError('invalid_mail', 400, { path: 'to' });
  let size = 0;
  for (const id of said.files) {
    size += (await fileContent(db, deps.originals, account, spaceId, id)).bytes.length;
    if (size > MAX_SENT) throw new AppError('files_too_large', 413, { max: MAX_SENT });
  }
  const what = way.send({
    to: said.to,
    cc: said.cc,
    subject: said.subject || (item ? answering(item.subject) : ''),
    body: said.body,
    ...(item ? { answers: item.messageId } : {}),
    attachments: said.files.map((id) => ({
      filename: `{file:${id}:name}`,
      mimeType: `{file:${id}:type}`,
      content: `{file:${id}:content}`,
    })),
  });
  const why = TEXTS[account.locale]
    .send(said.to[0] ?? (item?.name || item?.from || ''))
    .slice(0, 120);
  const done = () =>
    item &&
    withSystem(db, (c) => c.query(`update mail_items set state = 'done' where id = $1`, [item.id]));
  if (said.at) {
    const change = await submitChange(db, account, spaceId, {
      via: 'console',
      said: why,
      ops: [
        {
          op: 'routine.create',
          routine: {
            when: { kind: 'moments', moments: [{ at: said.at }] },
            what: { kind: 'act', name: why, tool: tool.id, ...what },
            timeZone: said.timeZone,
          },
        },
      ],
    });
    await done();
    return { state: 'scheduled', at: said.at, change: change.id, box: tool.name };
  }
  await ask(deps, account, spaceId, tool, what, why);
  await done();
  return { state: 'sent', box: tool.name };
}

/** The AI writes: whom to, the words, and the files it found for it. Nothing leaves. */
export async function writeMail(
  deps: MailDeps,
  account: Account,
  spaceId: string,
  timeZone: string,
  input: unknown,
): Promise<Omit<Written, 'files'> & { files: { id: string; name: string }[] }> {
  if (!deps.look) throw new AppError('assistant_unavailable', 409);
  const parsed = Compose.safeParse(input);
  if (!parsed.success)
    throw new AppError('invalid_input', 400, { path: parsed.error.issues[0]?.path.join('.') });
  await requireRole(deps.db, account.id, spaceId, 'read');
  const { said, item: id, body } = parsed.data;
  const answered = id ? await openMail(deps, account, id) : null;
  let written: Awaited<ReturnType<typeof writeMail>> | null = null;
  await deps
    .look({
      accountId: account.id,
      spaceId,
      timeZone,
      among: [],
      text: writingFor({
        said,
        body,
        name: account.name ?? '',
        today: clockAt(new Date(), timeZone).slice(0, 10),
        answered: answered && {
          from: `${answered.item.name} <${answered.item.from}>`,
          subject: answered.item.subject,
          text: words(answered.text || answered.item.summary, 6000),
          entry: answered.item.entry?.id ?? null,
        },
      }),
      own: {
        def: WRITE_TOOL,
        run: async (args) => {
          const one = Written.safeParse(args);
          if (!one.success)
            return `Not kept: ${one.error.issues[0]?.path.join('.')} ${one.error.issues[0]?.message}. Hand it over again.`;
          const files: { id: string; name: string }[] = [];
          for (const file of new Set(one.data.files)) {
            const real = await fileContent(deps.db, deps.originals, account, spaceId, file).catch(
              () => null,
            );
            if (!real)
              return `Not kept: no file ${file}. Give the id of a file that find showed, or none, and do not write that it is joined.`;
            files.push({ id: file, name: real.name });
          }
          written = { ...one.data, files };
          return 'Kept. Stop here.';
        },
      },
    })
    .catch((error: unknown) => {
      if (!written) throw error;
    });
  if (!written) throw new AppError('mail_not_written', 502);
  return written;
}
