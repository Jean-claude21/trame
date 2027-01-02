import { AppError, recordJournal, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { driveDisconnect, type Originals } from '@trame/files';

/** The words that confirm a deletion, as the console asks for them. */
export const DELETE_WORDS = ['SUPPRIMER', 'DELETE'] as const;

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
  /** What else the account holds elsewhere, withdrawn before it goes. */
  leave?: (account: Account) => Promise<void>,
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
  await leave?.(account);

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
