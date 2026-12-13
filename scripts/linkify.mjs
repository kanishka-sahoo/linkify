#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import { stringify } from 'yaml'
import { manifest } from '../src/lib/manifest.ts'

const [command, arg] = process.argv.slice(2)
const env = process.env
const environment = env.LINKIFY_ENV || 'production'
async function call(action, fields) {
  if (!env.LINKIFY_URL || !env.LINKIFY_KEY) throw Error('Set LINKIFY_URL and LINKIFY_KEY')
  const url = new URL('/api/operations', env.LINKIFY_URL)
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Use HTTPS')
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: { authorization: 'Bearer ' + env.LINKIFY_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ action, environment, ...fields }),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}
function checkPage(url) {
  if (!env.LINKIFY_DOCS_ROOT || !env.LINKIFY_DOCS_ORIGIN) return
  const u = new URL(url)
  if (u.origin !== env.LINKIFY_DOCS_ORIGIN) return
  const path = resolve(env.LINKIFY_DOCS_ROOT, '.' + decodeURIComponent(u.pathname))
  if (relative(env.LINKIFY_DOCS_ROOT, path).startsWith('..')) throw Error('Invalid docs path')
  const file = [path + '/index.md', path + '.md', path + '/index.html', path].find((f) => existsSync(f))
  if (!file) throw Error('Missing documentation destination ' + u.pathname)
  if (u.hash) {
    const page = readFileSync(file, 'utf8')
    const anchor = decodeURIComponent(u.hash.slice(1))
    if (
      !page.includes('id="' + anchor + '"') &&
      !page.split('\n').some(
        (s) =>
          /^#+ /.test(s) &&
          s
            .replace(/^#+ /, '')
            .toLowerCase()
            .replace(/[^\w -]/g, '')
            .replace(/ /g, '-') === anchor,
      )
    )
      throw Error('Missing anchor ' + u.hash)
  }
}
async function run() {
  if (['apply', 'rollback'].includes(command)) {
    if (!arg) throw Error('Provide a saved plan ID')
    return call(command, { id: arg })
  }
  if (!['validate', 'plan', 'diff', 'preview', 'drift'].includes(command))
    throw Error('Use validate, plan, diff, drift, preview, apply or rollback')
  const secrets = Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('LINKIFY_VAR_')))
  const parsed = manifest(readFileSync(arg || 'linkify.yaml', 'utf8'), environment, secrets)
  const links = Object.create(null)
  for (const { key, ...config } of parsed) {
    if (!config.retire) {
      checkPage(config.url)
      for (const rule of config.rules) checkPage(rule.url)
    }
    if (command === 'preview') {
      if (!/^pr-[0-9]+$/.test(environment) || config.retire)
        throw Error('Preview requires LINKIFY_ENV=pr-N and active links')
      config.code = environment + '-' + config.code
      config.expiresAt = new Date(Date.now() + 86400000).toISOString()
    }
    links[key.split('/')[1]] = config
  }
  if (command === 'validate') return { valid: true, links: parsed.length }
  const result = await call(['diff', 'drift'].includes(command) ? 'simulate' : 'plan', {
    manifest: stringify({ version: 1, links }),
    context: JSON.parse(env.LINKIFY_CONTEXT || '{}'),
    at: env.LINKIFY_AT,
  })
  if (command === 'drift' && result.changes.length) process.exitCode = 2
  if (command === 'preview' && result.id) await call('apply', { id: result.id })
  return result
}
try {
  const result = await run()
  console.log(
    JSON.stringify(
      result,
      (key, value) =>
        ['url', 'fallback', 'fallbackUrl', 'title', 'path', 'source', 'owner', 'label'].includes(key) && value
          ? '[redacted]'
          : value,
      2,
    ),
  )
} catch (e) {
  console.error(e.message.split('\n')[0])
  process.exitCode = 1
}
