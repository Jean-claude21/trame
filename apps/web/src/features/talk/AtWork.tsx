import { BRANDS, Icon } from '@trame/design';
import { toolLogo } from '@/shared/data/tools.ts';
import type { Service, Shown } from '@/shared/data/talk.ts';
import * as m from '@/paraglide/messages.js';

const WORK: Record<string, () => string> = {
  find: m.talk_w_find,
  count: m.talk_w_find,
  show: m.talk_w_show,
  look: m.talk_w_show,
  skill: m.talk_w_show,
  draw: m.talk_w_draw,
  tools: m.talk_w_tools,
  search_web: m.talk_w_web,
  remember: m.talk_w_write,
  change: m.talk_w_write,
  schedule: m.talk_w_write,
  delegate: m.talk_w_delegate,
  upload: m.talk_w_write,
  keep_file: m.talk_w_write,
  take_photo: m.talk_w_photo,
  decide: m.talk_w_write,
  shape: m.talk_w_shape,
  manage: m.talk_w_manage,
  confirm: m.talk_w_manage,
};
const workText = (tool: string) =>
  tool === '' ? m.talk_thinking() : (WORK[tool]?.() ?? m.talk_w_tool({ tool }));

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
