import { createFileRoute } from '@tanstack/react-router'
import { Reveal } from '~/components/shares'
export const Route = createFileRoute('/share/$id')({
  headers: () => ({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex',
  }),
  component: () => <Reveal id={Route.useParams().id} />,
})
