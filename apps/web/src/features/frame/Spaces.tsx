import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import { call } from '@/shared/data/api.ts';
import type { Space } from '@/shared/data/shapes.ts';
import { failure, useConsole } from '@/shared/data/context.tsx';
import { Faces } from '@/shared/ui/Face.tsx';
import * as m from '@/paraglide/messages.js';

export const initial = (text: string) => (text.trim()[0] ?? '?').toUpperCase();

/** The person's spaces, and a new one. */
export function SpaceRows({
  spaces,
  current,
  className,
  onPick,
  onNew,
}: Readonly<{
  spaces: Space[];
  current: string;
  className: string;
  onPick: (id: string) => void;
  onNew: () => void;
}>) {
  const { structure, viewer } = useConsole();
  // The people of the space on screen are known; the others keep their letter.
  const faces = viewer.faces && structure.people.length > 1;
  return (
    <>
      {spaces.map((sp) => (
        <button
          key={sp.id}
          type="button"
          className={`${className}${sp.id === current ? ' on' : ''}`}
          onClick={() => onPick(sp.id)}
        >
          {faces && sp.id === current && sp.kind === 'shared' ? (
            <Faces space={sp.id} people={structure.people} />
          ) : (
            <span className="spdot">{initial(sp.name)}</span>
          )}
          <span style={{ flex: 1, textAlign: 'left' }}>
            {sp.name}
            {sp.kind === 'personal' ? <small className="muted"> {m.space_private()}</small> : null}
          </span>
          {sp.id === current ? <Icon name="i-check" /> : null}
        </button>
      ))}
      <button type="button" className={className} onClick={onNew}>
        <Icon name="i-plus" />
        <span style={{ flex: 1, textAlign: 'left' }}>{m.space_new()}</span>
      </button>
    </>
  );
}

export function NewSpace({ onClose }: Readonly<{ onClose: () => void }>) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      const space = await call<Space>('POST', '/v1/spaces', { name });
      onClose();
      // The space is its own once people are in it: it opens on inviting them.
      await navigate({ href: `/s/${space.id}?invite=1` });
    } catch (e) {
      setError(failure(e));
    }
  }
  return (
    <>
      <div className="scrim on" onClick={onClose} />
      <form
        className="modal on form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ns-title"
        onSubmit={create}
      >
        <h3 id="ns-title">{m.space_new()}</h3>
        <p className="muted">{m.space_new_lead()}</p>
        <label className="field">
          <span>{m.space_name()}</span>
          <input
            className="finp"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            autoFocus
          />
        </label>
        {error ? (
          <p className="err" role="alert">
            {error}
          </p>
        ) : null}
        <div className="acts">
          <button className="btn pri" type="submit">
            {m.space_create()}
          </button>
          <button className="btn ghost" type="button" onClick={onClose}>
            {m.cancel()}
          </button>
        </div>
      </form>
    </>
  );
}
