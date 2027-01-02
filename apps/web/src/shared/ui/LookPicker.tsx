import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { offered, TOPIC_HUES, TOPIC_ICONS, type TopicIcon } from '@trame/contracts';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import type { Worn } from '@/shared/words/looks.tsx';
import * as m from '@/paraglide/messages.js';

/** The picture and the colour of a thing, opened from its mark: three that fit, then every other. */
export function LookPicker({
  name,
  worn,
  chosen,
  letter,
  onPick,
  onAuto,
  children,
}: Readonly<{
  name: string;
  worn: Worn;
  /** Whether someone chose it: « Laisser Trame choisir » is then offered. */
  chosen: boolean;
  /** Whether it can wear its first letter, and does. */
  letter?: { on: boolean; pick: () => void } | undefined;
  onPick: (look: { icon?: TopicIcon; hue?: number }) => void;
  onAuto: () => void;
  children: ReactNode;
}>) {
  const { structure } = useConsole();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const colours = m.topic_colour_names().split(',');
  const pictures = m.topic_picture_names().split(',');
  const label = m.look_of({ name });
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const picture = (icon: TopicIcon) => {
    const said = pictures[TOPIC_ICONS.indexOf(icon)];
    return (
      <button
        key={icon}
        type="button"
        aria-label={said}
        title={said}
        aria-pressed={worn.icon === icon}
        onClick={() => onPick({ icon })}
      >
        <Icon name={`t-${icon}`} />
      </button>
    );
  };
  return (
    <div className="look">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      {open ? (
        <>
          <div className="drop-catch" onClick={() => setOpen(false)} />
          <div
            className="look-box"
            role="dialog"
            aria-label={label}
            style={{ '--hue': worn.hue ?? 277 } as CSSProperties}
            onKeyDown={(e) => e.key === 'Escape' && close()}
          >
            <div className="look-3" role="group" aria-label={m.look_offered()}>
              {offered(name, structure.looks).map(picture)}
            </div>
            <div className="look-h" role="group" aria-label={m.topic_colour()}>
              {TOPIC_HUES.map((hue, i) => (
                <button
                  key={hue}
                  type="button"
                  aria-label={colours[i]}
                  aria-pressed={worn.hue === hue}
                  style={{ '--hue': hue } as CSSProperties}
                  onClick={() => onPick({ hue })}
                />
              ))}
            </div>
            <div className="look-i" role="group" aria-label={m.topic_picture()}>
              {letter ? (
                <button
                  type="button"
                  aria-label={m.topic_letter()}
                  title={m.topic_letter()}
                  aria-pressed={letter.on}
                  onClick={letter.pick}
                >
                  <b>{[...name.trim()][0]?.toUpperCase()}</b>
                </button>
              ) : null}
              {TOPIC_ICONS.map(picture)}
            </div>
            {chosen ? (
              <button className="btn sm ghost look-auto" type="button" onClick={onAuto}>
                {m.look_auto()}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Keeps or forgets what a person chose for a list (`type`) or for a name of the space. */
export function useKeepLook() {
  const { space, refresh, toast } = useConsole();
  return async (
    of: { type: string } | { name: string },
    look: { icon: TopicIcon; hue?: number | undefined } | null,
  ) => {
    try {
      const path = `/v1/spaces/${space.id}/looks`;
      await (look ? call('PUT', path, { ...of, ...look }) : call('DELETE', path, of));
      await refresh();
      toast(m.topic_look_saved());
    } catch (error) {
      toast(failure(error), { refused: true });
    }
  };
}
