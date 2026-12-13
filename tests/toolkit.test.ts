import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, manifest, metrics, parameter } from '../src/lib/toolkit.ts'
test('versioned designs are data only', () => {
  for (const item of catalog) assert.deepEqual(manifest(item), item)
  for (const change of [{ api: 2 }, { script: 'test' }, { colors: [] }, { version: -1 }])
    assert.throws(() => manifest({ ...catalog[0], ...change }))
})
test('typed shortcuts never change origins', () => {
  assert.equal(
    parameter('https://studio.example/tasks?lang=en', 'number', '42'),
    'https://studio.example/tasks/42?lang=en',
  )
  for (const v of ['..', 'a/b', '//example.org', 'a?b', '%2F'])
    assert.throws(() => parameter('https://studio.example', 'slug', v))
})
test('unknown revenue stays unavailable', () => {
  assert.equal(metrics({ visit: 50, conversion: 5 }, 20).roi, '—')
  assert.equal(metrics({ visit: 50, conversion: 5, revenue: 40 }, 20).roi, '100.0%')
  assert.equal(metrics({ visit: 50, conversion: 5 }, 20).cost, '4.00')
})
