import { Button } from '~/components/ui/button'
import { TooltipProvider } from '~/components/ui/tooltip'
import { FOLD_PATH } from '~/lib/brand'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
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
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'stylesheet', href: appCss },
      // Inline icon so browsers don't make a wasted /favicon.ico request.
      {
        rel: 'icon',
        href: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="#18181b"/><path transform="translate(2 1)" d="${FOLD_PATH}" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}`,
      },
    ],
    scripts: [{ children: themeInitScript }],
  }),
  component: RootComponent,
  notFoundComponent: () => (
    <AuthShell>
      <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border bg-card p-8 shadow-2xs">
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-xs font-medium text-muted-foreground">404</p>
          <h1 className="text-2xl font-semibold tracking-tight">Page not found</h1>
          <p className="text-sm text-pretty text-muted-foreground">
            Check the address for typos, or head back to the home page.
          </p>
        </div>
        <div>
          <Button asChild>
            <a href="/">Go to the home page</a>
          </Button>
        </div>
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
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
        <Toaster closeButton toastOptions={{ className: 'link-toast' }} position="bottom-right" />
        <Scripts />
      </body>
    </html>
  )
}
