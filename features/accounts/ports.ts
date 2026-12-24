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

/** Who Google says the person is. `verified`: Google vouches that the address is theirs. */
export interface OutsidePerson {
  sub: string;
  email: string;
  verified: boolean;
  name: string | null;
}

/** « Continue with Google ». Implemented in packages/adapters/google-sign-in. */
export interface Identity {
  /** Names its return address: `/auth/<id>/callback`. */
  id: string;
  authUrl(state: string, verifier: string): string;
  person(code: string, verifier: string): Promise<OutsidePerson>;
}
