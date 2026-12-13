import {runJobs} from "~/lib/jobs.server"
import { createFileRoute } from '@tanstack/react-router'
import { runChecks, deliverEvents } from '~/lib/monitor.server'
import { authorized } from '~/lib/cron.server'

export const Route = createFileRoute('/api/internal/monitor')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!authorized(request)) return new Response('Unauthorized', { status: 401 })
        return Response.json(
          { jobs: await runJobs(), checked: await runChecks(), deliveries: await deliverEvents() },
          { headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
