import { useState, type ReactNode } from 'react';
import { BRANDS, Icon, Mascot } from '@trame/design';
import { LEGAL_MAIL, LEGAL_ORDER, LEGAL_PATHS, type LegalKey } from '@/legal/index.ts';
import { postJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale, locales, setLocale, type Locale } from '@/paraglide/runtime.js';

export const legalName = (key: LegalKey): string =>
  ({
    notice: m.legal_notice(),
    terms: m.legal_terms(),
    privacy: m.legal_privacy(),
    cookies: m.legal_cookies(),
  })[key];

const LOCALE_SHORT: Record<Locale, () => string> = { fr: m.lang_fr_short, en: m.lang_en_short };

/** FR or EN, at the top of every entry screen; kept in the language cookie (and on the account). */
export function LangSwitch({ signedIn = false }: Readonly<{ signedIn?: boolean }>) {
  const current = getLocale();
  return (
    <div className="seg" role="group" aria-label={m.lang_label()}>
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          className={locale === current ? 'on' : undefined}
          aria-pressed={locale === current}
          onClick={async () => {
            if (locale === current) return;
            if (signedIn) await postJson('/v1/me/locale', { locale }).catch(() => null);
            void setLocale(locale);
          }}
        >
          {LOCALE_SHORT[locale]()}
        </button>
      ))}
    </div>
  );
}

/** The links to the legal pages and the contact address, at the foot of every entry screen. */
export function LegalFoot() {
  return (
    <div className="legal">
      {LEGAL_ORDER.map((key) => (
        <a key={key} href={LEGAL_PATHS[key]}>
          {legalName(key)}
        </a>
      ))}
      <a href={`mailto:${LEGAL_MAIL}`}>{LEGAL_MAIL}</a>
    </div>
  );
}

/** The mockup's entry screen (#auth): the mark that leads home, the language, one card, the legal links. */
export function Entry({
  children,
  wide,
  signedIn,
}: Readonly<{ children: ReactNode; wide?: boolean; signedIn?: boolean }>) {
  return (
    <div className="auth on" id="auth">
      <header className="auth-top">
        <a className="auth-home" href="/" aria-label={m.entry_home()}>
          <span className="mark" aria-hidden="true">
            <Icon name="m-trame" />
          </span>
          <b>{m.meta_title()}</b>
        </a>
        <div className="sp" />
        <LangSwitch signedIn={signedIn} />
      </header>
      <main className={wide ? 'auth-card wide' : 'auth-card'}>
        <Mascot kind="weaver" mood="listen" className="auth-bird" />
        {children}
      </main>
      <LegalFoot />
    </div>
  );
}

/** A password field with its show / hide button (every password field has one). */
export function PasswordField({
  id,
  label,
  autoComplete,
  value,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  autoComplete: 'current-password' | 'new-password';
  value: string;
  onChange: (value: string) => void;
}>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="inp">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          required
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="iconbtn"
          aria-label={shown ? m.password_hide() : m.password_show()}
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
        >
          <Icon name={shown ? 'i-eyeoff' : 'i-eye'} />
        </button>
      </div>
    </div>
  );
}

/** The dated acceptance of the terms, with links to the real pages. */
export function TermsCheck({
  checked,
  onChange,
}: Readonly<{ checked: boolean; onChange: (checked: boolean) => void }>) {
  return (
    <label className="check">
      <input
        className="vh"
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={checked ? 'cbx on' : 'cbx'} aria-hidden="true" />
      <span>
        {m.signup_terms_before()} <a href={LEGAL_PATHS.terms}>{m.signup_terms_link()}</a>{' '}
        {m.signup_terms_and()} <a href={LEGAL_PATHS.privacy}>{m.signup_privacy_link()}</a>
        {m.signup_terms_after()}
      </span>
    </label>
  );
}

/** « Continue with Google », above the e-mail form; nothing when this installation has no client. */
export function IdentityEntry({
  ready,
  said,
  invite,
  next,
}: Readonly<{ ready: boolean; said?: string; invite?: string; next?: string }>) {
  if (!ready) return null;
  const query = new URLSearchParams({ ...(invite ? { invite } : {}), ...(next ? { next } : {}) });
  return (
    <>
      <a className="btn lg full" href={`/auth/identity/start?${query}`}>
        <Icon name={BRANDS.identity!.icon} />
        {m.identity_continue()}
      </a>
      {said ? (
        <ErrorLine text={said === 'refused' ? m.identity_refused() : m.identity_failed()} />
      ) : null}
      <p className="or">
        <span>{m.identity_or()}</span>
      </p>
    </>
  );
}

export function EmailField({
  id,
  value,
  onChange,
}: Readonly<{ id: string; value: string; onChange: (value: string) => void }>) {
  return (
    <div className="field">
      <label htmlFor={id}>{m.field_email()}</label>
      <div className="inp">
        <input
          id={id}
          type="email"
          autoComplete="email"
          placeholder={m.field_email_placeholder()}
          value={value}
          required
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  );
}

export function ErrorLine({ text }: Readonly<{ text: string | null }>) {
  if (!text) return null;
  return (
    <p className="err" role="alert">
      {text}
    </p>
  );
}
