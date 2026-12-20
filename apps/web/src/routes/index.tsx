import { createFileRoute } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { getLocale, locales, setLocale } from '@/paraglide/runtime.js';

export const Route = createFileRoute('/')({ component: Home });

const LANG_LABEL = { fr: m.lang_fr, en: m.lang_en } as const;

/** The base's front door: the mark, what Trame is, and the language choice at the top. */
function Home() {
  const current = getLocale();
  return (
    <main className="entry">
      <header className="entry-top">
        <a className="side-head" href="/">
          <span className="mark" aria-hidden="true">
            <Icon name="m-trame" />
          </span>
          {m.home_title()}
        </a>
        <div className="seg" role="group" aria-label={m.lang_label()}>
          {locales.map((locale) => (
            <button
              key={locale}
              type="button"
              className={locale === current ? 'on' : undefined}
              aria-pressed={locale === current}
              onClick={() => setLocale(locale)}
            >
              {LANG_LABEL[locale]()}
            </button>
          ))}
        </div>
      </header>
      <section className="entry-body">
        <h1>{m.home_title()}</h1>
        <p className="lead">{m.home_lead()}</p>
        <p className="muted">{m.home_status()}</p>
      </section>
    </main>
  );
}
