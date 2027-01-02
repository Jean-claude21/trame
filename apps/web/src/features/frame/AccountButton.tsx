import { Face } from '@/shared/ui/Face.tsx';
import { appColor } from '@/shared/words/format.ts';
import * as m from '@/paraglide/messages.js';

/** The colour dot of an app (mockup `dot`). */
export function Dot({ hue }: Readonly<{ hue: number }>) {
  return <span className="dotc" style={{ background: appColor(hue) }} />;
}

/** The person's letter: the account menu, in the bar or on the phone's top line. */
export function AccountButton({
  name,
  src,
  open,
  onOpen,
}: Readonly<{ name: string; src: string | null; open: boolean; onOpen: (open: boolean) => void }>) {
  return (
    <button
      className="avatar"
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={m.account_menu()}
      title={m.account_menu()}
      onClick={() => onOpen(!open)}
    >
      <Face name={name} src={src} className="" />
    </button>
  );
}
