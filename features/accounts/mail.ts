import type { Locale } from './domain.ts';
import type { OutgoingMail } from './ports.ts';

const TEXTS = {
  fr: {
    subject: 'Trame : choisis un nouveau mot de passe',
    lead: 'Tu as demandé à changer ton mot de passe Trame. Ce lien marche une heure, une seule fois :',
    ignore: 'Si ce n’est pas toi, ignore ce message : ton mot de passe ne change pas.',
    button: 'Choisir un nouveau mot de passe',
  },
  en: {
    subject: 'Trame: choose a new password',
    lead: 'You asked to change your Trame password. This link works for one hour, once:',
    ignore: 'If this was not you, ignore this message: your password does not change.',
    button: 'Choose a new password',
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The reset e-mail, in the person's language. */
export function resetMail(to: string, link: string, locale: Locale): OutgoingMail {
  const t = TEXTS[locale];
  return {
    to,
    subject: t.subject,
    text: `${t.lead}\n\n${link}\n\n${t.ignore}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
<p>${escape(t.lead)}</p>
<p><a href="${escape(link)}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${escape(t.button)}</a></p>
<p style="color:#6e6e73">${escape(t.ignore)}</p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}
