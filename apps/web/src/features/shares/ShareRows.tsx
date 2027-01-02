import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { CopyLink } from '@/shared/ui/CopyLink.tsx';
import { RIGHT_NAME, RIGHTS, STATE_NAME, type ShareRow } from './shares.ts';
import * as m from '@/paraglide/messages.js';

/** The people a part is shown to: what each may do, their link, and the end of it. */
export function ShareRows({
  rows,
  named = false,
  onChanged,
  onFields,
}: Readonly<{
  rows: ShareRow[];
  /** Says which part, where several are listed together. */
  named?: boolean;
  onChanged: () => Promise<void> | void;
  /** Opens the choice of the fields, where there is one. */
  onFields?: (row: ShareRow) => void;
}>) {
  const { space, toast } = useConsole();
  async function act(method: string, row: ShareRow, body: unknown, done: string) {
    try {
      await call(method, `/v1/spaces/${space.id}/shares/${row.id}`, body);
      toast(done);
    } catch (error) {
      toast(failure(error), { refused: true });
    }
    await onChanged();
  }
  return (
    <>
      {rows.map((row) => (
        <div className="it inv share-r" key={row.id}>
          <span className="body">
            <b>{named ? (row.name ?? m.share_gone()) : row.email}</b>
            <small>
              {named ? `${row.email} · ` : ''}
              {STATE_NAME[row.state]()}
            </small>
          </span>
          <span className="end inv-acts">
            <select
              className="finp sm"
              aria-label={m.share_right_for({ email: row.email })}
              value={row.right}
              onChange={(e) => void act('PATCH', row, { right: e.target.value }, m.toast_saved())}
            >
              {RIGHTS.map((r) => (
                <option key={r} value={r}>
                  {RIGHT_NAME[r]()}
                </option>
              ))}
            </select>
            {onFields ? (
              <button className="btn sm" type="button" onClick={() => onFields(row)}>
                {m.share_fields_edit()}
              </button>
            ) : null}
            {row.state === 'open' ? null : (
              <CopyLink path={`/v1/spaces/${space.id}/shares/${row.id}/link`} />
            )}
            <button
              className="iconbtn"
              type="button"
              aria-label={m.share_remove({ email: row.email })}
              title={m.share_remove({ email: row.email })}
              onClick={() =>
                void act('DELETE', row, undefined, m.share_removed({ email: row.email }))
              }
            >
              <Icon name="i-x" />
            </button>
          </span>
        </div>
      ))}
    </>
  );
}
