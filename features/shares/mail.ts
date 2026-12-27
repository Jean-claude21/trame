import type { ShareRight } from './domain.ts';

type Locale = 'fr' | 'en';
const TEXTS = {
  fr: {
    subject: (from: string, part: string) => `Trame : ${from} partage « ${part} » avec toi`,
    lead: (from: string, part: string) => `${from} partage « ${part} » avec toi dans Trame.`,
    read: 'Tu peux le lire.',
    edit: 'Tu peux le lire, y ajouter et corriger.',
    link: 'Ce lien marche sept jours, pour cette adresse :',
    button: 'Ouvrir',
    ignore: 'Si tu ne connais pas cette personne, ignore ce message.',
  },
  en: {
    subject: (from: string, part: string) => `Trame: ${from} shares “${part}” with you`,
    lead: (from: string, part: string) => `${from} shares “${part}” with you in Trame.`,
    read: 'You can read it.',
    edit: 'You can read it, add to it and correct it.',
    link: 'This link works for seven days, for this address:',
    button: 'Open',
    ignore: 'If you do not know this person, ignore this message.',
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** A name on one line: a subject holds nothing else. */
const line = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, 80);

/** The e-mail that brings a share, in the language of the person who shares. */
export function shareMail(input: {
  to: string;
  from: string;
  part: string;
  right: ShareRight;
  link: string;
  locale: Locale;
}) {
  const t = TEXTS[input.locale];
  const [from, part] = [line(input.from), line(input.part)];
  return {
    to: input.to,
    subject: t.subject(from, part),
    text: `${t.lead(from, part)}\n${t[input.right]}\n\n${t.link}\n${input.link}\n\n${t.ignore}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
<p>${escape(t.lead(from, part))}</p>
<p>${escape(t[input.right])}</p>
<p>${escape(t.link)}</p>
<p><a href="${escape(input.link)}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${escape(t.button)}</a></p>
<p style="color:#6e6e73">${escape(t.ignore)}</p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}
