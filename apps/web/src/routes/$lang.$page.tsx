import { createFileRoute, notFound } from '@tanstack/react-router';
import { readCaps } from '@/landing/caps.ts';
import { GuidePage } from '@/landing/GuidePage.tsx';
import { guideIds, isGuide } from '@/landing/guides.ts';
import { publicHead } from '@/landing/seo.ts';
import { isLang } from '@/landing/texts.ts';

/** A useful page or a help page, one address per language: /fr/help, /en/help (spec 065). */
export const Route = createFileRoute('/$lang/$page')({
  beforeLoad: ({ params }) => {
    if (!isLang(params.lang) || !isGuide(params.page)) throw notFound();
  },
  loader: async ({ params }) => {
    const caps = await readCaps();
    if (!guideIds(caps.offers.includes('plus_month')).some((id) => id === params.page))
      throw notFound();
    return caps;
  },
  head: ({ params, loaderData }) =>
    isLang(params.lang) && isGuide(params.page) && loaderData
      ? publicHead(params.lang, loaderData, params.page)
      : {},
  component: Page,
});

function Page() {
  const { lang, page } = Route.useParams();
  const { viewer } = Route.useRouteContext();
  const caps = Route.useLoaderData();
  if (!isLang(lang) || !isGuide(page)) return null;
  return <GuidePage key={page} id={page} lang={lang} caps={caps} signedIn={Boolean(viewer)} />;
}
