import { useEffect, useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { LEGAL_MAIL } from '@/legal/index.ts';
import { c } from './motion.ts';
import { Logo } from './parts.tsx';
import { LANDING, LANGS, type Lang } from './texts.ts';

/** The head and the foot of every public page, with its twin in the other language. */
export function PublicFrame({
  lang,
  signedIn,
  prices,
  still = false,
  home = false,
  children,
}: Readonly<{
  lang: Lang;
  signedIn: boolean;
  prices: boolean;
  still?: boolean;
  home?: boolean;
  children: ReactNode;
}>) {
  const t = LANDING[lang];
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const read = () => setMoved(scrollY > 8);
    read();
    addEventListener('scroll', read, { passive: true });
    return () => removeEventListener('scroll', read);
  }, []);
  const at = home ? '' : `/${lang}`;
  return (
    <div className={`lp${still ? ' lp-still' : ''}`}>
      <a className={c('skip')} href="#main">
        {t.skip}
      </a>
      <header className={c('top', moved && 'on')}>
        <Logo href={signedIn ? '/' : `/${lang}`} label={t.home} />
        <nav>
          <a href={`${at}#ai`}>{t.nav_how}</a>
          {prices ? <a href={`${at}#price`}>{t.nav_price}</a> : null}
          <a href={`/${lang}/help`}>{t.help}</a>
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
        {signedIn ? (
          <a className={c('btn pri')} href="/">
            {t.open}
          </a>
        ) : (
          <>
            <a className={c('btn sec')} href="/sign-in">
              {t.signin}
            </a>
            <a className={c('btn pri')} href="/sign-up">
              {t.start}
            </a>
          </>
        )}
      </header>
      <main id="main">{children}</main>
      <footer>
        <Logo href={signedIn ? '/' : `/${lang}`} label={t.home} />
        <a href={`/${lang}/help`}>{t.help}</a>
        <a href="/download/windows">{t.windows}</a>
        <a href="/legal/notice">{t.legal}</a>
        <a href="/legal/terms">{t.terms}</a>
        <a href="/legal/privacy">{t.privacy}</a>
        <a href="/legal/cookies">{t.cookies}</a>
        <a href={`mailto:${LEGAL_MAIL}`}>{LEGAL_MAIL}</a>
      </footer>
    </div>
  );
}
