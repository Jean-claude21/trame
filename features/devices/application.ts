import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import {
  DeviceInput,
  MAX_DEVICES,
  noticeText,
  TRIAL,
  type Notice,
  type Push,
  type PushTarget,
} from './domain.ts';

export interface Device {
  id: string;
  label: string;
  /** The browser compares it with its own to know whether it is this one. */
  endpoint: string;
  createdAt: string;
  lastSentAt: string | null;
}

const COLUMNS = 'id, label, endpoint, created_at as "createdAt", last_sent_at as "lastSentAt"';

export async function listDevices(db: Database, account: Account): Promise<Device[]> {
  return withAccount(db, account.id, async (c) =>
    c
      .query<Device>(
        `select ${COLUMNS} from devices where account_id = $1 order by created_at, id`,
        [account.id],
      )
      .then((r) => r.rows),
  );
}

/** How many devices receive a person's reminders. */
export const countDevices = async (db: Database, account: Account): Promise<number> =>
  (await listDevices(db, account)).length;

/** Registers this browser. The same browser again, by anyone, is the same device: it moves to them. */
export async function addDevice(
  db: Database,
  push: Push | null,
  account: Account,
  input: unknown,
): Promise<Device> {
  if (!push) throw new AppError('devices_unavailable', 409);
  const parsed = DeviceInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_input', 400);
  const { label, ...target } = parsed.data;
  if (!push.accepts(target)) throw new AppError('device_unsupported', 400);
  // As the system: the row may belong to whoever used this browser before.
  return withSystem(db, async (c) => {
    const device = (
      await c.query<Device>(
        `insert into devices (account_id, endpoint, p256dh, auth, label) values ($1, $2, $3, $4, $5)
         on conflict (endpoint) do update set account_id = excluded.account_id,
           p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label
         returning ${COLUMNS}`,
        [account.id, target.endpoint, target.p256dh, target.auth, label],
      )
    ).rows[0]!;
    await c.query(
      `delete from devices where id in (
         select id from devices where account_id = $1 and id <> $2
         order by coalesce(last_sent_at, created_at) desc offset $3)`,
      [account.id, device.id, MAX_DEVICES - 1],
    );
    return device;
  });
}

export async function removeDevice(db: Database, account: Account, id: string): Promise<void> {
  const gone = await withAccount(db, account.id, (c) =>
    c.query('delete from devices where id::text = $1 and account_id = $2', [id, account.id]),
  );
  if (!gone.rowCount) throw new AppError('device_not_found', 404);
}

export type Delivery = 'sent' | 'no_device' | 'failed';

/**
 * Sends to every device of a person (or one). A device that is gone is removed. Sent once one
 * device took it; `failed` when some are left and none did.
 */
export async function notify(
  db: Database,
  push: Push,
  accountId: string,
  notice: Notice,
  only?: string,
): Promise<Delivery> {
  const devices = await withSystem(db, async (c) =>
    c
      .query<PushTarget & { id: string }>(
        `select id, endpoint, p256dh, auth from devices
         where account_id = $1 and ($2::text is null or id::text = $2)`,
        [accountId, only ?? null],
      )
      .then((r) => r.rows),
  );
  if (!devices.length) return 'no_device';
  const text = noticeText(notice);
  const answers = await Promise.all(
    devices.map(async ({ id, ...target }) => ({ id, answer: await push.send(target, text) })),
  );
  const those = (answer: string) => answers.filter((a) => a.answer === answer).map((a) => a.id);
  const [sent, gone] = [those('sent'), those('gone')];
  await withSystem(db, async (c) => {
    if (sent.length)
      await c.query('update devices set last_sent_at = now() where id = any($1::uuid[])', [sent]);
    if (gone.length) await c.query('delete from devices where id = any($1::uuid[])', [gone]);
  });
  if (sent.length) return 'sent';
  return gone.length === devices.length ? 'no_device' : 'failed';
}

/** « Envoyer un essai » on one device of the person. */
export async function tryDevice(
  db: Database,
  push: Push | null,
  account: Account,
  id: string,
): Promise<Delivery> {
  if (!push) throw new AppError('devices_unavailable', 409);
  return notify(db, push, account.id, { ...TRIAL[account.locale], path: '/' }, id);
}
