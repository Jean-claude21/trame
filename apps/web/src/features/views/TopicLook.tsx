import type { App } from '@/shared/data/shapes.ts';
import { canShape } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { HolderMark, type Holder } from '@/shared/words/holders.tsx';
import { wornByApp } from '@/shared/words/looks.tsx';
import { LookPicker } from '@/shared/ui/LookPicker.tsx';
import { ListLook } from '@/shared/ui/ListLook.tsx';
import * as m from '@/paraglide/messages.js';

/** The mark of a topic, and, for who may shape the space, its picture and its colour (spec 120). */
export function TopicLook({ holder }: Readonly<{ holder: Holder }>) {
  const { space, structure, submit } = useConsole();
  const { app } = holder;
  const mark = <HolderMark holder={holder} big />;
  if (!app)
    return holder.whole || !holder.types[0] ? mark : <ListLook type={holder.types[0]} size="big" />;
  if (!canShape(space)) return mark;
  const change = (values: Partial<Pick<App, 'icon' | 'hue'>>) =>
    void submit({ ops: [{ op: 'app.update', app: app.id, values }] }, m.topic_look_saved());
  return (
    <LookPicker
      name={app.name}
      worn={wornByApp(app, structure.looks)}
      chosen={app.icon !== null}
      letter={{ on: app.icon === 'letter', pick: () => change({ icon: 'letter' }) }}
      onPick={change}
      onAuto={() => change({ icon: null })}
    >
      {mark}
    </LookPicker>
  );
}
