import { createFileRoute } from '@tanstack/react-router'
import { campaign } from '~/lib/tool-visit.server'
export const Route = createFileRoute('/c/$id')({
  server: {
    handlers: {
      GET: ({ request, params }) => campaign(request, params.id),
      POST: ({ request, params }) => campaign(request, params.id),
    },
  },
})
