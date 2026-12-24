import { createFileRoute, notFound } from '@tanstack/react-router';
import { readCaps } from '@/landing/caps.ts';
import { Landing } from '@/landing/Landing.tsx';
import { publicHead } from '@/landing/seo.ts';
import { isLang } from '@/landing/texts.ts';

/** The public page, one address per language: /fr and /en (spec 065). */
export const Route = createFileRoute('/$lang/')({
  beforeLoad: ({ params }) => {
    if (!isLang(params.lang)) throw notFound();
  },
  loader: readCaps,
  head: ({ params, loaderData }) =>
    isLang(params.lang) && loaderData ? publicHead(params.lang, loaderData) : {},
  component: Home,
});

function Home() {
  const { lang } = Route.useParams();
  const { viewer } = Route.useRouteContext();
  const caps = Route.useLoaderData();
  return isLang(lang) ? <Landing lang={lang} caps={caps} signedIn={Boolean(viewer)} /> : null;
}
