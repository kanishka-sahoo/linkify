import { createFileRoute } from '@tanstack/react-router'
import { shortcut } from '~/lib/tool-visit.server'
export const Route = createFileRoute('/go/$')({
  server: { handlers: { GET: ({ request }) => shortcut(request), POST: ({ request }) => shortcut(request) } },
})
