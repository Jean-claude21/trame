import { type Type } from '@/shared/data/shapes.ts';

import * as m from '@/paraglide/messages.js';

/** Several collections could take a day: which one? */
export function AddIn({
  types,
  onPick,
  onClose,
}: Readonly<{ types: Type[]; onPick: (type: Type) => void; onClose: () => void }>) {
  return (
    <div className="cal-pick" role="dialog" aria-label={m.cal_add_in()}>
      <b>{m.cal_add_in()}</b>
      {types.map((t) => (
        <button key={t.id} type="button" className="btn sm ghost" onClick={() => onPick(t)}>
          {t.name}
        </button>
      ))}
      <button className="btn sm ghost" type="button" onClick={onClose}>
        {m.close()}
      </button>
    </div>
  );
}
