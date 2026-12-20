/** An e-mail to one person. Implemented in packages/adapters/ (a real sender, or the dev outbox). */
export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}
