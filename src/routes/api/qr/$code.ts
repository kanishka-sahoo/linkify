import { resolveApiKey, hasApiScope } from '~/lib/keys'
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
        const bearer = request.headers.has('authorization')
        const key = bearer ? await resolveApiKey(request) : null
        if (key && !hasApiScope(key, 'links:read')) return new Response('Forbidden', { status: 403 })
        const session = bearer ? null : await auth.api.getSession({ headers: request.headers })
        if (!session && !key) return new Response('Unauthorized', { status: 401 })
        if (session && accountRestriction(session.user)) {
          return new Response('Account security setup required', { status: 403 })
        }
        let code: string
        try {
          code = validateCode(params.code)
        } catch {
          return new Response('Not found', { status: 404 })
        }
        const owned = scopedLinks(
          key
            ? { id: key.userId, role: key.role, organizationId: key.organizationId }
            : { ...session!.user, organizationId: new URL(request.url).searchParams.get('org') },
          'view',
        )
        const [link] = await db
          .select({ id: links.id })
          .from(links)
          .where(and(eq(links.code, code), owned))
        if (!link) return new Response('Not found', { status: 404 })
        const base = process.env.APP_BASE_URL ?? 'http://localhost:3000'
        const color = new URL(request.url).searchParams.get('color')
        const dark = Object.entries(qrColors).find(([name]) => name === color)?.[1] ?? '#000000'
        const options = {
          width: 512,
          margin: 4,
          color: { dark, light: '#ffffff' },
          errorCorrectionLevel: 'M' as const,
        }
        const svg = new URL(request.url).searchParams.get('format') === 'svg'
        const target = `${base}/${code}`
        const body = svg
          ? await QRCode.toString(target, { ...options, type: 'svg' })
          : new Uint8Array(await QRCode.toBuffer(target, options))
        return new Response(body, {
          headers: {
            'content-type': svg ? 'image/svg+xml' : 'image/png',
            ...(svg ? { 'content-disposition': `attachment; filename="${code}.svg"` } : {}),
            'cache-control': 'private, no-store',
            'x-content-type-options': 'nosniff',
          },
        })
      },
    },
  },
})
