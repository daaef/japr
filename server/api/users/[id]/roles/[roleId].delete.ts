import { and, eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { userRoles } from '#server/db/schema'
import { logAdminAction } from '#server/utils/adminAudit'
import { requirePermission } from '#server/utils/permissions'
import { assertAdminRule, assertKeepsAnAdmin } from '#server/utils/adminGuard'
import { notFoundUnlessUuid } from '#server/utils/ids'

export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'update')
  const id = getRouterParam(event, 'id')
  const roleId = getRouterParam(event, 'roleId')

  if (!id || !roleId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing user or role id.' })
  }
  notFoundUnlessUuid(id, 'User not found.')
  notFoundUnlessUuid(roleId, 'Role not found.')
  await assertAdminRule(event, session.user.id, { targetUserId: id, roleIds: [roleId] })
  const removedRole = await db.query.roles.findFirst({ where: (table, { eq }) => eq(table.id, roleId), columns: { name: true } })
  if (removedRole?.name === 'admin') await assertKeepsAnAdmin(id)

  await db
    .delete(userRoles)
    .where(and(eq(userRoles.userId, id), eq(userRoles.roleId, roleId)))

  await logAdminAction(event, {
    action: 'role_remove',
    resourceType: 'user_role',
    resourceId: id,
    description: `Removed role ${roleId} from user ${id}`,
    oldValues: {
      userId: id,
      roleId
    }
  })

  return { ok: true }
})
