import { createFileRoute } from '@tanstack/react-router'
import { report } from '~/lib/tool-visit.server'
export const Route = createFileRoute('/report/$id')({
  server: { handlers: { GET: ({ params }) => report(params.id) } },
})
