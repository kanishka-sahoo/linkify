import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, eq, isNull, ne, desc, or } from 'drizzle-orm'
import { auth } from './auth'
import { accountRestriction } from './account-policy'
import { canWritePersonalLinks } from './link-access'
import { db } from './db'
import { bioPages, links, user } from './schema'
import { parseBio } from './bio'

async function owner() {
  const session = await auth.api.getSession({ headers: getRequestHeaders() })
  if (!session || accountRestriction(session.user) || !canWritePersonalLinks(session.user))
    throw Error('An active member account is required.')
  return session.user.id
}

export const bioEditor = createServerFn({ method: 'GET' }).handler(async () => {
  const id = await owner()
  const [page] = await db
    .select({ handle: bioPages.handle, draft: bioPages.draft, live: bioPages.live })
    .from(bioPages)
    .where(eq(bioPages.userId, id))
  const choices = await db
    .select({ code: links.code, title: links.title })
    .from(links)
    .where(and(eq(links.userId, id), isNull(links.organizationId)))
    .orderBy(desc(links.createdAt))
    .limit(100)
  return { page, choices }
})

export const saveBio = createServerFn({ method: 'POST' })
  .validator(parseBio)
  .handler(async ({ data }) => {
    const userId = await owner()
    const mine = eq(bioPages.userId, userId)
    if (data.action === 'delete') {
      await db.delete(bioPages).where(mine)
      return
    }
    if (data.action === 'unpublish') {
      await db.update(bioPages).set({ live: null }).where(mine)
      return
    }
    const { handle, profile } = data
    if (!handle || !profile) throw Error('Invalid profile')
    const changes = { handle, draft: profile, ...(data.action === 'publish' ? { live: profile } : {}) }
    try {
      const result = await db
        .insert(bioPages)
        .values({ userId, ...changes })
        .onConflictDoUpdate({
          target: bioPages.userId,
          set: changes,
          setWhere: or(isNull(bioPages.live), eq(bioPages.handle, handle)),
        })
        .returning({ handle: bioPages.handle })
      if (!result.length) throw Error('Unpublish before changing your handle.')
    } catch (e) {
      if ((e as { cause?: { code?: string } }).cause?.code === '23505')
        throw Error('That handle is taken. Try another.')
      throw e
    }
  })

export const publicBio = createServerFn({ method: 'GET' })
  .validator((handle: unknown) => String(handle).toLowerCase())
  .handler(async ({ data }) => {
    const [page] = await db
      .select({ profile: bioPages.live })
      .from(bioPages)
      .innerJoin(user, eq(bioPages.userId, user.id))
      .where(and(eq(bioPages.handle, data), isNull(user.deactivatedAt), ne(user.role, 'guest')))
    return page?.profile ?? null
  })
