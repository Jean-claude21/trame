import { createFileRoute, notFound } from '@tanstack/react-router';
import { readCaps } from '@/landing/caps.ts';
import { HowPage } from '@/landing/HowPage.tsx';
import { publicHead } from '@/landing/seo.ts';
import { isLang } from '@/landing/texts.ts';

/** « Comment ça marche », one address per language: /fr/how and /en/how (spec 099). */
export const Route = createFileRoute('/$lang/how')({
  beforeLoad: ({ params }) => {
    if (!isLang(params.lang)) throw notFound();
  },
  loader: readCaps,
  head: ({ params, loaderData }) =>
    isLang(params.lang) && loaderData ? publicHead(params.lang, loaderData, 'how') : {},
  component: Page,
});

function Page() {
  const { lang } = Route.useParams();
  const { viewer } = Route.useRouteContext();
  const caps = Route.useLoaderData();
  return isLang(lang) ? <HowPage lang={lang} caps={caps} signedIn={Boolean(viewer)} /> : null;
}
