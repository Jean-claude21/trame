import type { Field } from '@/shared/data/shapes.ts';
import { KIND_NAME } from './KindSelect.tsx';
import * as m from '@/paraglide/messages.js';

/** What a model holds, as the server tells it before and after its link exists (spec 111). */
export interface ModelShown {
  name: string;
  description: string;
  makes: { kind: 'type' | 'view' | 'skill' | 'routine'; name: string }[];
  lists: { name: string; fields: { label: string; kind: Field['kind']; options?: string[] }[] }[];
}

/** The lists of a model with their details, then its views and what it does, by their names. */
export function ModelDrawing({ model }: Readonly<{ model: ModelShown }>) {
  const names = (kind: string) => model.makes.filter((x) => x.kind === kind).map((x) => x.name);
  const views = names('view');
  const does = names('routine');
  return (
    <div className="model">
      <div className="erd grid">
        {model.lists.map((l, i) => (
          <section className="erd-t" key={i}>
            <header>
              <b>{l.name}</b>
            </header>
            <ul>
              {l.fields.map((f, n) => (
                <li key={n}>
                  <span>{f.label}</span>
                  <span className="k">{KIND_NAME[f.kind]()}</span>
                  {f.options?.length ? <span className="opts">{f.options.join(' · ')}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <dl>
        {views.length ? (
          <div>
            <dt>{m.ready_views()}</dt>
            <dd>{views.join(', ')}</dd>
          </div>
        ) : null}
        {does.length ? (
          <div>
            <dt>{m.model_does()}</dt>
            <dd>{does.join(', ')}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
