// Convert MapSVG's CC BY 4.0 outlines into a compact grid for the traffic map.
// Run with node scripts/world-dots.mjs when updating @svg-maps/world.
import world from '@svg-maps/world'
import { writeFileSync } from 'node:fs'

const dots = {}
for (const { id, path } of world.locations) {
  let x = 0,
    y = 0
  const cells = []
  let first
  // The source uses relative m commands followed by coordinate pairs and z.
  for (const ring of path.split(/z/)) {
    const points = []
    for (const pair of ring.replace('m', '').trim().split(/\s+/).filter(Boolean)) {
      const [dx, dy] = pair.split(',').map(Number)
      if (!Number.isFinite(dx + dy)) throw new Error(pair)
      points.push([(x += dx), (y += dy)])
    }
    if (!points.length) continue
    ;[x, y] = points[0]
    first ??= `M${Math.round(x)} ${Math.round(y)}h.1`
    for (let row = 0; row <= 666; row += 8) {
      const hits = []
      let [a, b] = points.at(-1)
      for (const [c, d] of points) {
        if (b > row !== d > row) hits.push(a + ((c - a) * (row - b)) / (d - b))
        a = c
        b = d
      }
      hits.sort((a, b) => a - b)
      for (let i = 0; i < hits.length; i += 2) {
        for (let col = Math.ceil(hits[i] / 8) * 8; col < hits[i + 1]; col += 8) cells.push(`M${col} ${row}h.1`)
      }
    }
  }
  // Keep tiny islands and countries that fall entirely between grid points.
  dots[id.toUpperCase()] = cells.join('') || first
}
writeFileSync('src/lib/world-dots.json', JSON.stringify(dots, null, 2) + '\n')
