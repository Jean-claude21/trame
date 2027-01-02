import { BRANDS, Icon } from '@trame/design';
import { toolLogo } from '@/shared/data/tools.ts';
import { workText } from './TalkView.tsx';
import type { Service, Shown } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

/** Said after a name: no capital, unless it is a word of its own (« SMS »). */
const after = (does: string) => does.replace(/^\p{Lu}(?=\P{Lu})/u, (c) => c.toLowerCase());
const nameOf = (s: Service) => s.name || (s.preset && BRANDS[s.preset]?.name) || '';

/** What Trame is doing now: a connected service by its logo, its name and what it does (spec 085). */
export function Working({ work, service }: Readonly<{ work: string; service: Service | null }>) {
  if (!service) return <>{workText(work)}</>;
  const name = nameOf(service);
  return (
    <span className="svc">
      <Icon name={toolLogo(service.preset)} />
      {service.does ? (
        <span>
          <b>{name}</b> · {after(service.does)}
        </span>
      ) : (
        <span>{m.talk_w_tool({ tool: name })}</span>
      )}
    </span>
  );
}

/** Which services an answer comes from, each once, with what it was asked. */
export function Used({ shown }: Readonly<{ shown: Shown[] }>) {
  const by = new Map<string, Service & { all: string[] }>();
  for (const s of shown)
    if (s.kind === 'used') {
      const name = nameOf(s);
      const known = by.get(name) ?? { ...s, name, all: [] };
      if (s.does && !known.all.includes(s.does)) known.all.push(s.does);
      by.set(name, known);
    }
  if (!by.size) return null;
  return (
    <ul className="used" aria-label={m.talk_used()}>
      {[...by.values()].map((s) => (
        <li key={s.name} className="svc" title={s.all.join('\n') || undefined}>
          <Icon name={toolLogo(s.preset)} />
          <span>
            <b>{s.name}</b>
            {s.all.length ? (
              <>
                <i> · </i>
                {after(s.all.at(-1)!)}
              </>
            ) : null}
            {s.all.length > 1 ? ` ${m.talk_used_more({ count: s.all.length - 1 })}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}
