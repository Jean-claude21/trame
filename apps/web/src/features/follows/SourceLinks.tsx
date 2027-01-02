import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { BRANDS, Icon } from '@trame/design';
import * as m from '@/paraglide/messages.js';
import { call } from '@/shared/data/api.ts';
import { useConsole } from '@/shared/data/context.tsx';
import type { Source } from './follows.ts';

/** The tools with a page of their own: what they hold is looked at before anything enters (spec 130). */
export function SourceLinks() {
  const { space } = useConsole();
  const [sources, setSources] = useState<Source[]>([]);
  useEffect(() => {
    call<{ sources: Source[] }>('GET', '/v1/me/sources').then(
      (r) => setSources(r.sources.filter((s) => s.signsIn)),
      () => undefined,
    );
  }, []);
  return sources.map((s) => (
    <Link
      key={s.id}
      className="srow source-link"
      to="/s/$space/source/$tool"
      params={{ space: space.id, tool: s.id }}
    >
      <Icon name={BRANDS[s.id]?.icon ?? 'i-plug'} />
      <span className="body">
        <b>{s.name}</b>
        <small>
          {s.opened.length ? s.opened.map((o) => o.name).join(', ') : m.source_lead_short()}
        </small>
      </span>
      <Icon name="i-chev" />
    </Link>
  ));
}
