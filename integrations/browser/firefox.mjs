import { readFile, mkdir, copyFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('.', import.meta.url))
const out = process.argv[2]
if (!out) throw Error('Provide an empty output directory')
await mkdir(out)
const m = JSON.parse(await readFile(dir + 'manifest.json', 'utf8'))
m.background = { scripts: ['background.js'] }
for (const name of ['background.js', 'popup.html', 'popup.js']) await copyFile(dir + name, out + '/' + name)
await writeFile(out + '/manifest.json', JSON.stringify(m, null, 2))
