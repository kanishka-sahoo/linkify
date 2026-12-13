import { readFileSync } from 'node:fs'
import { sign } from 'node:crypto'
import { manifest, catalog } from '../src/lib/toolkit.ts'
const [, , path] = process.argv
if (!path) {
  console.log(JSON.stringify(catalog, null, 2))
  process.exit(0)
}
const pkg = JSON.parse(readFileSync(path, 'utf8'))
const payload = JSON.stringify({ ...pkg, design: manifest(pkg.design) })
if (!process.env.LINKIFY_SIGNING_KEY) {
  console.log(payload)
  process.exit(0)
}
const signature = sign(null, Buffer.from(payload), readFileSync(process.env.LINKIFY_SIGNING_KEY)).toString('base64')
console.log(JSON.stringify({ payload, signature }))
