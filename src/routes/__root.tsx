import { FOLD_PATH } from '~/lib/brand'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { Toaster } from 'sonner'
import type { ReactNode } from 'react'
import appCss from '~/styles.css?url'
import { themeInitScript } from '~/components/theme-toggle'
import { AuthShell } from '~/components/auth-shell'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Linkify' },
    ],
    links: [
      {rel:'manifest',href:'/manifest.webmanifest'},
      { rel: 'stylesheet', href: appCss },
      // Inline icon so browsers don't make a wasted /favicon.ico request.
      {
        rel: 'icon',
        href: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="#304ccc"/><path transform="translate(2 1)" d="${FOLD_PATH}" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}`,
      },
    ],
    scripts: [{ children: themeInitScript }],
  }),
  component: RootComponent,
  notFoundComponent: () => (
    <AuthShell>
      <div className="grid w-full max-w-md gap-3 rounded-2xl border bg-card p-8">
        <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-pretty text-muted-foreground">
          Check the address for typos, or start from the home page.
        </p>
        <a href="/" className="mt-3 inline-flex h-10 w-fit items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 dark:bg-[#405ed7] dark:text-white">Go to the home page</a>
      </div>
    </AuthShell>
  ),
})

function RootComponent() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // The inline theme script sets class="dark" before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster richColors position="bottom-right" />
        <Scripts />
      </body>
    </html>
  )
}
