import { type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';

export function useClose() {
  const navigate = useNavigate();
  return () =>
    void navigate({
      to: '.',
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        e: undefined,
        add: undefined,
        f: undefined,
        at: undefined,
      }),
    });
}

export function SheetHead({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  const close = useClose();
  return (
    <div className="sh-h">
      <b>{title}</b>
      <div className="sp" />
      {children}
      <button
        className="iconbtn"
        type="button"
        aria-label={m.close()}
        title={m.close()}
        onClick={close}
      >
        <Icon name="i-x" />
      </button>
    </div>
  );
}
