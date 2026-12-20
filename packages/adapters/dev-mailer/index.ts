export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Keeps every e-mail in memory and tells `onMail` (the server logs the link in development). */
export function devMailer(onMail: (mail: Mail) => void = () => {}) {
  const outbox: Mail[] = [];
  return {
    outbox,
    async send(mail: Mail): Promise<void> {
      outbox.push(mail);
      onMail(mail);
    },
  };
}
