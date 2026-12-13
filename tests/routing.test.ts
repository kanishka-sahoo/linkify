import { test } from 'node:test'
import assert from 'node:assert/strict'
import { manifest } from '../src/lib/manifest.ts'
import { parseRules, routeDecision } from '../src/lib/routing.ts'
test('ordered time windows, unknown signals and shadow rejection', () => {
  const rules = parseRules([
    {
      device: 'mobile',
      region: 'CA',
      after: '2027-01-01T12:00Z',
      before: '2027-01-02T00:00Z',
      url: 'https://example.org/mobile',
    },
    { device: 'unknown', url: 'https://example.org/no-device' },
  ])
  const decide = (context: object, time = '2027-01-01T12:00Z') =>
    routeDecision('default', rules, context, new Date(time))
  assert.equal(decide({ device: 'mobile', region: 'ca' }).url, 'https://example.org/mobile')
  assert.equal(decide({ device: 'mobile', region: 'CA' }, '2027-01-02T00:00Z').url, 'default')
  assert.equal(decide({}).url, 'https://example.org/no-device')
  assert.throws(() => parseRules([{ url: 'https://example.com' }, ...rules]), /shadowed/)
})
test('environment overrides and missing variables fail closed', () => {
  const data =
    'version: 1\nlinks:\n  guide:\n    url: https://example.org/${LINKIFY_VAR_PATH}\n    environments:\n      stage:\n        code: staging'
  assert.throws(() => manifest(data), /Missing variable/)
  const [item] = manifest(data, 'stage', { LINKIFY_VAR_PATH: 'test' })
  assert.equal(item.code, 'staging')
  assert.equal(item.key, 'stage/guide')
  assert.equal(item.url, 'https://example.org/test')
})
