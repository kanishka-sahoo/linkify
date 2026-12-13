import test from 'node:test'
import assert from 'node:assert/strict'
import { checkDesign, payload, qrRows, standardDesign } from '../src/lib/qr-studio.ts'
import { shortcuts } from '../src/lib/features.ts'
import { artwork } from '../src/lib/qr-render.ts'
import jsQR from 'jsqr'

test('team defaults are additive, personal overrides are authoritative', () => {
  const teams = [
    { tools: true, studioPin: false },
    { tools: false, studioPin: true },
  ]
  assert.equal(shortcuts(undefined, teams).studio, true)
  const hidden = shortcuts({ tools: false, hideTools: true, studioPin: 'hide' }, teams)
  assert.equal(hidden.operations, false)
  assert.equal(hidden.studio, false)
  assert.equal(shortcuts({ tools: true, hideTools: false, studioPin: 'show' }, []).studio, true)
})
test('formats validate static fields and escape delimiters', () => {
  assert.equal(payload('Wi-Fi', ['Office;East', 'abcd:1234']), 'WIFI:T:WPA;S:Office\\;East;P:abcd\\:1234;;')
  assert.match(payload('Contact', ['Alex', '+1 123 456 7890']), /FN:Alex\r\nTEL:/)
  assert.match(payload('Calendar', ['Lunch', '2026-02-01T10:00', '2026-02-01T11:00']), /DTSTART:20260201T100000Z/)
  assert.equal(payload('Location', ['-34.4', '12']), 'geo:-34.4,12')
  assert.equal(payload('Payment', ['https://example.com/pay']), 'https://example.com/pay')
  assert.throws(() => payload('Payment', ['javascript:alert(1)']))
  assert.throws(() => payload('Location', ['0', '181']))
  assert.throws(() => payload('Contact', ['Eve\r\nTEL:1234', '123456']))
  assert.throws(() => payload('Calendar', ['Invalid', '2026-02-30T00:00', '2026-03-10T00:00']))
})
test('design limits and CSV preserve row-level errors', () => {
  for (const bad of [
    { ink: '#dddddd' },
    { gradient: true, end: '#ffff00' },
    { logo: 'https://remote' },
    { margin: 2 },
    { mm: 8 },
  ])
    assert.throws(() => checkDesign({ ...standardDesign, ...bad }))
  const rows = qrRows('name,url\n"Shop, east",https://example.com\nTwo,invalid')
  assert.equal(rows[0].name, 'Shop, east')
  assert.equal(rows[1].row, 3)
  assert.ok(rows[1].error)
  assert.throws(() => qrRows('name,url\n' + 'a,https://example.org\n'.repeat(101)))
})
test('SVG module runs decode with the original content and escape captions', () => {
  const value = 'https://go.example/q/abcdef'
  const { svg, n } = artwork(value, { ...standardDesign, caption: '<script> &', gradient: true })
  assert.ok(!svg.includes('<script>'))
  const size = n * 8
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255)
  for (const [, x, y, w] of svg.matchAll(/M(\d+) (\d+)h(\d+)v1H/g)) {
    for (let i = 0; i < 8; i++) {
      const start = ((+y * 8 + i) * size + +x * 8) * 4
      for (let j = start; j < start + +w * 32; j += 4) pixels.fill(0, j, j + 3)
    }
  }
  assert.equal(jsQR(pixels, size, size)?.data, value)
})
