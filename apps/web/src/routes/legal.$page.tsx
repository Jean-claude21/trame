import { createFileRoute, notFound } from '@tanstack/react-router';
import { isLegalKey, LEGAL, LEGAL_DATES } from '@/legal/index.ts';
import { Entry } from '@/account/Entry.tsx';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export const Route = createFileRoute('/legal/$page')({
  beforeLoad: ({ params }) => {
    if (!isLegalKey(params.page)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [
      {
        title: isLegalKey(params.page)
          ? `${LEGAL[getLocale()][params.page].title} · ${m.meta_title()}`
          : m.meta_title(),
      },
    ],
  }),
  component: LegalPage,
});

function LegalPage() {
  const { page } = Route.useParams();
  const { viewer } = Route.useRouteContext();
  if (!isLegalKey(page)) return null;
  const content = LEGAL[getLocale()][page];
  return (
    <Entry wide signedIn={Boolean(viewer)}>
      <h1>{content.title}</h1>
      <p className="lead">
        {content.lead} {m.legal_updated({ date: LEGAL_DATES[page] })}
      </p>
      <div className="legal-body">
        {content.sections.map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            {/* Written by us in legal/content.*.ts, never from user input. */}
            <div dangerouslySetInnerHTML={{ __html: section.html }} />
          </section>
        ))}
      </div>
    </Entry>
  );
}
