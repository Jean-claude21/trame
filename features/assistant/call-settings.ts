import { AppError, withAccount, withSystem, type Database } from '@trame/platform';
import type { Account } from '@trame/accounts';
import { CallChoice, CallSettings } from './domain.ts';

/** How this person's calls go: what they chose, and Trame's own choice for the rest. */
export async function callSettingsOf(db: Database, account: Account): Promise<CallSettings> {
  const row = await withAccount(db, account.id, (c) =>
    c.query<{ chosen: unknown }>('select chosen from call_settings where account_id = $1', [
      account.id,
    ]),
  );
  // A choice that no longer exists gives way to Trame's.
  const kept = CallSettings.safeParse(row.rows[0]?.chosen ?? {});
  return kept.success ? kept.data : CallSettings.parse({});
}

/** Changes some of them; `null` goes back to Trame's choice. */
export async function setCallSettings(
  db: Database,
  account: Account,
  input: unknown,
): Promise<CallSettings> {
  const parsed = CallChoice.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_input', 400);
  await withSystem(db, (c) =>
    c.query(
      `insert into call_settings (account_id, chosen) values ($1, jsonb_strip_nulls($2::jsonb))
       on conflict (account_id) do update
         set chosen = jsonb_strip_nulls(call_settings.chosen || $2::jsonb), changed_at = now()`,
      [account.id, JSON.stringify(parsed.data)],
    ),
  );
  return callSettingsOf(db, account);
}
