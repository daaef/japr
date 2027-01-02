import { eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { roles, userRoles } from '#server/db/schema'
import { requirePermission } from '#server/utils/permissions'
import { notFoundUnlessUuid } from '#server/utils/ids'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'user', 'update')
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing user id.' })
  }
  notFoundUnlessUuid(id, 'User not found.')

  const user = await db.query.users.findFirst({
    where: (table, { eq }) => eq(table.id, id),
    columns: { passwordHash: false }
  })

  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'User not found.' })
  }

  const assignments = await db
    .select({ roleId: roles.id, roleName: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, id))

  return { user: { ...user, assignments } }
})
