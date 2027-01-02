import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

const ASK = 'trame:ask';
/** Asks Trame from anywhere, even above the conversation: a message of refusal stands there. */
export const askTrame = (text: string) =>
  window.dispatchEvent(new CustomEvent<string>(ASK, { detail: text }));
export function onAsked(heard: (text: string) => void) {
  const listen = (e: Event) => heard((e as CustomEvent<string>).detail);
  window.addEventListener(ASK, listen);
  return () => window.removeEventListener(ASK, listen);
}

/** « How do I do this? »: Trame opens with the question already asked (spec 107). */
export function AskHow({ question }: Readonly<{ question: string }>) {
  return (
    <button className="btn sm ghost" type="button" onClick={() => askTrame(question)}>
      <Icon name="m-trame" />
      {m.how_to()}
    </button>
  );
}
