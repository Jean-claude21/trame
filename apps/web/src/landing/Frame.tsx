import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { LEGAL_MAIL } from '@/legal/index.ts';
import { c, useStill } from './motion.ts';
import { Bars, Logo } from './parts.tsx';
import { LANDING, LANGS, type Lang } from './texts.ts';

/** The head and the foot of every public page, with its twin in the other language. */
export function PublicFrame({
  lang,
  signedIn,
  prices,
  home = false,
  children,
}: Readonly<{
  lang: Lang;
  signedIn: boolean;
  prices: boolean;
  home?: boolean;
  children: ReactNode;
}>) {
  const t = LANDING[lang];
  const still = useStill();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return;
        burger.current?.focus();
      } else if (burger.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('click', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('click', close);
    };
  }, [open]);
  const start = signedIn ? { href: '/', name: t.open } : { href: '/sign-in', name: t.signin };
  return (
    <div className={`lp${still ? ' lp-still' : ''}`}>
      <a className={c('skip')} href="#main">
        {t.skip}
      </a>
      <header className={c('top', open && 'open')}>
        <Logo href={signedIn ? '/' : `/${lang}`} label={t.home} />
        <nav id="menu">
          <a href={`/${lang}/how`} aria-current={path === `/${lang}/how` ? 'page' : undefined}>
            {t.nav_how}
          </a>
          {prices ? <a href={`${home ? '' : `/${lang}`}#plans`}>{t.nav_price}</a> : null}
          <a href={`/${lang}/help`} aria-current={path === `/${lang}/help` ? 'page' : undefined}>
            {t.help}
          </a>
          <a className={c('in-menu')} href={start.href}>
            {start.name}
          </a>
        </nav>
        <div className={c('lang')} role="group" aria-label={t.lang}>
          {LANGS.map((l) => (
            // A real address, so that each language is found; the page is read again in it.
            <a
              key={l}
              href={path.replace(/^\/(fr|en)/, `/${l}`)}
              lang={l}
              hrefLang={l}
              aria-current={l === lang ? 'true' : undefined}
            >
              {l.toUpperCase()}
            </a>
          ))}
        </div>
        <a className={c('btn sec sm out-menu')} href={start.href}>
          {start.name}
        </a>
        <button
          ref={burger}
          type="button"
          className={c('burger')}
          aria-expanded={open}
          aria-controls="menu"
          aria-label={t.menu}
          onClick={() => setOpen(!open)}
        >
          <Bars />
        </button>
      </header>
      <main id="main">{children}</main>
      <footer className={c('foot')}>
        <Logo href={signedIn ? '/' : `/${lang}`} label={t.home} />
        <nav>
          <a href={`/${lang}/help`}>{t.help}</a>
          <a href="/download/windows">{t.windows}</a>
          <a href="/legal/notice">{t.legal}</a>
          <a href="/legal/terms">{t.terms}</a>
          <a href="/legal/privacy">{t.privacy}</a>
          <a href="/legal/cookies">{t.cookies}</a>
          <a href={`mailto:${LEGAL_MAIL}`}>{LEGAL_MAIL}</a>
        </nav>
      </footer>
    </div>
  );
}
