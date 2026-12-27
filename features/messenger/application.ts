import { createHash, randomInt } from 'node:crypto';
import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import { accountById, type Account } from '@trame/accounts';
import { ensurePersonalSpace, listSpaces, roleIn } from '@trame/spaces';
import { submitChange } from '@trame/entries';
import { dropFile, type Originals } from '@trame/files';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  CODE_MINUTES,
  MAX_DOWNLOAD,
  MessengerSettings,
  movedBy,
  repliesFor,
  type Incoming,
  type Messenger,
} from './domain.ts';
import { moveKept, noteIn, placesFor } from './moving.ts';

const hash = (code: string) => createHash('sha256').update(code.trim().toUpperCase()).digest('hex');

export interface MessengerStatus {
  configured: boolean;
  bot: string | null;
  linked: boolean;
  space: string | null;
}

export async function messengerStatus(
  db: Database,
  messenger: Messenger | null,
  account: Account,
): Promise<MessengerStatus> {
  const link = await withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<{ space_id: string | null }>(
          'select space_id from messenger_links where account_id = $1',
          [account.id],
        )
      ).rows[0],
  );
  return {
    configured: Boolean(messenger),
    bot: messenger?.name ?? null,
    linked: Boolean(link),
    space: link?.space_id ?? null,
  };
}

/** A new one-time code (the previous ones of this account stop working). */
export async function newLinkCode(
  db: Database,
  messenger: Messenger | null,
  account: Account,
): Promise<{ code: string; link: string; expiresAt: Date }> {
  if (!messenger) throw new AppError('messenger_unavailable', 409);
  const code = Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
  ).join('');
  const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000);
  await withAccount(db, account.id, async (c) => {
    await c.query('delete from messenger_codes where account_id = $1', [account.id]);
    await c.query(
      'insert into messenger_codes (code_hash, account_id, expires_at) values ($1, $2, $3)',
      [hash(code), account.id, expiresAt],
    );
  });
  return { code, link: `https://t.me/${messenger.name}?start=${code}`, expiresAt };
}

/** Where messages arrive: a space the person belongs to (with the right to propose). */
export async function setMessengerSpace(db: Database, account: Account, body: unknown) {
  const parsed = MessengerSettings.safeParse(body);
  if (!parsed.success) throw new AppError('invalid_input', 400);
  const role = await roleIn(db, account.id, parsed.data.space);
  if (!role || role === 'read') throw new AppError('space_not_found', 404);
  const done = await withAccount(db, account.id, (c) =>
    c.query('update messenger_links set space_id = $2 where account_id = $1', [
      account.id,
      parsed.data.space,
    ]),
  );
  if (!done.rowCount) throw new AppError('messenger_not_linked', 409);
}

export async function unlinkMessenger(db: Database, account: Account): Promise<void> {
  await withAccount(db, account.id, async (c) => {
    await c.query('delete from messenger_links where account_id = $1', [account.id]);
    await c.query('delete from messenger_codes where account_id = $1', [account.id]);
  });
}

/** The chat linked to an account, for routines (null: not linked). */
export async function chatOf(db: Database, accountId: string): Promise<string | null> {
  return withSystem(
    db,
    async (c) =>
      (
        await c.query<{ chat_id: string }>(
          'select chat_id from messenger_links where account_id = $1',
          [accountId],
        )
      ).rows[0]?.chat_id ?? null,
  );
}

/** `202612242105`: tells apart the photos and recordings of a day. */
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

/** « à 21:00 », « demain à 21:00 » or the day, on the clock of the person who set it. */
async function nextTidy(
  deps: ReceiveDeps,
  spaceId: string,
  account: Account,
): Promise<string | undefined> {
  const next = await deps.tidiedAt?.(spaceId);
  if (!next) return undefined;
  const french = account.locale === 'fr';
  const show = (options: Intl.DateTimeFormatOptions, date = next.at) =>
    new Intl.DateTimeFormat(french ? 'fr-FR' : 'en-GB', {
      ...options,
      timeZone: next.timeZone,
    }).format(date);
  const day = (date: Date) => show({ dateStyle: 'short' }, date);
  const when =
    day(next.at) === day(new Date())
      ? french
        ? 'aujourd’hui'
        : 'today'
      : show({ weekday: 'long', day: 'numeric', month: 'long' });
  return `${when} ${french ? 'à' : 'at'} ${show({ hour: '2-digit', minute: '2-digit' })}`;
}

/** Says where it was kept, with the other spaces a touch away. */
async function sayKept(
  deps: ReceiveDeps,
  chatId: string,
  account: Account,
  lines: string[],
  kept: { change: string; space: string; text: boolean } | null,
) {
  if (!lines.length) return;
  const places = kept ? await placesFor(deps.db, account, kept) : [];
  await deps.messenger.say(
    chatId,
    [...lines, ...(places.length ? [repliesFor(account.locale).elsewhere] : [])].join('\n'),
    ...(places.length ? [places] : []),
  );
}

export interface ReceiveDeps {
  db: Database;
  messenger: Messenger;
  originals: Originals;
  /** Writes out a message said aloud; null when this installation cannot. */
  hear?: (accountId: string, sound: { bytes: Uint8Array; mime: string }) => Promise<string | null>;
  /** When the notes of a space are next filed by themselves (spec 062). */
  tidiedAt?: (spaceId: string) => Promise<{ at: Date; timeZone: string } | null>;
  /** What a touched answer does (spec 083): what to say now, and the work that follows. */
  touched?: (
    accountId: string,
    data: string,
  ) => Promise<{ say: string; follow?: () => Promise<string> } | null>;
  onError?: ((error: unknown) => void) | undefined;
}

/**
 * One update from the webhook. Always answers (Telegram retries otherwise); the person hears what
 * happened from the bot. Returns what was done, for the tests.
 */
export async function receive(
  deps: ReceiveDeps,
  incoming: Incoming,
): Promise<
  'duplicate' | 'linked' | 'bad_code' | 'unknown' | 'no_space' | 'kept' | 'failed' | 'answered'
> {
  const { db, messenger } = deps;
  const first = await withSystem(db, async (c) => {
    const seen = await c.query(
      'insert into messenger_seen (update_id) values ($1) on conflict do nothing',
      [incoming.updateId],
    );
    // Old updates are forgotten after a week (Telegram never retries that long).
    await c.query("delete from messenger_seen where seen_at < now() - interval '7 days'");
    return seen.rowCount === 1;
  });
  if (!first) return 'duplicate';

  const linked = await withSystem(
    db,
    async (c) =>
      (
        await c.query<{ account_id: string; space_id: string | null }>(
          'select account_id, space_id from messenger_links where chat_id = $1',
          [incoming.chatId],
        )
      ).rows[0],
  );

  // `/start CODE` (from the link) or the code alone links this chat.
  const code = /^(?:\/start\s+)?([A-HJ-NP-Za-hj-np-z2-9]{6})$/.exec(incoming.text)?.[1];
  if (code && !incoming.file) {
    const owner = await withSystem(db, async (c) => {
      const found = (
        await c.query<{ account_id: string }>(
          'delete from messenger_codes where code_hash = $1 and expires_at > now() returning account_id',
          [hash(code)],
        )
      ).rows[0];
      return found?.account_id ?? null;
    });
    if (owner) {
      const account = await accountById(db, owner);
      if (!account) return 'bad_code';
      const space =
        linked?.account_id === owner && linked.space_id
          ? linked.space_id
          : await ensurePersonalSpace(db, account);
      await withSystem(db, async (c) => {
        await c.query('delete from messenger_links where chat_id = $1 or account_id = $2', [
          incoming.chatId,
          owner,
        ]);
        await c.query(
          'insert into messenger_links (account_id, chat_id, space_id) values ($1, $2, $3)',
          [owner, incoming.chatId, space],
        );
      });
      const name = (await listSpaces(db, account)).find((s) => s.id === space)?.name ?? '';
      await messenger.say(incoming.chatId, repliesFor(account.locale).linked(name));
      return 'linked';
    }
    if (!linked) {
      await messenger.say(incoming.chatId, repliesFor('fr').badCode);
      return 'bad_code';
    }
  }

  if (!linked) {
    await messenger.say(incoming.chatId, repliesFor('fr').unknown);
    return 'unknown';
  }
  const account = await accountById(db, linked.account_id);
  if (!account) return 'unknown';
  const say = repliesFor(account.locale);
  if (incoming.touched) {
    const { chatId, touched } = incoming;
    await messenger.settle?.(chatId, touched).catch((error: unknown) => deps.onError?.(error));
    const goes = movedBy(touched.data);
    if (goes) {
      const moved = await moveKept(db, account, goes.change, goes.space).catch((error: unknown) => {
        if (!(error instanceof AppError)) deps.onError?.(error);
        return null;
      });
      if (!moved) {
        await messenger.say(chatId, say.notMoved);
        return 'failed';
      }
      await sayKept(
        deps,
        chatId,
        account,
        [say.kept(moved.space.name, await nextTidy(deps, moved.space.id, account))],
        { ...moved, space: moved.space.id },
      );
      return 'answered';
    }
    const answer = await deps.touched?.(account.id, touched.data);
    if (!answer) return 'failed';
    await messenger.say(chatId, answer.say);
    // The messenger waits for no answer: what takes a while says itself once done.
    void answer
      .follow?.()
      .catch((error: unknown) => {
        deps.onError?.(error);
        return say.notDone;
      })
      .then((text) => messenger.say(chatId, text))
      .catch((error: unknown) => deps.onError?.(error));
    return 'answered';
  }
  const spaceId = linked.space_id;
  const role = spaceId ? await roleIn(db, account.id, spaceId) : null;
  if (!spaceId || !role || role === 'read') {
    await messenger.say(incoming.chatId, say.noSpace);
    return 'no_space';
  }
  const here = (await listSpaces(db, account)).find((s) => s.id === spaceId);
  const spaceName = here?.name ?? '';

  try {
    const ops: Record<string, unknown>[] = [];
    let keptName: string | null = null;
    let warning: string | null = null;
    let text = incoming.text;
    if (incoming.voice) {
      if (incoming.voice.size > MAX_DOWNLOAD) {
        await messenger.say(incoming.chatId, say.tooBig);
        return 'failed';
      }
      await messenger.working?.(incoming.chatId).catch(() => undefined);
      const bytes = await messenger.download(incoming.voice.id);
      const { mime } = incoming.voice;
      const heard = await (deps.hear?.(account.id, { bytes, mime }) ?? Promise.resolve(null)).catch(
        (error: unknown) => {
          deps.onError?.(error);
          return null;
        },
      );
      let recorded = false;
      // The recording goes with the other files when there is a place for them.
      if (deps.originals.kind !== 'none') {
        const dropped = await dropFile(db, deps.originals, account, spaceId, {
          name: `vocal-${stamp()}.ogg`,
          mime,
          bytes,
        }).catch((error: unknown) => {
          deps.onError?.(error);
          return null;
        });
        recorded = dropped !== null;
        if (dropped && 'upload' in dropped) ops.push({ op: 'file.add', upload: dropped.upload });
      }
      if (!heard && !recorded) {
        await messenger.say(incoming.chatId, say.notHeard);
        return 'failed';
      }
      text = heard ?? '';
      warning = heard
        ? say.heard(heard.length > 600 ? `${heard.slice(0, 600)}…` : heard)
        : say.notHeardKept;
    }
    if (incoming.file) {
      if (deps.originals.kind === 'none') warning = say.noFiles;
      else if (incoming.file.size > MAX_DOWNLOAD) warning = say.tooBig;
      else {
        const bytes = await messenger.download(incoming.file.id);
        const name =
          incoming.file.name === 'photo.jpg' ? `photo-${stamp()}.jpg` : incoming.file.name;
        const dropped = await dropFile(db, deps.originals, account, spaceId, {
          name,
          mime: incoming.file.mime,
          bytes,
        });
        keptName = dropped.name;
        if ('upload' in dropped) ops.push({ op: 'file.add', upload: dropped.upload });
      }
    }
    if (text) {
      const note = here && (await noteIn(db, account, here, text));
      if (!note) {
        await messenger.say(incoming.chatId, say.noCapture);
        return 'failed';
      }
      ops.push(note);
    }
    const kept =
      ops.length > 0 &&
      (await submitChange(db, account, spaceId, {
        ops: ops as never,
        via: 'messenger',
        said: text.slice(0, 2000),
        // Someone who may only propose sends proposals, as in the console.
        propose: role === 'propose',
      }));
    const lines = [
      warning,
      keptName
        ? say.keptFile(keptName, spaceName)
        : text
          ? say.kept(spaceName, await nextTidy(deps, spaceId, account))
          : null,
    ].filter((line) => line !== null);
    await sayKept(
      deps,
      incoming.chatId,
      account,
      lines,
      kept ? { change: kept.id, space: spaceId, text: Boolean(text) } : null,
    );
    return ops.length ? 'kept' : 'failed';
  } catch {
    await messenger.say(incoming.chatId, say.failed).catch(() => undefined);
    return 'failed';
  }
}
