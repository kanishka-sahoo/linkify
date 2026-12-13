import { qrColors } from '~/lib/qr-colors'
import { createFileRoute } from '@tanstack/react-router'
import QRCode from 'qrcode'
import { and, eq } from 'drizzle-orm'
import { accountRestriction } from '~/lib/account-policy'
import { auth } from '~/lib/auth'
import { db } from '~/lib/db'
import { links } from '~/lib/schema'
import { validateCode } from '~/lib/links'
import { scopedLinks } from '~/lib/link-access'

export const Route = createFileRoute('/api/qr/$code')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const session = await auth.api.getSession({ headers: request.headers })
        if (!session) return new Response('Unauthorized', { status: 401 })
        if (accountRestriction(session.user)) {
          return new Response('Account security setup required', { status: 403 })
        }
        let code: string
        try {
          code = validateCode(params.code)
        } catch {
          return new Response('Not found', { status: 404 })
        }
        const owned = scopedLinks({...session.user, organizationId: new URL(request.url).searchParams.get('org')}, 'view')
        const [link] = await db
          .select({ id: links.id })
          .from(links)
          .where(and(eq(links.code, code), owned))
        if (!link) return new Response('Not found', { status: 404 })
        const base = process.env.APP_BASE_URL ?? 'http://localhost:3000'
        const color = new URL(request.url).searchParams.get('color')
        const dark = Object.entries(qrColors).find(([name]) => name === color)?.[1] ?? '#000000'
        const png = await QRCode.toBuffer(`${base}/${code}`, {
          width: 512,
          margin: 4,
          color: { dark, light: '#ffffff' },
          errorCorrectionLevel: 'M',
        })
        return new Response(new Uint8Array(png), {
          headers: {
            'content-type': 'image/png',
            'cache-control': 'private, no-store',
            'x-content-type-options': 'nosniff',
          },
        })
      },
    },
  },
})
