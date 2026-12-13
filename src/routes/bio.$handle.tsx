import { createFileRoute, notFound } from '@tanstack/react-router'
import { BioProfile } from '~/components/bio-profile'
import { publicBio } from '~/lib/bio-page'

export const Route = createFileRoute('/bio/$handle')({
  loader: async ({ params }) => {
    const profile = await publicBio({ data: params.handle })
    if (!profile) throw notFound()
    return profile
  },
  headers: () => ({ 'Cache-Control': 'no-store' }),
  head: ({ loaderData: p }) => ({
    meta: p
      ? [
          { title: p.name + ' · Linkify' },
          { name: 'description', content: p.about },
          { property: 'og:title', content: p.name },
          { property: 'og:description', content: p.about },
          ...(p.avatar ? [{ property: 'og:image', content: p.avatar }] : []),
        ]
      : [],
  }),
  component: () => <BioProfile handle={Route.useParams().handle} profile={Route.useLoaderData()} />,
})
