import type { OutgoingMail } from '@trame/accounts';
import type { OfferId } from './domain.ts';

type Locale = 'fr' | 'en';

const TEXTS = {
  fr: {
    paid: {
      subject: 'Trame : ton paiement est bien arrivé',
      plus: (day: string) => `Merci. Plus est ouvert jusqu’au ${day}.`,
      minutes: 'Merci. 60 minutes d’appel ont été ajoutées à ton compte. Elles n’expirent pas.',
      services:
        'Merci. 3 € de services ont été ajoutés à ton compte. Ils n’expirent pas, et servent une fois le crédit du mois utilisé.',
    },
    soon: {
      subject: (day: string) => `Trame : ton forfait Plus se termine le ${day}`,
      text: (day: string) =>
        `Ton forfait Plus se termine le ${day}. Rien n’est renouvelé ni prélevé tout seul : pour continuer, choisis une nouvelle période. Elle commencera à la fin de celle-ci.`,
    },
    over: {
      subject: 'Trame : tu es revenu au forfait gratuit',
      text: 'Ta période Plus est terminée. Rien n’est effacé : tes apps, tes espaces et leurs membres restent là, et tu peux y écrire. Le rangement quotidien et la copie dans ton Drive sont arrêtés, et tu as 10 minutes d’appel par mois.',
    },
    button: 'Voir mon forfait',
  },
  en: {
    paid: {
      subject: 'Trame: your payment arrived',
      plus: (day: string) => `Thank you. Plus is open until ${day}.`,
      minutes: 'Thank you. 60 minutes of calls were added to your account. They don’t expire.',
      services:
        'Thank you. €3 of services were added to your account. They don’t expire, and are used once the month’s own credit is.',
    },
    soon: {
      subject: (day: string) => `Trame: your Plus plan ends on ${day}`,
      text: (day: string) =>
        `Your Plus plan ends on ${day}. Nothing is renewed or charged by itself: to go on, choose a new period. It will start when this one ends.`,
    },
    over: {
      subject: 'Trame: you are back on the free plan',
      text: 'Your Plus period is over. Nothing is erased: your apps, your spaces and their members are still there, and you can write in them. The daily filing and the copy in your Drive have stopped, and you have 10 minutes of calls a month.',
    },
    button: 'See my plan',
  },
} as const;

const dayText = (date: Date, locale: Locale) =>
  date.toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function mail(
  to: string,
  locale: Locale,
  subject: string,
  text: string,
  publicUrl: string,
): OutgoingMail {
  const link = `${publicUrl}/plan`;
  return {
    to,
    subject,
    text: `${text}\n\n${TEXTS[locale].button} : ${link}\n\nTrame · contact@kete.digital`,
    html: `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#1d1d1f;max-width:480px">
<p>${text}</p>
<p><a href="${link}" style="display:inline-block;background:#4a50d6;color:#fff;padding:10px 16px;border-radius:3px;text-decoration:none">${TEXTS[locale].button}</a></p>
<p style="color:#6e6e73;font-size:12px">Trame · contact@kete.digital</p></div>`,
  };
}

export function paidMail(input: {
  to: string;
  locale: Locale;
  offer: OfferId;
  until: Date | null;
  publicUrl: string;
}): OutgoingMail {
  const t = TEXTS[input.locale].paid;
  const text =
    input.offer === 'services'
      ? t.services
      : input.offer === 'minutes' || !input.until
        ? t.minutes
        : t.plus(dayText(input.until, input.locale));
  return mail(input.to, input.locale, t.subject, text, input.publicUrl);
}

export function periodMail(input: {
  to: string;
  locale: Locale;
  until: Date;
  over: boolean;
  publicUrl: string;
}): OutgoingMail {
  const t = TEXTS[input.locale];
  const day = dayText(input.until, input.locale);
  return input.over
    ? mail(input.to, input.locale, t.over.subject, t.over.text, input.publicUrl)
    : mail(input.to, input.locale, t.soon.subject(day), t.soon.text(day), input.publicUrl);
}
