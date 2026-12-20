import type { InviteRole } from './domain.ts';
import type { OutgoingMail } from './ports.ts';

type Locale = 'fr' | 'en';

const ROLE: Record<Locale, Record<InviteRole, string>> = {
  fr: {
    read: 'lire : tu vois tout, sans rien changer',
    propose: 'proposer : tu proposes des changements, qui attendent un accord',
    edit: 'modifier : tu ranges et corriges ; tout reste annulable',
  },
  en: {
    read: 'read: you see everything, without changing anything',
    propose: 'suggest: you suggest changes, which wait for approval',
    edit: 'edit: you file and fix; everything stays undoable',
  },
};

const TEXTS = {
  fr: {
    subject: (space: string) => `Trame : invitation dans l’espace « ${space} »`,
    lead: (from: string, space: string) => `${from} t’invite dans l’espace « ${space} » de Trame.`,
    role: 'Ton rôle :',
    link: 'Ce lien marche sept jours, une seule fois :',
    button: 'Voir l’invitation',
    ignore: 'Si tu ne connais pas cette personne, ignore ce message.',
  },
  en: {
    subject: (space: string) => `Trame: invitation to the “${space}” space`,
    lead: (from: string, space: string) => `${from} invites you to the “${space}” space in Trame.`,
    role: 'Your role:',
    link: 'This link works for seven days, once:',
    button: 'See the invitation',
    ignore: 'If you do not know this person, ignore this message.',
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The invitation e-mail, in the language of the person who invites. */
export function inviteMail(input: {
  to: string;
  from: string;
  space: string;
  role: InviteRole;
  link: string;
  locale: Locale;
}): OutgoingMail {
  const t = TEXTS[input.locale];
  const role = ROLE[input.locale][input.role];
  return {
    to: input.to,
    subject: t.subject(input.space),
    text: `${t.lead(input.from, input.space)}\n${t.role} ${role}.\n\n${t.link}\n${input.link}\n\n${t.ignore}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
<p>${escape(t.lead(input.from, input.space))}</p>
<p>${escape(t.role)} ${escape(role)}.</p>
<p>${escape(t.link)}</p>
<p><a href="${escape(input.link)}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${escape(t.button)}</a></p>
<p style="color:#6e6e73">${escape(t.ignore)}</p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}
