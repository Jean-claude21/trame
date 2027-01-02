import type { ReactNode } from 'react';
import { optionLooks } from '@trame/contracts';
import { canShape, type Type } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { Mark, wornByType } from '@/shared/words/looks.tsx';
import { LookPicker, useKeepLook } from './LookPicker.tsx';
import * as m from '@/paraglide/messages.js';

/** The mark of a list (spec 136), changed from there by who may shape the space. */
export function ListLook({ type, size = '' }: Readonly<{ type: Type; size?: '' | 'big' }>) {
  const { space, structure } = useConsole();
  const keep = useKeepLook();
  const worn = wornByType(structure, type);
  const mark = <Mark worn={worn} size={size} />;
  if (!canShape(space)) return mark;
  return (
    <LookPicker
      name={type.name}
      worn={worn}
      chosen={structure.looks?.[type.id]?.own === true}
      onPick={({ icon, hue }) =>
        void keep({ type: type.id }, { icon: icon ?? worn.icon ?? 'list', hue: hue ?? worn.hue })
      }
      onAuto={() => void keep({ type: type.id }, null)}
    >
      {mark}
    </LookPicker>
  );
}

/** The pictures of the options that sort things, each changed from its mark; else, what is given. */
export function OptionLooks({
  options,
  done,
  children,
}: Readonly<{ options: string[]; done?: string | null | undefined; children: ReactNode }>) {
  const { space, structure } = useConsole();
  const keep = useKeepLook();
  const looks = optionLooks({ kind: 'choice', options, done }, structure.looks);
  if (!looks || !canShape(space)) return <>{children}</>;
  return (
    <span className="option-looks" role="group" aria-label={m.look_options()}>
      {Object.entries(looks).map(([name, look]) => {
        const worn = { icon: look.icons[0], hue: look.hue ?? undefined };
        return (
          <span key={name}>
            <LookPicker
              name={name}
              worn={worn}
              chosen={look.own === true}
              onPick={({ icon, hue }) =>
                void keep({ name }, { icon: icon ?? worn.icon ?? 'list', hue: hue ?? worn.hue })
              }
              onAuto={() => void keep({ name }, null)}
            >
              <Mark worn={worn} plain="i-plus" />
            </LookPicker>
            {name}
          </span>
        );
      })}
    </span>
  );
}
