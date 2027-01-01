/** What someone who asked for something is told once Trame can do it. */
export const TEXTS = {
  fr: {
    subject: 'Trame sait maintenant faire ce que tu avais demandé',
    text: (need: string) =>
      `Tu avais demandé quelque chose que Trame ne savait pas faire (noté : « ${need} »). C’est maintenant possible. Redemande-le à Trame avec tes mots.`,
    button: 'Ouvrir Trame',
  },
  en: {
    subject: 'Trame can now do what you asked for',
    text: (need: string) =>
      `You had asked for something Trame could not do (noted: “${need}”). It is possible now. Ask Trame again, in your own words.`,
    button: 'Open Trame',
  },
} as const;
