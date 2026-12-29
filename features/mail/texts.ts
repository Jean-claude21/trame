export const TEXTS = {
  fr: {
    never: (who: string) => `Ne montre plus les messages de ${who}.`,
    send: (to: string) => `Message à ${to}`,
  },
  en: {
    never: (who: string) => `Do not show messages from ${who} any more.`,
    send: (to: string) => `Message to ${to}`,
  },
} as const;
