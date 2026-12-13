import { parseRows } from './csv.ts'
export const standardDesign = {
  ink: '#182238',
  end: '#304ccc',
  gradient: false,
  frame: false,
  caption: '',
  logo: '',
  margin: 4,
  mm: 50,
}
export type Design = typeof standardDesign
export const payloadFields = {
  'Wi-Fi': ['Network name', 'Password'],
  Contact: ['Full name', 'Phone', 'Email'],
  Calendar: ['Event', 'Start (UTC)', 'End (UTC)', 'Location'],
  Payment: ['Payment URI'],
  Location: ['Latitude', 'Longitude'],
  URL: ['Website URL'],
}
export type Kind = keyof typeof payloadFields
function check(value: unknown, message: string): asserts value {
  if (!value) throw Error(message)
}
export function payload(kind: Kind, values: string[]) {
  const [a = '', b = '', c = '', d = ''] = values
  check(
    a.trim() && values.every((x) => x.length <= 512 && !/[\r\n\x00]/.test(x)),
    'Complete the fields using a single line each.',
  )
  const esc = (s: string) => s.replace(/([\\;,])/g, '\\$1')
  switch (kind) {
    case 'Wi-Fi': {
      const wifi = (s: string) => s.replace(/([\\;,":])/g, '\\$1')
      check(new TextEncoder().encode(a).length <= 32, 'Network name exceeds 32 bytes.')
      check(
        !b || (b.length >= 8 && b.length <= 63) || /^[a-f0-9]{64}$/i.test(b),
        'WPA passwords need 8–63 characters or 64 hex digits.',
      )
      return `WIFI:T:${b ? 'WPA' : 'nopass'};S:${wifi(a)};P:${wifi(b)};;`
    }
    case 'Contact':
      check(
        (b || c) && (!c || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) && (!b || /^\+?[\d ()-]{5,30}$/.test(b)),
        'Enter a valid phone or email.',
      )
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:' + esc(a) + ';;;;',
        'FN:' + esc(a),
        b && 'TEL:' + esc(b),
        c && 'EMAIL:' + esc(c),
        'END:VCARD',
      ]
        .filter(Boolean)
        .join('\r\n')
    case 'Calendar': {
      const date = (v: string) => {
        check(
          /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) &&
            Number.isFinite(Date.parse(v + 'Z')) &&
            new Date(v + 'Z').toISOString().slice(0, 16) === v,
          'Enter a UTC start and end.',
        )
        return v.replace(/[-:]/g, '') + '00Z'
      }
      check(c > b, 'Choose an end after the start.')
      return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Linkify//QR//EN',
        'BEGIN:VEVENT',
        'UID:' + date(b) + '-' + encodeURIComponent(a) + '@linkify',
        'DTSTAMP:' + date(b),
        'DTSTART:' + date(b),
        'DTEND:' + date(c),
        'SUMMARY:' + esc(a),
        'LOCATION:' + esc(d),
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n')
    }
    case 'Location':
      check(
        [a, b].every((v) => /^-?\d+(\.\d+)?$/.test(v)) && Math.abs(+a) <= 90 && Math.abs(+b) <= 180,
        'Latitude must be within ±90 and longitude within ±180.',
      )
      return 'geo:' + a + ',' + b
    case 'Payment':
      check(
        /^(https:\/\/|bitcoin:|lightning:|upi:\/\/pay\?)\S+$/i.test(a),
        'Use an HTTPS payment link, Bitcoin, Lightning or UPI URI.',
      )
      if (/^upi:/i.test(a)) check(new URL(a).searchParams.get('pa')?.includes('@'), 'Enter a UPI payee.')
      return new URL(a).href
    case 'URL':
      check(/^https?:\/\/\S+$/i.test(a), 'Use an HTTP or HTTPS address.')
      return new URL(a).href
  }
}
export function checkDesign(input: Design): Design {
  const { ink, end, gradient, frame, caption, logo, margin, mm } = input
  for (const color of [ink, end]) {
    check(typeof color === 'string' && /^#[a-f\d]{6}$/i.test(color), 'Choose a valid colour.')
    if (color !== ink && !gradient) continue
    const light = [1, 3, 5]
      .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    check(
      1.05 / (0.05 + light[0] * 0.2126 + light[1] * 0.7152 + light[2] * 0.0722) >= 4.5,
      'Choose darker colours for at least 4.5:1 contrast.',
    )
  }
  check(
    typeof gradient === 'boolean' &&
      typeof frame === 'boolean' &&
      typeof caption === 'string' &&
      caption.length <= 32 &&
      !/[\x00-\x1f]/.test(caption),
    'Use a caption up to 32 characters.',
  )
  check(
    typeof logo === 'string' && (!logo || (/^data:image\/png;base64,[\w+/=]+$/.test(logo) && logo.length < 70000)),
    'Use a smaller PNG logo.',
  )
  check(Number.isInteger(margin) && margin >= 4 && margin <= 12, 'Leave 4–12 modules around the code.')
  check(Number.isInteger(mm) && mm >= 20 && mm <= 150, 'Choose a width of 20–150 mm.')
  return { ink, end, gradient, frame, caption, logo, margin, mm }
}
export function qrRows(csv: string) {
  check(csv.length <= 150000, 'CSV must be under 150 KB.')
  const [headers, ...rows] = parseRows(csv.replace(/^\uFEFF/, ''))
  check(
    headers?.join(',').trim().toLowerCase() === 'name,url' && rows.length > 0 && rows.length <= 100,
    'Use a name,url header followed by 1–100 rows.',
  )
  return rows.map(([name, url, ...extra], i) => {
    try {
      check(name?.trim() && name.length <= 80 && url && !extra.length, 'Expected name and URL.')
      return { row: i + 2, name, url: payload('URL', [url.trim()]), error: '' }
    } catch (e) {
      return { row: i + 2, name, url: '', error: (e as Error).message }
    }
  })
}
