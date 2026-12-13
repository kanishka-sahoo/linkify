import { createFileRoute } from '@tanstack/react-router'
import { visit } from '~/lib/visit.server'

export const Route = createFileRoute('/$code')({
  server: {
    handlers: {
      GET: ({ request, params }) => visit(request, params.code, false),
      POST: ({ request, params }) => visit(request, params.code, true),
    },
  },
})
