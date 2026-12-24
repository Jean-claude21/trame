import type { ReactNode } from 'react';
import { createRootRoute, HeadContent, Outlet, ScriptOnce, Scripts } from '@tanstack/react-router';
import { IconSprite, THEME_BOOT_SCRIPT } from '@trame/design';
import trameCss from '@trame/design/trame.css?url';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { getViewer } from '@/account/viewer.ts';

export const Route = createRootRoute({
  // Who is there, once per navigation; screens decide where to send a visitor.
  beforeLoad: async () => ({ viewer: await getViewer() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      // No frame of the console opens an outside address, whatever is written in it.
      { httpEquiv: 'Content-Security-Policy', content: "frame-src 'self'" },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.meta_title() },
      { name: 'description', content: m.meta_description() },
    ],
    links: [
      {
        rel: 'preload',
        href: '/fonts/inter-latin-wght-normal.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: trameCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'apple-touch-icon', href: '/icons/apple-180.png' },
    ],
  }),
  component: () => (
    <Document>
      <Outlet />
    </Document>
  ),
});

function Document({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // The theme is set before paint by the boot script, so the server markup cannot know it.
    <html lang={getLocale()} suppressHydrationWarning>
      <head>
        <ScriptOnce>{THEME_BOOT_SCRIPT}</ScriptOnce>
        <HeadContent />
      </head>
      <body>
        <IconSprite />
        {children}
        <Scripts />
      </body>
    </html>
  );
}
