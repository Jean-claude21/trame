import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Icon } from '@trame/design';
import type { Field, Kind } from './api.ts';
import { useConsole } from './context.tsx';
import { PageHead } from './Shell.tsx';
import * as m from '@/paraglide/messages.js';

const KIND_NAME: Record<Exclude<Kind, 'link' | 'file'>, () => string> = {
  text: m.kind_text,
  date: m.kind_date,
  money: m.kind_money,
  number: m.kind_number,
  choice: m.kind_choice,
};

interface Draft {
  label: string;
  kind: keyof typeof KIND_NAME;
  options: string;
  deadline: boolean;
}

/** A stable key from a label (same rule as the structure domain's `keyFrom`). */
function keyFrom(label: string, taken: Set<string>): string {
  const stem =
    label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, 'f_$1')
      .slice(0, 36) || 'field';
  let key = stem;
  for (let i = 2; taken.has(key); i++) key = `${stem}_${i}`;
  taken.add(key);
  return key;
}

/**
 * A new app with its first type, in one Change (mockup structure editor, short form): the app's
 * name, what one entry is, and its fields. The guard of types answers if the name is taken.
 */
export function NewAppView() {
  const { space, structure, submit } = useConsole();
  const navigate = useNavigate();
  const [app, setApp] = useState('');
  const [type, setType] = useState('');
  const [fields, setFields] = useState<Draft[]>([
    { label: '', kind: 'text', options: '', deadline: false },
  ]);
  const used = structure.apps.map((a) => a.hue);
  const hue = [250, 150, 30, 320, 200, 90, 0].find((h) => !used.includes(h)) ?? 250;

  const set = (i: number, patch: Partial<Draft>) =>
    setFields((list) => list.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  async function create(e: FormEvent) {
    e.preventDefault();
    const taken = new Set(['title']);
    const built: Field[] = [
      { key: 'title', label: m.field_title(), kind: 'text', long: false, unique: false },
    ];
    for (const f of fields.filter((x) => x.label.trim())) {
      const key = keyFrom(f.label, taken);
      const label = f.label.trim();
      if (f.kind === 'text') built.push({ key, label, kind: 'text', long: false, unique: false });
      if (f.kind === 'date') built.push({ key, label, kind: 'date', deadline: f.deadline });
      if (f.kind === 'money') built.push({ key, label, kind: 'money', currency: 'EUR' });
      if (f.kind === 'number') built.push({ key, label, kind: 'number' });
      if (f.kind === 'choice') {
        const options = [
          ...new Set(
            f.options
              .split(',')
              .map((o) => o.trim())
              .filter(Boolean),
          ),
        ];
        built.push({ key, label, kind: 'choice', options, multiple: false });
      }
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
        <form className="form" onSubmit={create}>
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
          <label className="field">
            <span>{m.type_name()}</span>
            <input
              className="finp"
              value={type}
              onChange={(e) => setType(e.target.value)}
              maxLength={60}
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
                  onChange={(e) => set(i, { kind: e.target.value as Draft['kind'] })}
                >
                  {Object.entries(KIND_NAME).map(([k, name]) => (
                    <option key={k} value={k}>
                      {name()}
                    </option>
                  ))}
                </select>
                <span className="hm">
                  {f.kind === 'choice' ? (
                    <input
                      className="finp"
                      aria-label={m.field_options()}
                      placeholder={m.field_options()}
                      value={f.options}
                      onChange={(e) => set(i, { options: e.target.value })}
                    />
                  ) : f.kind === 'date' ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={f.deadline}
                        onChange={(e) => set(i, { deadline: e.target.checked })}
                      />
                      {m.field_deadline()}
                    </label>
                  ) : null}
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
                onClick={() =>
                  setFields((list) => [
                    ...list,
                    { label: '', kind: 'text', options: '', deadline: false },
                  ])
                }
              >
                <Icon name="i-plus" />
                {m.field_add()}
              </button>
            </div>
          </div>
          <div className="acts">
            <button className="btn pri" type="submit">
              {m.app_create()}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
