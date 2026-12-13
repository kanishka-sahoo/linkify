#!/usr/bin/env node
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, mkdir, readdir, rename, unlink } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { Writable } from 'node:stream'
import { join } from 'node:path'

const [action, path] = process.argv.slice(2)
const key = Buffer.from(process.env.BACKUP_KEY || '', 'hex')
if (key.length !== 32 || !path)
  throw Error('Set BACKUP_KEY to 32 random bytes in hex and provide a snapshot directory or file')
if (action === 'save' || action === 'backup') {
  await mkdir(path, { recursive: true, mode: 0o700 })
  const keep = Number(process.env.BACKUP_KEEP || 14)
  if (!Number.isInteger(keep) || keep < 1) throw Error('Invalid retention')
  const iv = randomBytes(12)
  const file = join(path, 'linkify-' + Date.now() + '.gcm')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const out = createWriteStream(file + '.partial', { flags: 'wx', mode: 0o600 })
  out.write(iv)
  const dump =
    action === 'backup'
      ? spawn('pg_dump', ['--format=custom', '--no-owner'], { stdio: ['ignore', 'pipe', 'inherit'] })
      : null
  const [exit] = await Promise.all([
    dump ? once(dump, 'close') : Promise.resolve([0]),
    pipeline(dump?.stdout ?? process.stdin, cipher, out, { end: false }),
  ])
  if (exit[0] !== 0) {
    out.destroy()
    throw Error('pg_dump failed, previous snapshots retained')
  }
  if (out.bytesWritten <= 12) throw Error('Empty dump')
  out.end(cipher.getAuthTag())
  await new Promise((ok, fail) => {
    out.once('close', ok)
    out.once('error', fail)
  })
  await rename(file + '.partial', file)
  for (const old of (await readdir(path))
    .filter((n) => /^linkify-\d{13}\.gcm$/.test(n))
    .sort()
    .reverse()
    .slice(keep))
    await unlink(join(path, old))
  console.log(file)
} else if (['verify', 'restore'].includes(action)) {
  const handle = await open(path, 'r')
  const { size } = await handle.stat()
  if (size <= 28) throw Error('Invalid snapshot')
  const iv = Buffer.alloc(12),
    tag = Buffer.alloc(16)
  await handle.read(iv, 0, 12, 0)
  await handle.read(tag, 0, 16, size - 16)
  async function decrypt(output) {
    const cipher = createDecipheriv('aes-256-gcm', key, iv)
    cipher.setAuthTag(tag)
    await pipeline(
      createReadStream(path, { fd: handle.fd, autoClose: false, start: 12, end: size - 17 }),
      cipher,
      output,
    )
  }
  await decrypt(
    new Writable({
      write(_chunk, _enc, cb) {
        cb()
      },
    }),
  )
  if (action === 'restore') await decrypt(process.stdout)
  await handle.close()
} else throw Error('Use backup, save, verify or restore')
