/** One e-mail, the shape of the accounts feature's `OutgoingMail` (adapters import no feature). */
export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Sends through Resend's HTTP API. Throws with the status only: the key never reaches a log. */
export function resendMailer(options: { apiKey: string; from: string; fetch?: typeof fetch }) {
  const send = options.fetch ?? fetch;
  return {
    async send(mail: Mail): Promise<void> {
      const response = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: options.from,
          to: [mail.to],
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        }),
      });
      if (!response.ok) throw new Error(`resend: ${response.status}`);
    },
  };
}
