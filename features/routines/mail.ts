import type { OutgoingMail } from '@trame/accounts';

type Locale = 'fr' | 'en';

/** Routine copy, in the person's language. */
export const TEXTS = {
  fr: {
    subjectRemind: 'Trame : rappel',
    subjectBrief: 'Trame : ton brief',
    subjectDeadline: 'Trame : échéances',
    deadlineHead: 'Échéances qui approchent :',
    briefSoon: 'Dans les 7 jours :',
    briefNothingSoon: 'Rien d’ici 7 jours.',
    briefWaiting: (n: number) =>
      n === 1 ? '1 changement attend ta décision.' : `${n} changements attendent ta décision.`,
    briefNotes: (n: number) => (n === 1 ? '1 note à ranger.' : `${n} notes à ranger.`),
    inDays: (n: number) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`),
    open: 'Ouvrir Trame',
    why: 'Tu reçois ce message parce que tu as créé cette routine. Tu peux la mettre en pause dans Réglages › Routines.',
  },
  en: {
    subjectRemind: 'Trame: reminder',
    subjectBrief: 'Trame: your brief',
    subjectDeadline: 'Trame: deadlines',
    deadlineHead: 'Deadlines coming up:',
    briefSoon: 'In the next 7 days:',
    briefNothingSoon: 'Nothing in the next 7 days.',
    briefWaiting: (n: number) =>
      n === 1 ? '1 change waits for your decision.' : `${n} changes wait for your decision.`,
    briefNotes: (n: number) => (n === 1 ? '1 note to file.' : `${n} notes to file.`),
    inDays: (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`),
    open: 'Open Trame',
    why: 'You get this message because you created this routine. You can pause it in Settings › Routines.',
  },
} as const;

const escape = (value: string) =>
  value.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A routine's message as an e-mail. */
export function routineMail(
  to: string,
  subject: string,
  lines: string[],
  link: string,
  locale: Locale,
): OutgoingMail {
  const t = TEXTS[locale];
  return {
    to,
    subject,
    text: `${lines.join('\n')}\n\n${link}\n\n${t.why}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
${lines.map((line) => `<p style="margin:0 0 6px">${escape(line)}</p>`).join('\n')}
<p style="margin-top:16px"><a href="${escape(link)}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${escape(t.open)}</a></p>
<p style="color:#6e6e73">${escape(t.why)}</p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}
