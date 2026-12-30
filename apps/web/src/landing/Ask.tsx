import { useId, useRef, useState, type FormEvent } from 'react';
import { c } from './motion.ts';
import type { LandingTexts } from './texts.ts';

/** « Que veux-tu organiser ? »: the first line of the page, and its last. */
export function Ask({
  t,
  start = '',
  onAsk,
}: Readonly<{ t: LandingTexts; start?: string; onAsk: (said: string) => void }>) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(start);
  const [empty, setEmpty] = useState(false);
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) return onAsk(text.trim());
    setEmpty(true);
    field.current?.focus();
  };
  return (
    <form className={c('ask')} onSubmit={send} noValidate>
      <label className={c('vh')} htmlFor={id}>
        {t.ask}
      </label>
      <input
        ref={field}
        id={id}
        value={text}
        placeholder={t.ask}
        autoComplete="off"
        maxLength={160}
        aria-invalid={empty || undefined}
        onChange={(e) => {
          setText(e.target.value);
          setEmpty(false);
        }}
      />
      <button className={c('btn pri')} type="submit">
        {t.go}
      </button>
      <p className={c('err')} role="status">
        {empty ? t.empty : null}
      </p>
    </form>
  );
}
