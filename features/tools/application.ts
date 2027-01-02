import { type Vault, type Database, withAccount, withSystem, AppError } from '@trame/platform';
import type { Account } from '@trame/accounts';
import type { ToolDoor, OfferedTool, ToolKind, ToolAction } from './domain.ts';
import { theHouse, settleIn, HOUSE } from './house.ts';

/** What this installation can do with tools; without a vault nothing can be kept. */
export interface Tools {
  door: ToolDoor;
  vault: Vault | null;
  offered: OfferedTool[];
  /** Puts the files of a space named in a call into what leaves, whoever makes the call (spec 095). */
  fill?: (
    account: Account,
    spaceId: string,
    input: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
}

/** A tool as its person sees it: never its key. */
export interface Tool {
  id: string;
  name: string;
  kind: ToolKind;
  address: string;
  auth: 'none' | 'key' | 'oauth';
  preset: string | null;
  notes: string;
  state: 'sign_in' | 'connected' | 'broken';
  detail: string | null;
  /** The service's own words, when it refused. */
  words: string | null;
  paused: boolean;
  actions: ToolAction[];
  checkedAt: string | null;
}
export type ToolRow = Tool & { accountId: string; sealed: string | null };

const COLUMNS = `id, account_id as "accountId", name, kind, address, auth, preset, notes, state, detail, words,
  paused, actions, checked_at as "checkedAt"`;

export const contextOf = (id: string) => `tool:${id}`;
export const STATE_CONTEXT = 'tool-state';

export const shown = ({ accountId: _a, sealed: _s, ...tool }: ToolRow): Tool => tool;

export async function listTools(db: Database, account: Account): Promise<Tool[]> {
  const mine = await toolsOf(db, account);
  const settled =
    theHouse() !== null &&
    (await settleIn(
      db,
      account,
      mine.find((t) => t.address === HOUSE),
    ));
  // An installation that gives them no more shows them no more.
  return (settled ? await toolsOf(db, account) : mine).filter(
    (t) => t.address !== HOUSE || theHouse() !== null,
  );
}
async function toolsOf(db: Database, account: Account): Promise<Tool[]> {
  return withAccount(
    db,
    account.id,
    async (c) =>
      (
        await c.query<ToolRow>(
          `select ${COLUMNS} from tools where account_id = $1 order by created_at, id`,
          [account.id],
        )
      ).rows,
  ).then((rows) => rows.map(shown));
}

export async function rowOf(db: Database, account: Account, id: string): Promise<ToolRow> {
  const row = await withSystem(
    db,
    async (c) =>
      (
        await c.query<ToolRow>(
          `select ${COLUMNS}, sealed from tools where id = $1 and account_id = $2`,
          [id, account.id],
        )
      ).rows[0],
  );
  if (!row) throw new AppError('tool_not_found', 404);
  return row;
}

export const vaultOf = (tools: Tools): Vault => {
  if (!tools.vault) throw new AppError('tools_unavailable', 409);
  return tools.vault;
};
