import { createFileRoute } from '@tanstack/react-router';
import { Entry } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';

/** An address outside, opened only when the person says so: it is named before anything loads. */
export const Route = createFileRoute('/go')({
  validateSearch: (s: Record<string, unknown>) => ({ to: typeof s.to === 'string' ? s.to : '' }),
  head: () => ({ meta: [{ title: m.go_title() }, { name: 'robots', content: 'noindex' }] }),
  component: Go,
});

function Go() {
  const { to } = Route.useSearch();
  const { viewer } = Route.useRouteContext();
  const url = URL.canParse(to) ? new URL(to) : null;
  const mail = url?.protocol === 'mailto:';
  const known = url && (mail || url.protocol === 'https:' || url.protocol === 'http:');
  const host = mail ? url.pathname : (url?.host ?? '');
  return (
    <Entry signedIn={Boolean(viewer)}>
      <h1>{m.go_title()}</h1>
      {known ? (
        <>
          <p className="lead">{m.go_lead({ host })}</p>
          <p className="go-to">{to}</p>
          <a className="btn pri" href={url.href} rel="noopener noreferrer nofollow">
            {m.go_open({ host })}
          </a>
        </>
      ) : (
        <p className="lead">{m.go_wrong()}</p>
      )}
    </Entry>
  );
}
