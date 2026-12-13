import { createFileRoute } from '@tanstack/react-router'
import { createHmac, timingSafeEqual, verify, createPublicKey } from 'node:crypto'
import { readBodyLimited } from '~/lib/http'
import { json } from '~/lib/api-response'
import { need } from '~/lib/platform.server'
import { validateUrl } from '~/lib/link-domain'
import { clientIp, sha256 } from '~/lib/keys'
import { hitLimit } from '~/lib/ratelimit'
function signed(actual: string, expected: string) {
  const a = Buffer.from(actual),
    b = Buffer.from(expected)
  need(a.length === b.length && timingSafeEqual(a, b))
}
function fresh(timestamp: string) {
  need(/^\d+$/.test(timestamp) && Math.abs(Date.now() / 1000 - Number(timestamp)) < 300)
}
export const Route = createFileRoute('/api/chat/$provider')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          need((await hitLimit('chat:' + clientIp(request), 120, 60000)).allowed)
          const raw = await readBodyLimited(request, 24000),
            env = process.env
          const header = (name: string) => request.headers.get(name) || ''
          const base = new URL('/dashboard', env.APP_BASE_URL).href
          function action(text: string) {
            if (!text.trim()) return base
            const url = validateUrl(text)
            return base + '#save=' + encodeURIComponent(url)
          }
          if (params.provider === 'slack') {
            need(env.SLACK_SIGNING_SECRET)
            const time = header('x-slack-request-timestamp')
            fresh(time)
            signed(
              header('x-slack-signature'),
              'v0=' +
                createHmac('sha256', env.SLACK_SIGNING_SECRET)
                  .update('v0:' + time + ':' + raw)
                  .digest('hex'),
            )
            return json({
              response_type: 'ephemeral',
              text: 'Review in Linkify ' + action(new URLSearchParams(raw).get('text') || ''),
              unfurl_links: false,
              unfurl_media: false,
            })
          }
          if (params.provider === 'discord') {
            need(env.DISCORD_PUBLIC_KEY && /^[a-f0-9]{64}$/i.test(env.DISCORD_PUBLIC_KEY))
            const time = header('x-signature-timestamp')
            fresh(time)
            const key = createPublicKey({
              type: 'spki',
              format: 'der',
              key: Buffer.from('302a300506032b6570032100' + env.DISCORD_PUBLIC_KEY, 'hex'),
            })
            need(verify(null, Buffer.from(time + raw), key, Buffer.from(header('x-signature-ed25519'), 'hex')))
            const event = JSON.parse(raw)
            if (event.type === 1) return json({ type: 1 })
            need(event.type === 2)
            return json({
              type: 4,
              data: {
                flags: 64,
                content: 'Review in Linkify <' + action(event.data.options?.[0]?.value || '') + '>',
                allowed_mentions: { parse: [] },
              },
            })
          }
          if (params.provider === 'teams') {
            need(env.TEAMS_WEBHOOK_SECRET)
            signed(
              header('authorization'),
              'HMAC ' +
                createHmac('sha256', Buffer.from(env.TEAMS_WEBHOOK_SECRET, 'base64')).update(raw).digest('base64'),
            )
            const event = JSON.parse(raw)
            fresh(String(Math.floor(Date.parse(event.timestamp) / 1000)))
            need((await hitLimit('teams:' + sha256(raw), 1, 600000)).allowed)
            // Teams outgoing webhooks reply in channel. Never echo the user's URL.
            return json({ type: 'message', text: 'Open your private Linkify dashboard to shorten a URL: ' + base })
          }
        } catch {
          /* No provider payloads or credentials in logs. */
        }
        return json({ error: 'Invalid command' }, 403)
      },
    },
  },
})
