import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import type { Field, Kind } from './api.ts';
import {
  buildField,
  draftReady,
  EMPTY_DRAFT,
  FieldSettings,
  KIND_NAME,
  NEW_KINDS,
  type FieldDraft,
} from './fieldDraft.tsx';
import { AskForApp } from './AskForApp.tsx';
import { useConsole } from './context.tsx';
import { PageHead } from './Shell.tsx';
import { keyFrom } from './views.ts';
import * as m from '@/paraglide/messages.js';

/**
 * A new app with its first collection, or a collection on its own (spec 021), in one Change
 * (mockup structure editor, short form): the names, and the fields. The guard of types answers if
 * the name is taken.
 */
export function NewAppView() {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [alone, setAlone] = useState(false);
  const [app, setApp] = useState('');
  const [type, setType] = useState('');
  const [fields, setFields] = useState<FieldDraft[]>([EMPTY_DRAFT]);
  const used = structure.apps.map((a) => a.hue);
  const hue = [250, 150, 30, 320, 200, 90, 0].find((h) => !used.includes(h)) ?? 250;

  const set = (i: number, patch: Partial<FieldDraft>) =>
    setFields((list) => list.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  async function create(e: FormEvent) {
    e.preventDefault();
    const taken = new Set(['title']);
    const built: Field[] = [
      { key: 'title', label: m.field_title(), kind: 'text', long: false, unique: false },
    ];
    for (const f of fields.filter(draftReady)) built.push(buildField(f, keyFrom(f.label, taken)));
    if (alone) {
      const change = await submit(
        { ops: [{ op: 'type.create', type: { name: type, fields: built } }] },
        m.toast_type_created({ name: type }),
      );
      const id = change?.effects.find((x) => x.kind === 'type.created')?.id;
      if (change?.state === 'applied' && id)
        await navigate({ to: '/s/$space/c/$type', params: { space: space.id, type: id } });
      return;
    }
    const change = await submit(
      {
        ops: [
          { op: 'app.create', app: { name: app, hue } },
          { op: 'type.create', appOp: 0, type: { name: type || app, fields: built } },
        ],
      },
      m.toast_app_created({ name: app }),
    );
    if (change?.state === 'applied') {
      const id = change.effects.find((x) => x.kind === 'app.created')?.id;
      if (id) await navigate({ to: '/s/$space/app/$app', params: { space: space.id, app: id } });
    }
  }

  return (
    <>
      <PageHead title={m.app_new()} sub={m.app_new_sub()} />
      <div className="pb" style={{ maxWidth: 720 }}>
        <section className="blk askapp-top">
          <p className="hint">{m.idea_lead()}</p>
          <AskForApp />
        </section>
        <div className="sec-h">
          <h3>{m.idea_or()}</h3>
        </div>
        <form className="form" onSubmit={create}>
          <div className="seg" role="radiogroup" aria-label={m.new_what()}>
            <button
              type="button"
              role="radio"
              aria-checked={!alone}
              className={alone ? '' : 'on'}
              onClick={() => setAlone(false)}
            >
              {m.new_app_with_collection()}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={alone}
              className={alone ? 'on' : ''}
              onClick={() => setAlone(true)}
            >
              {m.collection_alone()}
            </button>
          </div>
          <p className="hint" style={{ marginTop: 8 }}>
            {alone ? m.new_alone_hint() : m.new_app_hint()}
          </p>
          {alone ? null : (
            <label className="field">
              <span>{m.app_name()}</span>
              <input
                className="finp"
                value={app}
                onChange={(e) => setApp(e.target.value)}
                maxLength={60}
                required
                placeholder={m.app_name_example()}
              />
            </label>
          )}
          <label className="field">
            <span>{m.type_name()}</span>
            <input
              className="finp"
              value={type}
              onChange={(e) => setType(e.target.value)}
              maxLength={60}
              required={alone}
              placeholder={m.type_name_example()}
            />
          </label>
          <div className="sh-sec">{m.fields_title()}</div>
          <p className="hint">{m.fields_hint()}</p>
          <div className="fields">
            <div className="fr2 hd">
              <span />
              <span>{m.field_name()}</span>
              <span>{m.field_kind()}</span>
              <span className="hm">{m.field_setting()}</span>
              <span />
            </div>
            {fields.map((f, i) => (
              <div className="fr2" key={i}>
                <Icon name="i-note" />
                <input
                  className="finp"
                  aria-label={m.field_name()}
                  value={f.label}
                  onChange={(e) => set(i, { label: e.target.value })}
                  maxLength={60}
                />
                <select
                  className="finp"
                  aria-label={m.field_kind()}
                  value={f.kind}
                  onChange={(e) => set(i, { kind: e.target.value as Kind })}
                >
                  {NEW_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_NAME[k]()}
                    </option>
                  ))}
                </select>
                <span className="hm">
                  <FieldSettings
                    draft={f}
                    structure={structure}
                    onChange={(patch) => set(i, patch)}
                  />
                </span>
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={m.field_remove()}
                  title={m.field_remove()}
                  onClick={() => setFields((list) => list.filter((_, j) => j !== i))}
                >
                  <Icon name="i-x" />
                </button>
              </div>
            ))}
            <div className="fr2">
              <span />
              <button
                className="btn sm ghost"
                type="button"
                style={{ justifySelf: 'start' }}
                onClick={() => setFields((list) => [...list, EMPTY_DRAFT])}
              >
                <Icon name="i-plus" />
                {m.field_add()}
              </button>
            </div>
          </div>
          <div className="acts">
            <button className="btn pri" type="submit">
              {alone ? m.type_create() : m.app_create()}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
