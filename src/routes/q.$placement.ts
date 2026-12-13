import { createFileRoute } from '@tanstack/react-router'
import { visit } from '~/lib/visit.server'

export const Route = createFileRoute('/q/$placement')({
  server: {
    handlers: {
      GET: ({ request, params }) => visit(request, '', false, params.placement),
      POST: ({ request, params }) => visit(request, '', true, params.placement),
    },
  },
})
