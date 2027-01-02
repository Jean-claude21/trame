import { useEffect, useState } from 'react';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { useTalk } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

interface Choices {
  voice: 'Kore' | 'Aoede' | 'Leda' | 'Puck' | 'Charon' | 'Orus';
  patience: 'quick' | 'normal' | 'long';
  thinking: 'fast' | 'deep';
  cuts: boolean;
  detail: 'normal' | 'light';
  watches: boolean;
  camera: 'auto' | 'back' | 'front';
}
type Key = keyof Choices;
type Chosen = { [K in Key]: Choices[K] extends boolean ? never : K }[Key];
const DEFAULT: Choices = {
  voice: 'Kore',
  patience: 'normal',
  thinking: 'fast',
  cuts: true,
  detail: 'normal',
  watches: false,
  camera: 'auto',
};
const LISTS: {
  key: Chosen;
  title: () => string;
  hint: () => string;
  options: [string, () => string][];
}[] = [
  {
    key: 'voice',
    title: m.calls_voice,
    hint: m.calls_voice_hint,
    options: [
      ['Kore', m.calls_voice_kore],
      ['Aoede', m.calls_voice_aoede],
      ['Leda', m.calls_voice_leda],
      ['Puck', m.calls_voice_puck],
      ['Charon', m.calls_voice_charon],
      ['Orus', m.calls_voice_orus],
    ],
  },
  {
    key: 'patience',
    title: m.calls_patience,
    hint: m.calls_patience_hint,
    options: [
      ['quick', m.calls_patience_quick],
      ['normal', m.calls_patience_normal],
      ['long', m.calls_patience_long],
    ],
  },
  {
    key: 'thinking',
    title: m.calls_thinking,
    hint: m.calls_thinking_hint,
    options: [
      ['fast', m.calls_thinking_fast],
      ['deep', m.calls_thinking_deep],
    ],
  },
  {
    key: 'camera',
    title: m.calls_camera,
    hint: m.calls_camera_hint,
    options: [
      ['auto', m.calls_camera_auto],
      ['back', m.calls_camera_back],
      ['front', m.calls_camera_front],
    ],
  },
  {
    key: 'detail',
    title: m.calls_detail,
    hint: m.calls_detail_hint,
    options: [
      ['normal', m.calls_detail_normal],
      ['light', m.calls_detail_light],
    ],
  },
];
const SWITCHES = [
  { key: 'cuts', title: m.calls_cuts, hint: m.calls_cuts_hint },
  { key: 'watches', title: m.calls_watches, hint: m.calls_watches_hint },
] as const;

/** Settings › My AI: how one's calls go. Everything has a choice of Trame's (spec 129). */
export function CallSettings() {
  const { toast } = useConsole();
  const talk = useTalk();
  const [set, setSet] = useState<Choices | null>(null);
  useEffect(() => {
    call<Choices>('GET', '/v1/me/calls')
      .then(setSet)
      .catch(() => undefined);
  }, []);
  if (!talk.voice || !set) return null;
  async function choose(next: { [K in Key]?: Choices[K] | null }) {
    const before = set;
    const now = Object.entries(next).map(([k, v]) => [k, v ?? DEFAULT[k as Key]]);
    setSet((s) => s && { ...s, ...(Object.fromEntries(now) as Partial<Choices>) });
    try {
      setSet(await call<Choices>('PUT', '/v1/me/calls', next));
      toast(m.calls_saved());
    } catch (error) {
      setSet(before);
      toast(failure(error), { refused: true });
    }
  }
  const sample = m.calls_sample();
  const saying = talk.saying?.words === sample;
  const keys = Object.keys(DEFAULT) as Key[];
  const mine = keys.some((k) => set[k] !== DEFAULT[k]);
  return (
    <section id="calls" className="calls-set">
      <div className="sec-h">
        <h3>{m.calls_title()}</h3>
        {mine ? (
          <button
            className="btn sm"
            type="button"
            onClick={() => void choose(Object.fromEntries(keys.map((k) => [k, null])))}
          >
            {m.calls_reset()}
          </button>
        ) : null}
      </div>
      <p className="muted">{m.calls_about()}</p>
      <div className="srows">
        {LISTS.map(({ key, title, hint, options }) => (
          <div key={key} className="srow">
            <div className="body">
              <b>{title()}</b>
              <small>{hint()}</small>
            </div>
            <div className="calls-pick">
              {key === 'voice' ? (
                <button
                  className="btn"
                  type="button"
                  disabled={talk.call !== null}
                  onClick={() => (saying ? talk.hush() : talk.sayAloud(sample, set.voice))}
                >
                  <Icon name={saying ? 'i-x' : 'i-sound'} />
                  {saying ? m.calls_hush() : m.calls_listen()}
                </button>
              ) : null}
              <select
                className="finp"
                value={set[key]}
                aria-label={title()}
                onChange={(e) => void choose({ [key]: e.target.value })}
              >
                {options.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {SWITCHES.map(({ key, title, hint }) => (
          <div key={key} className="srow">
            <div className="body">
              <b>{title()}</b>
              <small>{hint()}</small>
            </div>
            <button
              className={`sw${set[key] ? '' : ' off'}`}
              type="button"
              role="switch"
              aria-checked={set[key]}
              aria-label={title()}
              onClick={() => void choose({ [key]: !set[key] })}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
