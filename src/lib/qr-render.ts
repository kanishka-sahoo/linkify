import QRCode from 'qrcode'
import { checkDesign, type Design } from './qr-studio.ts'
export function artwork(value: string, style: Design) {
  const s = checkDesign(style)
  const { modules } = QRCode.create(value, { errorCorrectionLevel: s.logo ? 'H' : 'M' })
  const pad = s.margin + (s.frame ? 2 : 0)
  const n = modules.size + pad * 2
  if (s.mm / n < 0.4) throw Error('Increase print width to at least ' + Math.ceil(n * 0.4) + ' mm for this payload.')
  let path = ''
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size;) {
      if (!modules.get(y, x)) {
        x++
        continue
      }
      const first = x++
      while (x < modules.size && modules.get(y, x)) x++
      path += `M${first + pad} ${y + pad}h${x - first}v1H${first + pad}Z`
    }
  }
  const h = n + (s.caption ? Math.ceil(n * 0.145) : 0)
  const badge = Math.floor(modules.size * 0.16)
  const pos = (n - badge) / 2
  const caption = s.caption.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s.mm}mm" height="${(s.mm * h) / n}mm" viewBox="0 0 ${n} ${h}">
 <defs><linearGradient id="ink" x2="1" y2="1"><stop stop-color="${s.ink}"/><stop offset="1" stop-color="${s.end}"/></linearGradient></defs>
 <rect width="100%" height="100%" fill="white"/>
 ${s.frame ? `<rect x=".6" y=".6" width="${n - 1.2}" height="${h - 1.2}" rx="2" fill="none" stroke="${s.ink}"/>` : ''}
 <path d="${path}" shape-rendering="crispEdges" fill="${s.gradient ? 'url(#ink)' : s.ink}"/>
 ${s.logo ? `<rect x="${pos - 0.5}" y="${pos - 0.5}" width="${badge + 1}" height="${badge + 1}" fill="white"/><image href="${s.logo}" x="${pos}" y="${pos}" width="${badge}" height="${badge}"/>` : ''}
 ${caption ? `<text x="${n / 2}" y="${n + n * 0.063}" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="${Math.min(0.075 * n, (0.88 * n) / s.caption.length)}" fill="${s.ink}">${caption}</text>` : ''}</svg>`
  return { svg, n, h, mm: s.mm }
}
export type Art = ReturnType<typeof artwork>
export function imageUrl(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
export async function exportArt(a: Art, format: string) {
  if (format === 'svg') return new Blob([a.svg], { type: 'image/svg+xml' })
  const img = new Image()
  img.src = imageUrl(a.svg)
  await img.decode()
  const canvas = document.createElement('canvas')
  const scale = Math.ceil(Math.max(1024, (a.mm * 300) / 25.4) / a.n)
  canvas.width = a.n * scale
  canvas.height = a.h * scale
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG generation failed')))),
  )
  if (format === 'png') return png
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const width = (a.mm * 72) / 25.4,
    height = (width * a.h) / a.n
  pdf.addPage([width, height]).drawImage(await pdf.embedPng(await png.arrayBuffer()), { x: 0, y: 0, width, height })
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}
export async function logoData(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3000000)
    throw Error('Choose a PNG, JPEG or WebP under 3 MB.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ratio = 96 / Math.max(bitmap.width, bitmap.height)
  const w = bitmap.width * ratio,
    h = bitmap.height * ratio
  canvas.getContext('2d')!.drawImage(bitmap, (96 - w) / 2, (96 - h) / 2, w, h)
  bitmap.close()
  return canvas.toDataURL()
}
