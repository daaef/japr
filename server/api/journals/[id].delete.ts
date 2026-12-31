import { eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals } from '#server/db/schema'
import { requirePermission } from '#server/utils/permissions'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'manage')
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const updated = await db
    .update(journals)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(journals.id, id))
    .returning()

  if (!updated.length) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  return { ok: true }
})
