import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { userRoles } from '#server/db/schema'
import { logAdminAction } from '#server/utils/adminAudit'
import { requirePermission } from '#server/utils/permissions'
import { assertAdminRule } from '#server/utils/adminGuard'
import { notFoundUnlessUuid } from '#server/utils/ids'

const bodySchema = z.object({
  roleId: z.string().uuid()
})

export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'update')
  const id = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing user id.' })
  }
  notFoundUnlessUuid(id, 'User not found.')
  const target = await db.query.users.findFirst({ where: (table, { eq }) => eq(table.id, id), columns: { id: true } })
  if (!target) {
    throw createError({ statusCode: 404, statusMessage: 'User not found.' })
  }
  await assertAdminRule(event, session.user.id, { targetUserId: id, roleIds: [body.roleId] })

  await db.insert(userRoles).values({
    userId: id,
    roleId: body.roleId
  }).onConflictDoNothing()

  await logAdminAction(event, {
    action: 'role_assign',
    resourceType: 'user_role',
    resourceId: id,
    description: `Assigned role ${body.roleId} to user ${id}`,
    newValues: {
      userId: id,
      roleId: body.roleId
    }
  })

  return { ok: true }
})
