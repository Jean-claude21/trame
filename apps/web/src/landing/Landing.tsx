import { useEffect, useState, type ReactNode } from 'react';
import { assistantLogo, BRANDS, Icon, type IconName } from '@trame/design';
import { LangSwitch, LegalFoot } from '@/shell/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** What this installation has connected: a door is named only when it works here. */
export interface Capabilities {
  messenger: boolean;
  files: boolean;
}

interface Moment {
  hour: string;
  icon: IconName;
  logo?: boolean;
  text: string;
  state: string;
  tone: 'ok' | 'acc' | 'warn' | 'plain';
}

/** One ordinary day, hour by hour (synthetic, labelled « Exemple »). */
function day(caps: Capabilities): Moment[] {
  return [
    {
      hour: '07:00',
      icon: 'i-repeat',
      text: m.land_day_routine(),
      state: m.land_state_sent(),
      tone: 'plain',
    },
    caps.messenger
      ? {
          hour: '09:31',
          icon: BRANDS.messenger!.icon,
          logo: true,
          text: m.land_day_phone(),
          state: m.land_state_kept(),
          tone: 'ok',
        }
      : {
          hour: '09:31',
          icon: 'i-note',
          text: m.land_day_note(),
          state: m.land_state_kept(),
          tone: 'ok',
        },
    {
      hour: '10:02',
      icon: assistantLogo('Claude'),
      logo: true,
      text: m.land_day_ai(),
      state: m.land_state_undoable(),
      tone: 'plain',
    },
    {
      hour: '18:00',
      icon: 'i-bell',
      text: m.land_day_deadline(),
      state: m.land_state_soon(),
      tone: 'warn',
    },
    {
      hour: '19:40',
      icon: 'i-code',
      text: m.land_day_program(),
      state: m.land_state_check(),
      tone: 'acc',
    },
    {
      hour: '21:00',
      icon: 'i-check',
      text: m.land_day_done(),
      state: m.land_state_done(),
      tone: 'ok',
    },
  ];
}

/**
 * The day ruler (signature): a « now » line steps from one moment to the next, lighting the one it
 * reaches; the hours between say Trame sleeps. Under reduced motion every moment stays lit.
 */
function DayRuler({ caps }: Readonly<{ caps: Capabilities }>) {
  const moments = day(caps);
  const [now, setNow] = useState(-1);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setNow(0);
    const tick = window.setInterval(() => setNow((n) => (n + 1) % moments.length), 2400);
    return () => window.clearInterval(tick);
  }, [moments.length]);
  return (
    <figure className="ruler" aria-label={m.land_day_label()}>
      <figcaption>
        <b>{m.land_day_title()}</b>
        <span className="tag">{m.land_example()}</span>
      </figcaption>
      <ol>
        {moments.map((mo, i) => (
          <li
            key={mo.hour}
            className={now === -1 || now === i ? 'mo lit' : now > i ? 'mo past' : 'mo'}
            aria-current={now === i ? 'step' : undefined}
          >
            <time>{mo.hour}</time>
            <span className={mo.logo ? 'face logo-face' : 'face'}>
              <Icon name={mo.icon} />
            </span>
            <span className="what">{mo.text}</span>
            <span className={`state ${mo.tone}`}>
              <i />
              {mo.state}
            </span>
            {i < moments.length - 1 ? (
              <span className="sleep" aria-hidden="true">
                {m.land_sleeps()}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Shot({ name, alt }: Readonly<{ name: 'home' | 'history'; alt: string }>) {
  return (
    <span className="shot">
      <img className="for-light" src={`/landing/${name}-light.webp`} alt={alt} loading="lazy" />
      <img
        className="for-dark"
        src={`/landing/${name}-dark.webp`}
        alt=""
        aria-hidden="true"
        loading="lazy"
      />
    </span>
  );
}

function Door({
  icon,
  title,
  children,
}: Readonly<{ icon: ReactNode; title: string; children: ReactNode }>) {
  return (
    <li>
      <span className="face logo-face">{icon}</span>
      <div>
        <b>{title}</b>
        <p>{children}</p>
      </div>
    </li>
  );
}

export function Landing({ caps }: Readonly<{ caps: Capabilities }>) {
  return (
    <div className="land">
      <header className="land-top">
        <a className="auth-home" href="/" aria-label={m.entry_home()}>
          <span className="mark" aria-hidden="true">
            <Icon name="m-trame" />
          </span>
          <b>{m.meta_title()}</b>
        </a>
        <div className="sp" />
        <LangSwitch />
        <a className="btn ghost" href="/sign-in">
          {m.signin_submit()}
        </a>
      </header>

      <main>
        <section className="hero">
          <div className="pitch">
            <h1>
              <span>{m.land_title_a()}</span> <span>{m.land_title_b()}</span>
            </h1>
            <p className="lede">{m.land_lede()}</p>
            <div className="acts">
              <a className="btn pri lg" href="/sign-up">
                {m.land_cta()}
              </a>
              <a className="btn lg" href="/sign-in">
                {m.signin_submit()}
              </a>
            </div>
            <p className="fine">{m.land_fine()}</p>
          </div>
          <DayRuler caps={caps} />
        </section>

        <section className="land-two">
          <h2>{m.land_split_title()}</h2>
          <div className="cols">
            <div>
              <h3>{m.land_split_ai()}</h3>
              <p>{m.land_split_ai_text()}</p>
            </div>
            <div>
              <h3>{m.land_split_trame()}</h3>
              <p>{m.land_split_trame_text()}</p>
            </div>
          </div>
        </section>

        <section className="doors">
          <h2>{m.land_doors_title()}</h2>
          <ul>
            <Door
              icon={
                <>
                  <Icon name={BRANDS.claude!.icon} />
                  <Icon name={BRANDS.chatgpt!.icon} />
                </>
              }
              title={m.land_door_ai()}
            >
              {m.land_door_ai_text()}
            </Door>
            {caps.messenger ? (
              <Door icon={<Icon name={BRANDS.messenger!.icon} />} title={BRANDS.messenger!.name}>
                {m.land_door_phone_text()}
              </Door>
            ) : null}
            <Door icon={<Icon name="i-globe" />} title={m.land_door_web()}>
              {m.land_door_web_text()}
            </Door>
            <Door icon={<Icon name="i-code" />} title={m.land_door_programs()}>
              {m.land_door_programs_text()}
            </Door>
          </ul>
        </section>

        <section className="proof">
          <div className="proof-text">
            <h2>{m.land_proof_title()}</h2>
            <p>{m.land_proof_text()}</p>
            <p className="fine">{m.land_proof_fine()}</p>
          </div>
          <Shot name="home" alt={m.land_shot_home()} />
        </section>

        <section className="proof wide">
          <div className="proof-text">
            <h2>{m.land_history_title()}</h2>
            <p>{m.land_history_text()}</p>
          </div>
          <Shot name="history" alt={m.land_shot_history()} />
        </section>

        <section className="refuse">
          <h2>{m.land_refuse_title()}</h2>
          <ul>
            <li>{m.land_refuse_ai()}</li>
            <li>{m.land_refuse_ads()}</li>
            <li>{m.land_refuse_erase()}</li>
            <li>{m.land_refuse_sleep()}</li>
            {caps.files ? <li>{m.land_refuse_files()}</li> : null}
          </ul>
        </section>

        <section className="close">
          <h2>{m.land_close_title()}</h2>
          <p>{m.land_close_text()}</p>
          <a className="btn pri lg" href="/sign-up">
            {m.land_cta()}
          </a>
        </section>
      </main>
      <LegalFoot />
    </div>
  );
}
