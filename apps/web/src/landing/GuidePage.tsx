import { Fragment, useState } from 'react';
import { PublicFrame } from './Frame.tsx';
import { ADDRESS, GUIDES, GUIDES_DATE, guideIds, type GuideId } from './guides.ts';
import type { Capabilities } from './Landing.tsx';
import { c, useTimers } from './motion.ts';
import { copyText } from './parts.tsx';
import { LANDING, type Lang } from './texts.ts';

function Sentence({ text, lang }: Readonly<{ text: string; lang: Lang }>) {
  const t = LANDING[lang];
  const { after } = useTimers();
  const [copied, setCopied] = useState(false);
  return (
    <li>
      <span>{text}</span>
      <button
        type="button"
        className={c('btn sec')}
        aria-live="polite"
        onClick={() =>
          void copyText(text).then((done) => {
            if (!done) return;
            setCopied(true);
            after(1800, () => setCopied(false));
          })
        }
      >
        {copied ? t.copied : t.copy}
      </button>
    </li>
  );
}

/** A useful page or a help page: words, steps, tables and sentences to copy. */
export function GuidePage({
  id,
  lang,
  caps,
  signedIn,
}: Readonly<{
  id: GuideId;
  lang: Lang;
  caps: Capabilities;
  signedIn: boolean;
}>) {
  const t = LANDING[lang];
  const address = `${caps.address}/mcp`;
  const guide = GUIDES[lang][id];
  const sells = caps.offers.includes('plus_month');
  const pages = guideIds(sells);
  const say = (text: string) =>
    text.split(ADDRESS).map((part, i) => (
      <Fragment key={i}>
        {i ? <code>{address}</code> : null}
        {part}
      </Fragment>
    ));
  const day = new Date(`${GUIDES_DATE}T12:00:00Z`).toLocaleDateString(
    lang === 'fr' ? 'fr-FR' : 'en-GB',
    { dateStyle: 'long', timeZone: 'UTC' },
  );
  return (
    <PublicFrame lang={lang} signedIn={signedIn} prices={sells}>
      <div className={c('guide')}>
        <nav aria-label={t.help}>
          {pages.map((page) => (
            <a key={page} href={`/${lang}/${page}`} aria-current={page === id ? 'page' : undefined}>
              {GUIDES[lang][page].title}
            </a>
          ))}
        </nav>
        <article>
          <h1>{guide.title}</h1>
          <p className={c('lead')}>{guide.lead}</p>
          {guide.parts.map((part) => (
            <section key={part.title}>
              <h2>{part.title}</h2>
              {part.steps ? (
                <ol>
                  {part.steps.map((step) => (
                    <li key={step}>{say(step)}</li>
                  ))}
                </ol>
              ) : null}
              {part.table ? (
                <div className={c('tb')} tabIndex={0} role="group" aria-label={part.title}>
                  <table>
                    <thead>
                      <tr>
                        {part.table[0]!.map((name) => (
                          <th key={name} scope="col">
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {part.table.slice(1).map((row) => (
                        <tr key={row[0]}>
                          {row.map((cell, i) =>
                            i ? (
                              <td key={i}>{cell}</td>
                            ) : (
                              <th key={i} scope="row">
                                {cell}
                              </th>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {part.text?.map((text) => (
                <p key={text}>{say(text)}</p>
              ))}
              {part.say ? (
                <ul className={c('says2')}>
                  {part.say.map((text) => (
                    <Sentence key={text} text={text} lang={lang} />
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
          <footer>
            <p>
              {t.checked} <time dateTime={GUIDES_DATE}>{day}</time>
              {guide.sources?.map(([name, href]) => (
                <Fragment key={href}>
                  {' · '}
                  <a href={href} rel="noreferrer">
                    {name}
                  </a>
                </Fragment>
              ))}
            </p>
            <h2>{t.next}</h2>
            <ul>
              {guide.next
                .filter((page) => pages.includes(page))
                .map((page) => (
                  <li key={page}>
                    <a href={`/${lang}/${page}`}>{GUIDES[lang][page].title}</a>
                  </li>
                ))}
            </ul>
          </footer>
        </article>
      </div>
    </PublicFrame>
  );
}
