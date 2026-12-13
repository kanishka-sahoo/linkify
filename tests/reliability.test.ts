import test from 'node:test'
import assert from 'node:assert/strict'
import { healthTransition, portableConfig, publicAddress } from '../src/lib/reliability.ts'

test('checks and webhook deliveries accept only globally routable IPv4 destinations', () => {
  for (const address of [
    '127.0.0.1',
    '10.2.3.4',
    '192.168.10.1',
    '172.31.0.1',
    '169.254.169.254',
    '100.100.100.200',
    '::1',
    '::ffff:127.0.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '192.0.2.1',
  ]) {
    assert.equal(publicAddress(address), false, address)
  }
  assert.equal(publicAddress('1.1.1.1'), true)
})

test('failover requires a checked backup and recovery requires consecutive successes', () => {
  const state = { failures: 1, successes: 0, usingBackup: false, autoReturn: true }
  assert.equal(healthTransition(state, false, true).usingBackup, false)
  state.failures = 2
  assert.equal(healthTransition(state, false, false).kind, 'outage')
  const down = healthTransition(state, false, true)
  assert.equal(down.kind, 'failover')
  assert.equal(down.usingBackup, true)
  const first = healthTransition({ ...down, autoReturn: true }, true, false)
  assert.equal(first.usingBackup, true)
  assert.equal(healthTransition({ ...first, autoReturn: false }, true, false).usingBackup, true)
  assert.equal(healthTransition({ ...first, autoReturn: true }, true, false).kind, 'recovered')
})

test('static exports omit secrets, restricted audiences, scheduling and caps', () => {
  const link = {
    url: 'https://example.com/doc',
    code: 'docs',
    status: 'active',
    organizationId: null,
    startsAt: null,
    expiresAt: null,
    backupUrl: null,
    passwordHash: null,
    maxClicks: null,
    audience: 'private',
  }
  const variants = [
    link,
    { ...link, code: 'guest', organizationId: 'org' },
    { ...link, passwordHash: 'secret' },
    { ...link, maxClicks: 5 },
    { ...link, protected: true },
    { ...link, rules: [{ url: 'https://example.com/secret' }] },
    { ...link, expiresAt: new Date() },
    { ...link, url: 'https://example.com/?token=secret' },
    { ...link, url: 'https://example.com/$host' },
  ]
  for (const format of ['nginx', 'caddy', 'snapshot', 'html', 'cloudflare', 'netlify', 'vercel'] as const) {
    const { manifest, config } = portableConfig(variants, format)
    assert.equal(manifest.filter((r) => r.reason === 'Exported').length, 1)
    assert.match(config, /https:\/\/example.com\/doc/)
    assert.doesNotMatch(config, /secret|guest|\$host/)
  }
})
