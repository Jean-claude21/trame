import { useRef, useState, type CSSProperties } from 'react';
import { TOPIC_HUES, TOPIC_ICONS } from '@trame/contracts';
import { Icon } from '@trame/design';
import { canShape, type App } from '@/shared/data/shapes.ts';
import { useConsole } from '@/shared/data/context.tsx';
import { HolderMark, type Holder } from '@/shared/words/holders.tsx';
import * as m from '@/paraglide/messages.js';

/** The mark of a topic, and, for who may shape the space, its picture and its colour (spec 120). */
export function TopicLook({ holder }: Readonly<{ holder: Holder }>) {
  const { space, submit } = useConsole();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const { app } = holder;
  if (!app || space.shared || !canShape(space)) return <HolderMark holder={holder} big />;
  const change = (values: Partial<Pick<App, 'icon' | 'hue'>>) =>
    void submit({ ops: [{ op: 'app.update', app: app.id, values }] }, m.topic_look_saved());
  const colours = m.topic_colour_names().split(',');
  const pictures = m.topic_picture_names().split(',');
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div className="look">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={m.topic_look()}
        title={m.topic_look()}
        onClick={() => setOpen(!open)}
      >
        <HolderMark holder={holder} big />
      </button>
      {open ? (
        <>
          <div className="drop-catch" onClick={() => setOpen(false)} />
          <div
            className="look-box"
            role="dialog"
            aria-label={m.topic_look()}
            onKeyDown={(e) => e.key === 'Escape' && close()}
          >
            <div className="look-h" role="group" aria-label={m.topic_colour()}>
              {TOPIC_HUES.map((hue, i) => (
                <button
                  key={hue}
                  type="button"
                  aria-label={colours[i]}
                  aria-pressed={app.hue === hue}
                  style={{ '--hue': hue } as CSSProperties}
                  onClick={() => change({ hue })}
                />
              ))}
            </div>
            <div className="look-i" role="group" aria-label={m.topic_picture()}>
              <button
                type="button"
                aria-label={m.topic_letter()}
                title={m.topic_letter()}
                aria-pressed={!app.icon}
                onClick={() => change({ icon: null })}
              >
                <b>{[...holder.name.trim()][0]?.toUpperCase()}</b>
              </button>
              {TOPIC_ICONS.map((icon, i) => (
                <button
                  key={icon}
                  type="button"
                  aria-label={pictures[i]}
                  title={pictures[i]}
                  aria-pressed={app.icon === icon}
                  onClick={() => change({ icon })}
                >
                  <Icon name={`t-${icon}`} />
                </button>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
